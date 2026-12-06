/* كتابي: مساعد الموقع (شات بوت). بيعرّف بالموقع وبيساعد المستخدم يلاقي كتب ويستخدم المميزات، بالعربي والإنجليزي والفرنسي.
   بيرد بس على اللي ليه علاقة بالموقع والكتب: أي سؤال برّه المشروع بيتوقف عنده بأدب.
   الردود بتتولّد محليًا من محتوى الموقع نفسه (من غير ما رسايل المستخدم تروح لأي خدمة خارجية).
   اختياريًا: لو حطيت CHAT_ENDPOINT في config.js (انظر functions/api/chat.js) بيستخدم LLM للأسئلة المتعلقة بالموقع اللي مفيهاش رد جاهز. */
(function () {
'use strict';
var U = window.KU, esc = U.esc, $ = U.$, CFG = window.KITABI_CONFIG || {};
var root = $('chat-root'), orb = null, open = false, busy = false, hist = [], shown = {}, lastTopic = null;

/* ---------- تطبيع النص (عربي + لاتيني) ---------- */
function norm(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/[^؀-ۿa-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}
function toks(s) { return norm(s).split(' ').filter(function (w) { return w.length > 1; }); }
var STOP = { 'the': 1, 'and': 1, 'of': 1, 'a': 1, 'an': 1, 'to': 1, 'in': 1, 'for': 1, 'le': 1, 'la': 1, 'les': 1, 'de': 1, 'des': 1, 'du': 1, 'un': 1, 'une': 1, 'et': 1, 'ال': 1, 'في': 1, 'من': 1, 'على': 1, 'عن': 1, 'كتاب': 1, 'book': 1, 'livre': 1 };

/* ---------- الكتالوج ---------- */
function catalog() { return KBK.all(); }
function bookLine(b) {
  var bits = []; if (b.src === 'f') bits.push(t('bot.free')); if (b.src === 'f' && b.readable) bits.push(t('bot.readHere')); if (b.price != null && b.src !== 'f') bits.push(U.money(b.price));
  if (b.src === 'k' && b.price == null) bits.push(t('store.priceOnConfirm')); return bits.join(' · ');
}
function cta(b) { return b.src === 'f' ? t(b.readable ? 'bot.cta.read' : 'bot.cta.open') : b.src === 'k' ? t('bot.cta.order') : t('bot.cta.buy'); }
function cardHtml(b) {
  var im = b.img ? '<img src="' + esc(b.img) + '"' + (b.alt ? ' data-alt="' + esc(b.alt) + '"' : '') + ' alt="" loading="lazy" referrerpolicy="no-referrer">' : '<span></span>';
  return '<a class="bcard" href="' + esc(b.link) + '">' + im + '<div><b dir="auto">' + esc(b.title) + '</b><span class="muted" dir="auto">' + esc(b.author || '') + '</span><em>' + esc(bookLine(b) ? bookLine(b) + ' · ' : '') + esc(cta(b)) + '</em></div></a>';
}

/* مطابقة عنوان/مؤلف مذكور في الرسالة */
function findBooks(text) {
  var q = norm(text), qt = toks(text).filter(function (w) { return !STOP[w]; }), out = [];
  if (qt.length < 1) return out;
  catalog().forEach(function (b) {
    var titles = b.src === 'f' ? KBK.freeAllTitles(b.id) : [b.title], s = 0;
    titles.forEach(function (ti) {
      var tt = toks(ti).filter(function (w) { return !STOP[w] && w.length > 1; }), hit = tt.filter(function (w) { return qt.indexOf(w) > -1 || (q.indexOf(w) > -1 && w.length > 3); }), sc = 0;
      if (tt.length && hit.length) { var ratio = hit.length / tt.length; if (norm(ti).length > 3 && q.indexOf(norm(ti)) > -1) sc = 10 + hit.length; else if (ratio >= 0.6 && (hit.length >= 2 || tt.length === 1) && hit.join('').length > 4) sc = 5 * ratio + hit.length; }
      if (sc > s) s = sc;
    });
    var at = toks(b.author || '').filter(function (w) { return w.length > 3 && !STOP[w]; }), ah = at.filter(function (w) { return qt.indexOf(w) > -1; });
    if (ah.length >= 2 || (ah.length === 1 && at.length && at[at.length - 1] === ah[0])) s += 4;
    if (s >= 4) out.push({ b: b, s: s });
  });
  out.sort(function (a, b2) { return b2.s - a.s || (a.b.src === 'f' ? -1 : 1); });
  var seen = {}, res = []; out.forEach(function (x) { var k = norm(x.b.title); if (!seen[k] && res.length < 4) { seen[k] = 1; res.push(x.b); } }); return res;
}

/* ---------- ترشيح حسب المزاج ---------- */
var MOODS = {
  'رعب|مخيف|مرعب|خوف|مصاصي|horror|scary|vampire|peur|horreur|epouvante': [14, 13, 21], 'غموض|جريمه|بوليسي|تحقيق|تشويق|اثاره|لغز|مثير|mystery|detective|crime|thriller|policier|enquete|suspense': [17, 27, 16, 21],
  'رومانسي|رومانسيه|حب|قصه حب|romance|romantic|love|amour|roman d amour': [11, 12, 24, 25], 'خيال علمي|مستقبل|فضاء|سفر عبر الزمن|فضائيين|sci fi|science fiction|space|time travel|futur|science fiction': [18, 19],
  'مغامره|مغامرات|كنز|بحر|قراصنه|رحله|طبيعه|adventure|pirate|treasure|aventure|pirates|tresor': [20, 26, 29], 'كلاسيك|كلاسيكي|ادب انجليزي|ادب عالمي|ديكنز|classic|classics|classique|dickens': [22, 23, 24, 27, 28],
  'فلسفه|نفس|اخلاق|ضمير|philosophy|conscience|moral|philosophie|psychology|psychologie': [27, 16, 21], 'تاريخ|حضاره|دول|اجتماع|عمران|history|civilization|society|histoire|civilisation|societe': [2, 23], 'حكايات|حكم|عبره|قصص قصيره|حيوانات|تراث|fable|fables|tales|folklore|contes': [1, 2, 3],
  'شعر|شاعر|قصايد|ادب عربي|متنبي|poetry|poem|poet|poesie|poeme|arabic literature': [3], 'اطفال|طفل|صغير|عيال|ولاد|ابني|بنتي|kids|children|child|enfants|enfant': [20, 26, 29], 'طبقات|ثروه|حلم|امريكي|wealth|american dream|rich|richesse|reve americain': [28, 22, 23]
};
var CATW = { nov: 'رواية روايه روايات قصه قصص حكايه novel novels fiction roman romans', self: 'تطوير ذات نجاح عادات انتاجيه تحفيز ثقه self help habits productivity motivation developpement', sci: 'علوم علم تكنولوجيا برمجه كمبيوتر ذكاء اصطناعي فيزياء رياضيات science technology programming computer physics math informatique', study: 'دراسه دراسي جامعه مذاكره امتحان منهج كلية study exam university college etudes examen', kids: 'اطفال طفل صغير عيال kids children enfants', hist: 'تاريخ حضاره history histoire', faith: 'دين اسلام فكر فلسفه روحانيات religion islam faith spirituality philosophy', other: 'شعر ادب poetry literature' };
var CATK = (function () { var o = {}; Object.keys(CATW).forEach(function (k) { CATW[k].split(' ').forEach(function (w) { o[norm(w)] = k; }); }); return o; })();
function intentOf(text) {
  var tx = norm(text), it = { cats: {}, ids: {}, short: false, free: false, market: false, ar: false, en: false, words: toks(text), any: false };
  Object.keys(MOODS).forEach(function (k) { k.split('|').forEach(function (m) { m = norm(m); if (m && (' ' + tx + ' ').indexOf(' ' + m + ' ') > -1) { MOODS[k].forEach(function (id) { it.ids[id] = (it.ids[id] || 0) + 1; }); it.any = true; } }); });
  it.words.forEach(function (w) { if (CATK[w]) { it.cats[CATK[w]] = 1; it.any = true; } });
  if (/قصير|خفيف|سريع|ملخص|short|quick|light|court|rapide|leger/.test(tx)) { it.short = true; it.any = true; }
  if (/مجان|ببلاش|free|gratuit/.test(tx)) { it.free = true; it.any = true; }
  if (/مستعمل|سوق|used|second hand|occasion|marketplace/.test(tx)) { it.market = true; it.any = true; }
  if (/عربي|عربيه|arabic|arabe/.test(tx)) { it.ar = true; it.any = true; }
  if (/انجليزي|انجليزيه|english|anglais/.test(tx)) { it.en = true; it.any = true; }
  return it;
}
function score(b, it) {
  var s = 0, tt = norm(b.title + ' ' + (b.author || ''));
  it.words.forEach(function (w) { if (w.length > 3 && tt.indexOf(w) > -1) s += 5; });
  if (b.src === 'f' && it.ids[b.id]) s += 6 + it.ids[b.id]; if (it.cats[b.cat]) s += 3;
  if (it.short && b.pages) s += b.pages <= 200 ? 3 : b.pages <= 320 ? 1 : -2;
  if (it.free && b.free) s += 3; if (it.market && b.src === 'l') s += 4; if (it.ar && b.lang === 'ar') s += 3; if (it.en && b.lang === 'en') s += 2;
  if (b.src === 'f' && b.readable) s += 0.5; if (b.src === 'l') s += 0.4; if (b.src === 'k' && b.inStock === false) s -= 3; return s;
}
function pick(text, n, ctx) {
  var it = intentOf(text); if (ctx) { var c = intentOf(ctx); Object.keys(c.cats).forEach(function (k) { it.cats[k] = 1; }); Object.keys(c.ids).forEach(function (k) { it.ids[k] = (it.ids[k] || 0) + 0.5; }); }
  var list = catalog().map(function (b) { return { b: b, s: score(b, it) }; }).filter(function (x) { return x.s >= 3 && !shown[x.b.key]; }); list.sort(function (a, b) { return b.s - a.s; });
  var out = [], used = {}; list.forEach(function (x) { if (out.length < n && !used[norm(x.b.title)]) { used[norm(x.b.title)] = 1; out.push(x.b); } }); return { books: out, intent: it };
}

/* ---------- نوايا الأسئلة عن الموقع (مرتبة بالأولوية) ---------- */
var INTENTS = [
  ['greet', /^(ازيك|اهلا|مرحبا|هاي|هلا|السلام|صباح|مساء|hello|hi|hey|bonjour|salut|bonsoir|good (morning|evening))(?=\s|$)/],
  ['thanks', /(?:^|\s)و?(شكرا|تسلم|ميرسي|thanks|thank you|merci)(?:\s|$)/],
  ['bye', /(?:^|\s)(مع السلامه|باي|bye|goodbye|au revoir|a bientot)(?:\s|$)/],
  ['who', /(انت مين|مين انت|انت ايه|انت بوت|who are you|are you (a )?(bot|ai)|qui es tu|tu es qui)/],
  ['about', /(ايه الموقع|ايه ده|ايه دا|ايه هو الموقع|موقع ايه|عن الموقع|كتابي ايه|ايه كتابي|عرفني|ما هو كتابي|what is (this|kitabi|it)|what s (this|kitabi)|about (this |the )?(site|website|kitabi)|tell me about|qu est ce que|c est quoi|a propos|presente|decris)/],
  ['help', /(مساعده|تساعدني|تعمل ايه|بتعمل ايه|ايه اللي تقدر|help|what can you|how can you|aide|que peux tu|que sais tu)/],
  ['how_listen', /(استمع|يقرا لي|قراءه صوتيه|كتاب صوتي|صوتيه|مؤقت|تايمر|وقف تلقائي|ابدا من|ابدا.*(صفحه|مكان|جمله)|من صفحه معينه|يبدا من|نص الكتاب|audio|listen|text to speech|tts|sleep timer|timer|ecouter|lecture audio|minuterie|voix)/],
  ['how_read', /(ازاي اقرا|اقرا اونلاين|اقرا اون لاين|اقرا هنا|اقرا كتاب|قراءه اونلاين|فتح كتاب|read online|how (do i |to )?read|read a book|lire en ligne|comment lire|lire un livre)/],
  ['how_sell', /(ابيع|بيع كتاب|بيع كتبي|عايز ابيع|اعرض كتاب|sell (a |my )?book|how (do i |to )?sell|list a book|vendre|mettre en vente)/],
  ['shipping', /(شحن|توصيل|مصاريف|هتوصل|بيوصل|مده التوصيل|delivery|shipping|livraison|deliver|expedition|frais)/],
  ['payment', /(دفع|ادفع|كاش|فيزا|كارت|بطاقه|payment|pay|cash on|(?:^|\s)cod(?:\s|$)|paiement|payer|especes)/],
  ['track', /(تتبع|فين طلبي|حاله الطلب|طلباتي|طلبي|track|my orders?|order status|suivre|ma commande|mes commandes|statut)/],
  ['how_order', /(ازاي اطلب|اطلب كتاب|اشتري من|طلب كتاب|عايز اشتري|اشتري كتاب|how (do i |to )?(order|buy)|order a book|buy a book|commander|acheter un|comment acheter|comment commander)/],
  ['market', /(سوق القراء|سوق|مستعمل|كتب مستعمله|used books?|second hand|marketplace|readers market|occasion|marche)/],
  ['store', /(المتجر|متجر|كتب الموقع|كتب بتبيعوها|بتبيعوا|store|shop|catalog|catalogue|boutique|magasin)/],
  ['password', /(نسيت.*(باسورد|كلمه السر|الباسورد)|reset password|forgot|mot de passe oublie|mdp)/],
  ['account', /(حساب|تسجيل|دخول|خروج|زائر|ضيف|login|log in|sign ?in|sign ?up|register|account|guest|compte|connexion|inscription|invite)/],
  ['profile', /(بروفايل|ملفي|ملف شخصي|صوره شخصيه|رف|رفوف|مفضل|المفضله|قريت|عايز اقرا|profile|shelf|shelves|favorites?|wishlist|read list|profil|etagere|favoris)/],
  ['community', /(مجتمع|بوست|تعليق|لايك|اعجاب|ابلاغ|community|post|comment|(?:^|\s)likes?(?:\s|$)|report|communaute|commentaire|aimer)/],
  ['share', /(شير|مشاركه|شارك|share|partager|partage)/],
  ['settings', /(اعدادات|لغه|لغات|ثيم|وضع ليلي|داكن|دارك|حجم الخط|settings|language|languages|dark mode|theme|font size|parametres|langue|mode sombre)/],
  ['contact', /(تواصل|واتساب|واتس|رقم|ايميل|دعم|مشكله|شكوي|contact|whatsapp|support|email|problem|complaint|joindre|probleme|reclamation)/],
  ['privacy', /(خصوصيه|بياناتي|امان|حمايه|privacy|my data|security|safe|donnees|securite|confidentialite)/],
  ['free', /(مجان|ببلاش|free books?|gratuit)/],
  ['count', /(كام كتاب|عدد الكتب|how many books|combien de livres)/],
  ['notfound', /(مش لاقي|ملقتش|مش موجود|مش عارف الاقي|cant find|can t find|not finding|couldn t find|introuvable|je ne trouve pas)/]
];
function detect(tx) { for (var i = 0; i < INTENTS.length; i++) if (INTENTS[i][1].test(tx)) return INTENTS[i][0]; return null; }
var DOMAIN = /(?:^|\s)(?:و|ب|ل)?(كتاب|كتب|روايه|روايات|قراءه|اقرا|قارئ|مؤلف|كاتب|ادب|مكتبه|pdf|book|books|read|reading|novel|novels|author|writer|library|ebook|livre|livres|lire|roman|romans|auteur|bibliotheque)/;
var RECO = /(رشح|اقترح|ترشيح|اقتراح|عايز.*(كتاب|روايه|حاجه)|محتاج.*(كتاب|روايه)|نفسي.*(اقرا)|عندكم|فيه كتاب|recommend|suggest|looking for|any book|i want|i need|do you have|recommande|suggere|cherche|avez vous|je veux|je voudrais)/;

/* ---------- الردود ---------- */
function A(label, href) { return { label: label, href: href }; }
function counts() { return { free: KBK.FREE.length, store: KBK.storeList().length, market: KBK.market.length }; }
var ANSWERS = {
  greet: function () { return { text: t('bot.greet', { name: KA.user ? (KA.user.name || '').split(' ')[0] : '' }), chips: true }; },
  thanks: function () { return { text: t('bot.thanks') }; },
  bye: function () { return { text: t('bot.bye') }; },
  who: function () { return { text: t('bot.who') }; },
  about: function () { var c = counts(); return { text: t('bot.about', { free: c.free, store: c.store }), actions: [A('nav.library', '#library'), A('nav.store', '#store'), A('nav.market', '#market'), A('nav.community', '#community')] }; },
  help: function () { return { text: t('bot.help'), chips: true }; },
  how_read: function () { return { text: t('bot.how_read'), actions: [A('nav.library', '#library')] }; },
  how_listen: function () { return { text: t('bot.how_listen'), actions: [A('nav.library', '#library'), A('settings.title', '#settings')] }; },
  how_order: function () { return { text: t('bot.how_order'), actions: [A('nav.store', '#store')] }; },
  how_sell: function () { return { text: t('bot.how_sell'), actions: [A('nav.sell', '#sell')] }; },
  market: function () { return { text: t('bot.market'), actions: [A('nav.market', '#market'), A('nav.sell', '#sell')] }; },
  store: function () { return { text: t('bot.store'), actions: [A('nav.store', '#store')] }; },
  shipping: function () { var f = KShop.FEES() || KAPI.DEFAULT_FEES, min = Math.min.apply(null, f.map(function (x) { return x.fee; })), max = Math.max.apply(null, f.map(function (x) { return x.fee; })); return { text: t('bot.shipping', { min: U.money(min), max: U.money(max) }) }; },
  payment: function () { return { text: t('bot.payment') }; },
  track: function () { return { text: t('bot.track'), actions: [A('menu.orders', '#orders')] }; },
  password: function () { return { text: t('bot.password') }; },
  account: function () { return { text: t('bot.account') }; },
  profile: function () { return { text: t('bot.profile'), actions: [A('menu.profile', '#profile')] }; },
  community: function () { return { text: t('bot.community'), actions: [A('nav.community', '#community')] }; },
  share: function () { return { text: t('bot.share') }; },
  settings: function () { return { text: t('bot.settings'), actions: [A('settings.title', '#settings')] }; },
  contact: function () { var wa = KShop.adminWa(), c = (KR.site.settings && KR.site.settings.contact) || {}; return { text: t('bot.contact') + (c.email ? '\n' + c.email : ''), actions: wa ? [{ label: 'bot.act.wa', href: U.waLink(wa, t('bot.waText')), ext: 1 }] : [] }; },
  privacy: function () { return { text: t('bot.privacy'), actions: [A('footer.privacy', 'privacy.html'), A('footer.terms', 'terms.html')] }; },
  free: function () { var c = counts(); return { text: t('bot.freeBooks', { n: c.free }), actions: [A('nav.library', '#library')], books: catalog().filter(function (b) { return b.src === 'f' && b.readable; }).slice(0, 3) }; },
  count: function () { var c = counts(); return { text: t('bot.count', { free: c.free, store: c.store, market: c.market }) }; },
  notfound: function () { return { text: t('bot.notfound'), actions: [A('nav.store', '#store'), A('nav.market', '#market'), A('nav.community', '#community')], chips: false }; }
};
function priceAnswer(books) {
  var b = books[0], txt;
  if (b.src === 'f') txt = t('bot.priceFree', { title: b.title });
  else if (b.price != null) txt = t('bot.priceIs', { title: b.title, price: U.money(b.price) });
  else txt = t('bot.priceUnknown', { title: b.title });
  return { text: txt, books: books.slice(0, 3) };
}
var PRICEQ = /(بكام|سعر|ثمن|بكم|price|how much|cost|prix|combien|tarif)/;

function respond(text) {
  var tx = norm(text), intent = detect(tx), found = findBooks(text), isPrice = PRICEQ.test(tx);
  // رسالة قصيرة جدًا/غير واضحة
  if (tx.length < 2) return { text: t('bot.unclear'), chips: true };
  // سعر كتاب
  if (isPrice && found.length) return priceAnswer(found);
  if (isPrice && !found.length && !intent) return { text: t('bot.noBook'), actions: [A('nav.store', '#store'), A('nav.market', '#market')], chips: true, ai: true };
  // نوايا عن الموقع (التحية بس لو الرسالة قصيرة)
  if (intent && !(found.length && ['greet', 'thanks', 'free'].indexOf(intent) < 0 && !/^(ازاي|how|comment)/.test(tx) && !['how_read', 'how_listen', 'how_order', 'how_sell'].includes(intent)) && !((intent === 'greet') && tx.split(' ').length > 4)) {
    var r = ANSWERS[intent](); if (intent === 'greet' || intent === 'thanks') lastTopic = null; else lastTopic = intent; return r;
  }
  // كتاب معيّن
  if (found.length) { var b = found[0], extra = found.length > 1 ? found.slice(0, 3) : [b]; return { text: t(b.src === 'f' ? (b.readable ? 'bot.foundFreeRead' : 'bot.foundFree') : b.src === 'k' ? 'bot.foundStore' : 'bot.foundMarket', { title: b.title, price: b.price != null ? U.money(b.price) : '' }), books: extra }; }
  // ترشيح
  var hist_ = hist.slice(-4).filter(function (m) { return m.role === 'user'; }).map(function (m) { return m.text; }).join(' ');
  var follow = /(غيره|غيرهم|تاني|كمان|more|another|else|encore|autres?)/.test(tx) && !!hist_;
  var p = pick(text, 4, follow ? hist_ : '');
  if (p.books.length) { var it = p.intent; return { text: t(it.short ? 'bot.recoShort' : it.cats.kids ? 'bot.recoKids' : 'bot.reco'), books: p.books }; }
  // لسه جوّه نطاق الكتب لكن مفيش نتيجة
  if (p.intent.any || follow || DOMAIN.test(tx) || RECO.test(tx)) {
    // سؤال عن كتاب بعينه مش موجود
    return { text: t(RECO.test(tx) || /(عندكم|do you have|avez vous)/.test(tx) ? 'bot.noBook' : 'bot.noReco'), actions: [A('nav.store', '#store'), A('nav.market', '#market'), A('nav.community', '#community')], chips: true, ai: true };
  }
  // برّه المشروع
  return { text: t('bot.offtopic'), chips: true, off: true };
}

/* ---------- LLM اختياري (لازم CHAT_ENDPOINT) ---------- */
function ask(text) {
  var local = respond(text);
  if (!local.ai || !CFG.CHAT_ENDPOINT) return Promise.resolve(local);
  var ctl = new AbortController(), to = setTimeout(function () { ctl.abort(); }, 12000);
  return fetch(CFG.CHAT_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal, credentials: 'omit', body: JSON.stringify({ lang: I18N.lang, messages: hist.slice(-6).map(function (m) { return { role: m.role === 'user' ? 'user' : 'assistant', content: String(m.text).slice(0, 400) }; }).concat([{ role: 'user', content: text.slice(0, 300) }]), books: pick(text, 12, '').books.map(function (b) { return { key: b.key, title: b.title, author: b.author, free: !!b.free }; }) }) })
    .then(function (r) { clearTimeout(to); if (!r.ok) throw new Error('chat ' + r.status); return r.json(); })
    .then(function (j) { var c = j && typeof j.text === 'string' ? j.text.replace(/\s{3,}/g, '\n\n').slice(0, 700) : ''; if (c.length < 3 || j.refused) return local; var keys = (j.books || []).filter(function (k) { return /^[fkl]\d+$/.test(k); }); return { text: c, books: keys.map(function (k) { return KBK.byKey(k); }).filter(Boolean).slice(0, 4), actions: local.actions }; })
    .catch(function () { clearTimeout(to); return local; });
}

/* ---------- الواجهة ---------- */
function orbInit(canvas, preset) {
  try {
    if (!window.Orb || KSet.reduced()) return null;
    var p = Object.assign({}, Orb.SIZE_PRESETS[preset]); p.particleCount = Math.round(p.particleCount * 0.8); p.dpr = Math.min(p.dpr, 2);
    return Orb.createRenderer({ canvas: canvas, preset: p, dpr: Math.min(window.devicePixelRatio || 1, p.dpr), targetFps: 40, filamentFrameStride: 2, initialState: 'idle', initialPalette: 'cyan' });
  } catch (e) { return null; }
}
var CHIPKEYS = ['bot.chip.about', 'bot.chip.novel', 'bot.chip.short', 'bot.chip.kids', 'bot.chip.order', 'bot.chip.sell'];
function build() {
  root.innerHTML = '<button type="button" class="fab" id="chat-fab" aria-expanded="false"><canvas class="orbc" id="orb-fab" aria-hidden="true"></canvas><span class="fab-t"></span></button>' +
    '<section class="chat" id="chat-panel" role="dialog" aria-modal="false" hidden><header><canvas class="orbc" id="orb-head" aria-hidden="true"></canvas><div><b></b><span class="muted"></span></div><button type="button" class="btn g ic" id="chat-x">✕</button></header>' +
    '<div class="msgs" id="chat-msgs" aria-live="polite"></div><div class="qchips" id="chat-chips"></div><form id="chat-form" autocomplete="off"><input id="chat-in" maxlength="300"><button class="btn" type="submit" id="chat-go"></button></form><p class="chat-note muted"></p></section>';
  labels(); orb = { fab: orbInit($('orb-fab'), 'avatar'), head: null };
  $('chat-fab').onclick = function () { toggle(true); }; $('chat-x').onclick = function () { toggle(false); };
  $('chat-form').addEventListener('submit', function (e) { e.preventDefault(); var v = $('chat-in').value.trim(); if (v) send(v); });
  $('chat-chips').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) send(b.textContent); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && open && !document.querySelector('.modal')) toggle(false); });
  $('chat-msgs').addEventListener('click', function (e) {
    var a = e.target.closest('a[href="#settings"]'); if (a) { e.preventDefault(); KSet.open('general'); return; }
    if (e.target.closest('a')) { if (window.matchMedia('(max-width:640px)').matches) toggle(false); }
  });
}
function labels() {
  if (!$('chat-fab')) return;
  $('chat-fab').setAttribute('aria-label', t('bot.open')); $('chat-fab').querySelector('.fab-t').textContent = t('bot.fab');
  var p = $('chat-panel'); p.setAttribute('aria-label', t('bot.title')); p.querySelector('header b').textContent = t('bot.title'); p.querySelector('header .muted').textContent = t('bot.sub'); $('chat-x').setAttribute('aria-label', t('common.close'));
  $('chat-in').placeholder = t('bot.ph'); $('chat-in').setAttribute('aria-label', t('bot.ph')); $('chat-go').textContent = t('bot.send'); p.querySelector('.chat-note').textContent = t('bot.note');
}
function chips() { $('chat-chips').innerHTML = CHIPKEYS.map(function (k) { return '<button type="button" class="chip">' + esc(t(k)) + '</button>'; }).join(''); }
function toggle(on) {
  open = on; $('chat-panel').hidden = !on; $('chat-fab').hidden = on; $('chat-fab').setAttribute('aria-expanded', on);
  if (on) {
    if (!orb.head) orb.head = orbInit($('orb-head'), 'avatar');
    if (!$('chat-msgs').firstChild) { bot({ text: t('bot.hello', { name: KA.user ? (KA.user.name || '').split(' ')[0] : '' }), books: [] }, true); chips(); }
    setTimeout(function () { $('chat-in').focus(); }, 60);
  }
}
function add(cls, html) { var d = document.createElement('div'); d.className = 'm ' + cls; d.innerHTML = html; $('chat-msgs').appendChild(d); $('chat-msgs').scrollTop = 1e6; return d; }
function actionsHtml(acts) { return acts && acts.length ? '<div class="qchips" style="padding:.5rem 0 0">' + acts.map(function (a) { return '<a class="chip" href="' + esc(a.href) + '"' + (a.ext ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + esc(I18N.has(a.label) ? t(a.label) : a.label) + '</a>'; }).join('') + '</div>' : ''; }
function bot(r, noHist) {
  (r.books || []).forEach(function (b) { shown[b.key] = 1; });
  add('bot', '<p dir="auto">' + esc(r.text).replace(/\n/g, '<br>') + '</p>' + ((r.books || []).length ? '<div class="bcards">' + r.books.map(cardHtml).join('') + '</div>' : '') + actionsHtml(r.actions));
  if (!noHist) hist.push({ role: 'bot', text: r.text });
}
function setState(s) { [orb && orb.fab, orb && orb.head].forEach(function (o) { try { o && o.setState(s); } catch (e) { } }); }
function send(text) {
  if (busy) return; busy = true; $('chat-in').value = ''; $('chat-go').disabled = true; $('chat-chips').innerHTML = '';
  add('user', '<p dir="auto"></p>').firstChild.textContent = text; hist.push({ role: 'user', text: text });
  var th = add('bot typing', '<p><i></i><i></i><i></i></p>'); setState('thinking');
  var started = Date.now();
  ask(text).then(function (r) {
    var wait = Math.max(0, 450 - (Date.now() - started));
    setTimeout(function () { th.remove(); bot(r); setState(r.off ? 'idle' : 'success'); setTimeout(function () { setState('idle'); }, 1400); busy = false; $('chat-go').disabled = false; if (r.chips) chips(); $('chat-in').focus(); }, wait);
  });
}
function boot() {
  if (!root) return;
  build(); root.hidden = false;
  I18N.onChange(function () { labels(); if ($('chat-msgs')) { $('chat-msgs').innerHTML = ''; hist = []; shown = {}; if (open) { bot({ text: t('bot.hello', { name: KA.user ? (KA.user.name || '').split(' ')[0] : '' }), books: [] }, true); chips(); } } });
}
window.KChat = { respond: respond, pick: pick, norm: norm, findBooks: findBooks, detect: function (s) { return detect(norm(s)); } };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
