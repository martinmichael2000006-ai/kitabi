/* كتابي: تحويل أي Error لرسالة مفهومة بلغة المستخدم. نقل حرفي لـ friendly() من ../core.js. */
const CODES = ['unavailable', 'too_many', 'seller_phone', 'phone', 'whatsapp', 'name', 'seller_name', 'address', 'seller_address', 'gov', 'seller_gov', 'photo', 'price', 'title', 'empty_cart', 'login', 'forbidden', 'final', 'body', 'rating', 'banned', 'not_found', 'self_like', 'status', 'book', 'cond', 'perm', 'email', 'role', 'bio', 'limit'];

export function createFriendly(t) {
  return function friendly(e) {
    const m = (e && e.message) || '';
    if (CODES.indexOf(m) > -1) return t('err.' + m);
    if (/Failed to fetch|NetworkError|Load failed|abort/i.test(m)) return t('err.network');
    if (/JWT|expired/i.test(m)) return t('err.session');
    if (/does not exist|schema cache|PGRST20|42883|42P01/i.test(m)) return t('err.db');
    return t('err.generic', { m });
  };
}
