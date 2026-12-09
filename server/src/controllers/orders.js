/* كتابي: controllers الطلبات. بتعيد منطق kitabi_place_order / kitabi_request_book / kitabi_my_orders / kitabi_admin_order_update
   بمفتاح service_role (الـ RPCs بتعتمد على auth.uid() فمينفعش تتندّه من هنا).
   تنبيه: الخطوات المتعددة هنا مش transaction واحدة زي الـ RPC؛ فيه حجز شرطي + rollback يدوي (شوف CONTRACT.md). */
import { AppError } from '../utils/AppError.js';
import { unwrap } from '../db/supabase.js';
import { hasPerm } from '../services/adminAccess.js';
import { logAudit } from '../services/audit.js';
import { FINAL_ORDER_STATUSES } from '../schemas/orders.js';
import { pageRange, pageMeta, searchPattern, firstRow, applySort, applyInstantRange, applyNumRange } from '../utils/query.js';

// أعمدة المستخدم = نفس kitabi_my_orders (من غير بيانات البائعين ولا admin_note)
const USER_COLS = 'id,created_at,updated_at,status,kind,gov,address,subtotal,ship_fee,total,items';
const ORDERS_PER_HOUR = 8;
// كل ترتيب بيخلص بـ id عشان الصفحات تفضل ثابتة
const ORDER_SORT = { newest: [['id', false]], oldest: [['id', true]], total_desc: [['total', false], ['id', false]], total_asc: [['total', true], ['id', false]] };

// بيرجّع أعمدة USER_COLS بس (من غير phone/user_id/admin_note) وبنود من غير بيانات البائعين
const toUserOrder = (o) => ({
  ...Object.fromEntries(USER_COLS.split(',').filter((c) => c !== 'items').map((c) => [c, o[c]])),
  items: (Array.isArray(o.items) ? o.items : []).map((i) => ({ title: i.title ?? null, author: i.author ?? null, price: i.price ?? null })),
});

