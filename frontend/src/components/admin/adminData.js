/* كتابي: طبقة بيانات لوحة الأدمن — نقل KAPI.admin من ../api.js، للمسارين الحقيقيين بس:
   1) API السيرفر (useApi): GET /orders?scope=all و GET /listings?scope=all و GET /listings/stats، والتعديلات PATCH.
   2) Supabase RPC (live من غير API_URL): الفلاتر والصفحات بتتحسب هنا على kitabi_admin_data بنفس شكل الرد {data, meta}.
   وضع التجربة (من غير Supabase) مش هنا: AdminView بيحوّل لـ admin.js الأصلي. svc = services/index.js › api: { api, rpc, rest, useApi } */

const tms = (x) => (x ? Date.parse(x) : NaN);
const hasNum = (v) => v !== undefined && v !== null && v !== '' && !isNaN(+v);
const hay = (r, cols) => cols.map((c) => (r[c] == null ? '' : String(r[c]))).join(' ').toLowerCase();

/* نفس منطق السيرفر: q بحث جزئي في أعمدة محددة + رقم الطلب/العرض لو q أرقام بس */
export function localList(rows, p, kind) {
  const ord = kind === 'orders', q = String(p.q || '').trim().toLowerCase(), from = tms(p.created_from), before = tms(p.created_before);
  const cols = ord ? ['gov', 'address', 'name', 'phone', 'whatsapp'] : ['title', 'author', 'seller_name', 'seller_phone'];
  const out = rows.filter((r) => {
    if (p.status && r.status !== p.status) return false;
    if (ord) {
      if (p.kind && r.kind !== p.kind) return false;
      if (p.gov && r.gov !== p.gov) return false;
      if (hasNum(p.min_total) && r.total < +p.min_total) return false;
      if (hasNum(p.max_total) && r.total > +p.max_total) return false;
    } else {
      if (p.category && r.category !== p.category) return false;
      if (p.cond && r.cond !== p.cond) return false;
      if (hasNum(p.min_price) && r.price < +p.min_price) return false;
      if (hasNum(p.max_price) && r.price > +p.max_price) return false;
    }
    const c = tms(r.created_at);
    if (!isNaN(from) && !(c >= from)) return false;
    if (!isNaN(before) && !(c < before)) return false;
    if (q && hay(r, cols).indexOf(q) < 0 && !(/^[0-9]{1,15}$/.test(q) && String(r.id) === q)) return false;
    return true;
  });
  const col = ({ total_desc: ['total', -1], total_asc: ['total', 1], price_desc: ['price', -1], price_asc: ['price', 1] })[p.sort];
  const dir = p.sort === 'oldest' ? 1 : -1;
  out.sort((a, b) => {
    if (col) { const d = (a[col[0]] - b[col[0]]) * col[1]; if (d) return d; }
    return (a.id - b.id) * dir;
  });
  const limit = Math.max(1, +p.limit || 20), page = Math.max(1, +p.page || 1), total = out.length;
  return { data: out.slice((page - 1) * limit, page * limit), meta: { page, limit, total, pages: Math.ceil(total / limit) } };
}

