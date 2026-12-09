/* كتابي: controllers العروض. بتعيد منطق kitabi_submit_listing / kitabi_admin_listing_update بمفتاح service_role.
   الصور: العروض الجديدة بتتخزّن كروابط Cloudinary (thumb_url/photo_url/photo2_url) من غير base64.
   الأعمدة العامة = نفس grant select على kitabi_listings (من غير بيانات البائع). photo/photo2 (base64 القديم) مش بترجع في القوائم (تقيلة). */
import { AppError } from '../utils/AppError.js';
import { unwrap } from '../db/supabase.js';
import { logAudit } from '../services/audit.js';
import { ADMIN_SETTABLE_STATUSES, LISTING_STATUSES } from '../schemas/listings.js';
import { pageRange, pageMeta, searchPattern, firstRow, applySort, applyInstantRange, applyNumRange } from '../utils/query.js';

// thumb = base64 قديم (العروض القديمة بس). العروض الجديدة بتستخدم thumb_url/photo_url/photo2_url.
const PUBLIC_COLS = 'id,title,author,category,cond,price,descr,thumb,thumb_url,photo_url,photo2_url,status';
const MINE_COLS = `${PUBLIC_COLS},created_at,seller_name,seller_phone,seller_gov,seller_address`;
const ADMIN_COLS = `${MINE_COLS},seller_uid,picked_up,order_id`; // زي kitabi_admin_data: من غير photo/photo2
const LISTINGS_PER_HOUR = 5;
const LISTING_SORT = { newest: [['id', false]], oldest: [['id', true]], price_asc: [['price', true], ['id', false]], price_desc: [['price', false], ['id', false]] };
// تجميع المبيعات بيتم هنا (مفيش RPC): بنسحب category,price بس لصفوف sold على دفعات، وبنقف عند 20 ألف صف (sales_truncated)
const SALES_BATCH = 1000;
const SALES_MAX_BATCHES = 20;

export function createListingsController({ db, cloudinary, logger = console }) {
  return {
    async list(req, res) {
      const q = req.valid.query;
      const cols = q.scope === 'all' ? ADMIN_COLS : q.scope === 'mine' ? MINE_COLS : PUBLIC_COLS;
      let query = db().from('kitabi_listings').select(cols, { count: 'exact' });
      if (q.scope === 'public') query = query.eq('status', 'approved'); // زي سياسة list_public
      else if (q.scope === 'mine') query = query.eq('seller_uid', req.user.id);
      if (q.scope !== 'public' && q.status) query = query.eq('status', q.status);
      if (q.category) query = query.eq('category', q.category);
      if (q.cond) query = query.eq('cond', q.cond);
      query = applyNumRange(query, 'price', q.min_price, q.max_price);
      query = applyInstantRange(query, 'created_at', q);
      const pat = searchPattern(q.q);
      if (pat) {
        const conds = [`title.ilike.${pat}`, `author.ilike.${pat}`];
        if (q.scope === 'all') conds.push(`seller_name.ilike.${pat}`, `seller_phone.ilike.${pat}`);
        if (q.scope === 'all' && /^[0-9]{1,15}$/.test(q.q)) conds.push(`id.eq.${q.q}`);
        query = query.or(conds.join(','));
      }
      const { from, to } = pageRange(q);
      const { data, count } = unwrap(await applySort(query, q.sort, LISTING_SORT).range(from, to));
      res.json({ data, meta: pageMeta(q, count ?? 0) });
    },

    // GET /listings/stats (صلاحية listings): عدّاد كل حالة، ومع ?include=sales مبيعات العروض اللي اتباعت (sold) حسب الفئة.
    async stats(req, res) {
      const by_status = {};
      await Promise.all(LISTING_STATUSES.map(async (s) => {
        const { count } = unwrap(await db().from('kitabi_listings').select('id', { count: 'exact', head: true }).eq('status', s));
        by_status[s] = count ?? 0;
      }));
      const out = { by_status };
      if (req.valid.query.include === 'sales') {
        const cats = new Map();
        let truncated = false;
        for (let i = 0; i < SALES_MAX_BATCHES; i++) {
          const rows = unwrap(
            await db().from('kitabi_listings').select('category,price').eq('status', 'sold').order('id', { ascending: true }).range(i * SALES_BATCH, (i + 1) * SALES_BATCH - 1),
          ).data;
          for (const r of rows) {
            const c = cats.get(r.category) ?? { category: r.category, count: 0, total: 0 };
            c.count += 1; c.total += r.price; cats.set(r.category, c);
          }
          if (rows.length < SALES_BATCH) break;
          if (i === SALES_MAX_BATCHES - 1) truncated = true;
        }
        out.sales_by_category = [...cats.values()].sort((a, b) => b.total - a.total || a.category.localeCompare(b.category));
        out.sales_truncated = truncated;
      }
      res.json({ data: out });
    },

    async create(req, res) {
      const b = req.valid.body;
      // الصور لازم تكون اتعملها رفع من المستخدم ده بالذات على حسابنا (مفيش روابط خارجية ولا صور مستخدم تاني)
      cloudinary.assertEnabled();
      for (const [field, u] of [['photo_url', b.photo_url], ['photo2_url', b.photo2_url]]) {
        if (u && !cloudinary.isOwnUrl(u, req.user.id)) {
          throw AppError.badRequest(`${field} must be an image you uploaded via POST /api/v1/uploads/image`, 'INVALID_PHOTO_URL');
        }
      }
      const gov = firstRow(unwrap(await db().from('kitabi_shipping').select('gov').eq('gov', b.seller_gov).limit(1)).data);
      if (!gov) throw AppError.badRequest('Unknown governorate', 'INVALID_GOV');
      const since = new Date(Date.now() - 3600_000).toISOString();
      const { count } = unwrap(
        await db().from('kitabi_listings').select('id', { count: 'exact', head: true }).eq('seller_uid', req.user.id).gte('created_at', since),
      );
      if ((count ?? 0) >= LISTINGS_PER_HOUR) throw new AppError(429, 'TOO_MANY_LISTINGS', 'Too many listings, try again later');
      const ins = unwrap(
        await db().from('kitabi_listings').insert({
          title: b.title, author: b.author ?? null, category: b.category, cond: b.cond, price: b.price, descr: b.descr ?? null,
          thumb_url: cloudinary.thumbUrl(b.photo_url), photo_url: b.photo_url, photo2_url: b.photo2_url ?? null,
          seller_name: b.seller_name, seller_phone: b.seller_phone, seller_gov: b.seller_gov, seller_address: b.seller_address,
          seller_uid: req.user.id,
        }).select('id,status'),
      ).data;
      res.status(201).json({ data: ins[0] });
    },

    async updateStatus(req, res) {
      const { id } = req.valid.params;
      const { status, picked_up } = req.valid.body;
      const patch = { status };
      if (picked_up !== undefined) patch.picked_up = picked_up;
      // زي SQL: التغيير بس على pending/approved/rejected. reserved/sold بيتحكّم فيهم الطلب.
      const upd = unwrap(
        await db().from('kitabi_listings').update(patch).eq('id', id).in('status', ADMIN_SETTABLE_STATUSES).select('id,status,picked_up'),
      ).data;
      if (!upd.length) {
        const exists = firstRow(unwrap(await db().from('kitabi_listings').select('id').eq('id', id).limit(1)).data);
        if (!exists) throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing not found');
        throw new AppError(409, 'LISTING_LOCKED', 'Listing is reserved or sold; its status follows its order');
      }
      await logAudit({ db, logger }, req.user, 'listing_status', id, { status });
      res.json({ data: upd[0] });
    },
  };
}