export function createOrdersController({ db, access, notifier, emailJobs, logger = console }) {
  async function shippingFee(gov) {
    const row = firstRow(unwrap(await db().from('kitabi_shipping').select('fee').eq('gov', gov).limit(1)).data);
    if (!row) throw AppError.badRequest('Unknown governorate', 'INVALID_GOV');
    return row.fee;
  }

  async function assertOrderRate(uid) {
    const since = new Date(Date.now() - 3600_000).toISOString();
    const { count } = unwrap(await db().from('kitabi_orders').select('id', { count: 'exact', head: true }).eq('user_id', uid).gte('created_at', since));
    if ((count ?? 0) >= ORDERS_PER_HOUR) throw new AppError(429, 'TOO_MANY_ORDERS', 'Too many orders, try again later');
  }

  async function release(ids) {
    const { error } = await db().from('kitabi_listings').update({ status: 'approved', order_id: null }).in('id', ids).eq('status', 'reserved');
    if (error) logger.error('[orders] فشل فك حجز العروض', ids, error.message);
  }

  async function placeMarket(user, b, fee) {
    const ids = b.listing_ids;
    // حجز شرطي: بيمنع شخصين يحجزوا نفس العرض (بديل for update في SQL)
    const claimed = unwrap(
      await db().from('kitabi_listings').update({ status: 'reserved' }).in('id', ids).eq('status', 'approved')
        .select('id,title,author,price,seller_name,seller_phone,seller_gov,seller_address'),
    ).data;
    if (claimed.length !== ids.length) {
      if (claimed.length) await release(claimed.map((r) => r.id));
      throw new AppError(409, 'LISTING_UNAVAILABLE', 'One or more listings are no longer available');
    }
    claimed.sort((a, c) => a.id - c.id);
    const subtotal = claimed.reduce((s, r) => s + r.price, 0);
    let orderId = null;
    try {
      const ins = unwrap(
        await db().from('kitabi_orders').insert({
          user_id: user.id, kind: 'market', name: b.name, phone: b.phone, whatsapp: b.whatsapp, gov: b.gov, address: b.address,
          notes: b.notes ?? null, subtotal, ship_fee: fee, total: subtotal + fee, items: claimed,
        }).select('id'),
      ).data;
      orderId = ins[0].id;
      unwrap(await db().from('kitabi_listings').update({ order_id: orderId }).in('id', ids));
    } catch (err) {
      if (orderId != null) await db().from('kitabi_orders').delete().eq('id', orderId);
      await release(ids);
      throw err;
    }
    return { data: { order_id: orderId, subtotal, ship_fee: fee, total: subtotal + fee }, items: claimed };
  }

  async function placeRequest(user, b, fee) {
    let price = null;
    if (b.isbn) {
      const s = firstRow(unwrap(await db().from('kitabi_store').select('price,in_stock').eq('ref', b.isbn).eq('hidden', false).limit(1)).data);
      if (s) {
        if (s.in_stock === false) throw new AppError(409, 'UNAVAILABLE', 'This book is out of stock');
        price = s.price ?? null;
      }
    }
    const subtotal = price ?? 0;
    const ins = unwrap(
      await db().from('kitabi_orders').insert({
        user_id: user.id, kind: 'request', name: b.name, phone: b.phone, whatsapp: b.whatsapp, gov: b.gov, address: b.address,
        notes: b.notes ?? null, subtotal, ship_fee: fee, total: subtotal + fee,
        items: [{ title: b.title, author: b.author ?? '', ref: b.ref ?? '', price }],
      }).select('id'),
    ).data;
    return { data: { order_id: ins[0].id, ship_fee: fee, price, total: subtotal + fee }, items: [{ title: b.title, author: b.author ?? '', price }] };
  }

  async function syncListings(orderId, status) {
    const patch = status === 'delivered' ? { status: 'sold' } : status === 'cancelled' ? { status: 'approved', order_id: null } : null;
    if (!patch) return;
    let last;
    for (let attempt = 0; attempt < 2; attempt++) {
      const { error } = await db().from('kitabi_listings').update(patch).eq('order_id', orderId);
      if (!error) return;
      last = error;
      logger.error(`[orders] مزامنة عروض الطلب ${orderId} فشلت (محاولة ${attempt + 1})`, error.message);
    }
    throw new AppError(500, 'PARTIAL_UPDATE', 'Order updated but its listings could not be synced', { cause: new Error(last.message) });
  }

  return {
    async list(req, res) {
      const q = req.valid.query;
      const all = q.scope === 'all';
      let query = db().from('kitabi_orders').select(all ? '*' : USER_COLS, { count: 'exact' });
      if (!all) query = query.eq('user_id', req.user.id);
      if (q.status) query = query.eq('status', q.status);
      if (q.kind) query = query.eq('kind', q.kind);
      if (q.gov) query = query.eq('gov', q.gov);
      query = applyNumRange(query, 'total', q.min_total, q.max_total);
      query = applyInstantRange(query, 'created_at', q);
      const pat = searchPattern(q.q);
      if (pat) {
        const conds = [`gov.ilike.${pat}`, `address.ilike.${pat}`];
        if (all) conds.push(`name.ilike.${pat}`, `phone.ilike.${pat}`, `whatsapp.ilike.${pat}`);
        if (/^[0-9]{1,15}$/.test(q.q)) conds.push(`id.eq.${q.q}`);
        query = query.or(conds.join(','));
      }
      const { from, to } = pageRange(q);
      const { data, count } = unwrap(await applySort(query, q.sort, ORDER_SORT).range(from, to));
      res.json({ data: all ? data : data.map(toUserOrder), meta: pageMeta(q, count ?? 0) });
    },

    async get(req, res) {
      const { id } = req.valid.params;
      const o = firstRow(unwrap(await db().from('kitabi_orders').select('*').eq('id', id).limit(1)).data);
      if (o && o.user_id === req.user.id) return res.json({ data: toUserOrder(o) });
      // مش صاحبه: بس أدمن بصلاحية orders. غير كده 404 (مبنكشفش وجود طلبات الناس)
      if (o && hasPerm(await access.getAdmin(req.user.id), ['orders'])) return res.json({ data: o });
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
    },

    async create(req, res) {
      const b = req.valid.body;
      await assertOrderRate(req.user.id);
      const fee = await shippingFee(b.gov);
      const { data, items } = b.kind === 'market' ? await placeMarket(req.user, b, fee) : await placeRequest(req.user, b, fee);
      // إيميل التأكيد في الخلفية: بيتحط في الطابور بس (sync وبيرجع فورًا ومبيرميش)، فمبيأخّرش الرد ولا بيكسر الطلب.
      // المستلم = إيميل الـ JWT (مفيش إيميل = مستخدم anonymous، مفيش إيميل يتبعت).
      emailJobs?.orderConfirmation({
        to: req.user.email,
        order: { id: data.order_id, kind: b.kind, name: b.name, gov: b.gov, address: b.address, items, subtotal: data.subtotal ?? data.price ?? 0, ship_fee: data.ship_fee, total: data.total },
      });
      res.status(201).json({ data });
    },

    async updateStatus(req, res) {
      const { id } = req.valid.params;
      const { status, price } = req.valid.body;
      const o = firstRow(unwrap(await db().from('kitabi_orders').select('id,status,kind,ship_fee,items,user_id').eq('id', id).limit(1)).data);
      if (!o) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');
      if (FINAL_ORDER_STATUSES.includes(o.status)) throw new AppError(409, 'ORDER_FINAL', 'Order is already delivered or cancelled');
      if (price !== undefined && o.kind !== 'request') throw new AppError(409, 'PRICE_NOT_ALLOWED', 'Price can only be set on request orders');

      const patch = { updated_at: new Date().toISOString() };
      if (price !== undefined) {
        patch.subtotal = price;
        patch.total = price + o.ship_fee;
        patch.items = (Array.isArray(o.items) ? o.items : []).map((i) => ({ ...i, price }));
      }
      if (status !== undefined) patch.status = status;
      // شرط الحالة النهائية في نفس الـ UPDATE عشان تغيير متزامن ما يكسرش الحالة
      const upd = unwrap(
        await db().from('kitabi_orders').update(patch).eq('id', id).not('status', 'in', '(delivered,cancelled)')
          .select('id,status,kind,subtotal,ship_fee,total,updated_at'),
      ).data;
      if (!upd.length) throw new AppError(409, 'ORDER_FINAL', 'Order is already delivered or cancelled');

      if (status !== undefined) await syncListings(id, status);
      if (price !== undefined) await logAudit({ db, logger }, req.user, 'order_price', id, { price });
      if (status !== undefined) await logAudit({ db, logger }, req.user, 'order_status', id, { status });
      // إشعار فوري لصاحب الطلب لو الحالة اتغيّرت فعلًا (مش لو الأدمن بعت نفس الحالة). فشله مبيكسرش الرد.
      if (status !== undefined && status !== o.status) await notifier?.orderStatusChanged({ orderId: id, userId: o.user_id, status, previous: o.status });
      res.json({ data: upd[0] });
    },
  };
}