export function createAdminData(svc) {
  const { api, rpc, rest } = svc;
  const useApi = !!svc.useApi;
  let cache = { t: 0, p: null }; // كاش 10 ثواني لـ kitabi_admin_data (مسار RPC بس)
  let govsCache = null;

  const resetCache = () => { cache = { t: 0, p: null }; };

  function localData() {
    if (cache.p && Date.now() - cache.t < 10000) return cache.p;
    cache.t = Date.now();
    cache.p = rpc('kitabi_admin_data').catch((e) => { cache = { t: 0, p: null }; throw e; });
    return cache.p;
  }

  /* قايمة بصفحات: {data, meta:{page,limit,total,pages}} */
  const listVia = (path, kind, key) => (p) => {
    p = p || {};
    if (useApi) {
      const q = { scope: 'all' };
      for (const k in p) q[k] = p[k];
      return api('GET', path, { query: q }).then((r) => ({ data: r.data || [], meta: r.meta }));
    }
    return localData().then((d) => localList((d && d[key]) || [], p, kind));
  };

  /* التعديلات بتفضّي الكاش قبل وبعد (زي القديم) */
  const mutate = (f) => (...a) => { resetCache(); return f(...a).then((r) => { resetCache(); return r; }); };

  const ordersPage = listVia('/orders', 'orders', 'orders');

  return {
    refresh: resetCache,
    stats: () => rpc('kitabi_admin_stats'),
    ordersPage,
    listingsPage: listVia('/listings', 'listings', 'listings'),

    /* كل النتايج المفلترة (للتصدير CSV): صفحات 100 لحد cap صف */
    ordersAll(p, cap) {
      let out = []; cap = cap || 1000;
      function next(page) {
        const q = {}; for (const k in (p || {})) q[k] = p[k];
        q.page = page; q.limit = 100; q.sort = q.sort || 'newest';
        return ordersPage(q).then((r) => { out = out.concat(r.data); return page < r.meta.pages && out.length < cap ? next(page + 1) : out.slice(0, cap); });
      }
      return next(1);
    },

    /* { by_status, sales_by_category?, sales_truncated? }: المبيعات = عروض sold مجمّعة بالفئة */
    listingsStats(withSales) {
      if (useApi) return api('GET', '/listings/stats', { query: withSales ? { include: 'sales' } : {} }).then((r) => r.data);
      return localData().then((d) => {
        const by = { pending: 0, approved: 0, reserved: 0, sold: 0, rejected: 0 }, cats = {};
        ((d && d.listings) || []).forEach((l) => {
          by[l.status] = (by[l.status] || 0) + 1;
          if (l.status === 'sold') { const c = cats[l.category] || (cats[l.category] = { category: l.category, count: 0, total: 0 }); c.count++; c.total += l.price; }
        });
        const out = { by_status: by };
        if (withSales) {
          out.sales_by_category = Object.keys(cats).map((k) => cats[k]).sort((a, b) => b.total - a.total || (a.category < b.category ? -1 : 1));
          out.sales_truncated = false;
        }
        return out;
      });
    },

    /* تغيير الحالة/السعر عن طريق الـ API عشان الإشعار الفوري يوصل لصاحب الطلب */
    orderUpdate: mutate((id, status, price) => {
      if (useApi) {
        const b = {}; if (status) b.status = status; if (price != null) b.price = price;
        return api('PATCH', '/orders/' + id + '/status', { body: b }).then((r) => r.data);
      }
      return rpc('kitabi_admin_order_update', { p_id: id, p_status: status || null, p_price: price == null ? null : price });
    }),
    orderNote: mutate((id, note) => rpc('kitabi_admin_order_note', { p_id: id, p_note: note })),
    /* الـ API بيطلب status دايمًا؛ تحديث picked لوحده (من غير status) لسه عن طريق RPC */
    listingUpdate: mutate((id, status, picked) => {
      if (useApi && status) {
        const b = { status }; if (picked != null) b.picked_up = !!picked;
        return api('PATCH', '/listings/' + id + '/status', { body: b }).then((r) => r.data);
      }
      return rpc('kitabi_admin_listing_update', { p_id: id, p_status: status || null, p_picked: picked == null ? null : picked });
    }),
    listingEdit: mutate((id, d) => rpc('kitabi_admin_listing_edit', { p_id: id, p_title: d.title, p_author: d.author || null, p_price: d.price, p_category: d.category, p_cond: d.cond, p_descr: d.descr || null })),

    /* صور عرض (لو الرد مفيهوش روابط جاهزة) */
    photos: (id) => rest('kitabi_listings?id=eq.' + id + '&select=photo,photo2').then((r) => r[0] || {}),

    /* أسماء المحافظات لفلتر الطلبات (متترتبة عربي). لو فشل بيرجّع [] من غير ما يتخزّن */
    govs() {
      if (govsCache) return Promise.resolve(govsCache);
      return rest('kitabi_shipping?select=gov,fee&order=fee,gov')
        .then((f) => (govsCache = (f || []).map((x) => x.gov).sort((a, b) => a.localeCompare(b, 'ar'))))
        .catch(() => []);
    }
  };
}
