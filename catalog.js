/* كتابي: سجل الكتب الموحّد. بيجمع المكتبة المجانية (f) وكتالوج المتجر (k) وكتب سوق القرّاء (l)
   وبيرجّع العنوان والمؤلف والوصف باللغة الحالية. */
(function () {
'use strict';
var FREE = window.KFREE || [], KB = window.KKB || [], DESC = window.KDESC || {};

/* ترجمة بيانات الكتب المجانية: id → [title, author, description] */
var EN = {
  1: ['Kalila and Dimna', "Ibn al-Muqaffa'", 'Animal fables presented as advice for rulers and ordinary people, translated into Arabic by Ibn al-Muqaffa\'.'],
  2: ['The Muqaddimah', 'Ibn Khaldun', 'Ibn Khaldun\'s introduction to the science of civilisation: group solidarity, the rise and fall of states, and the nature of society.'],
  3: ['Selected Poems of al-Mutanabbi (annotated)', 'Abu al-Tayyib al-Mutanabbi', 'Annotated selections from the most celebrated poet of the Arabic language.'],
  11: ['Pride and Prejudice', 'Jane Austen', 'Elizabeth Bennet, Mr Darcy, and the clash of pride and first impressions.'],
  12: ['Emma', 'Jane Austen', 'A clever young woman who loves matchmaking and makes amusing mistakes.'],
  13: ['Frankenstein', 'Mary Shelley', 'A scientist creates a living being and faces the consequences of what he did.'],
  14: ['Dracula', 'Bram Stoker', 'The classic horror novel of Count Dracula.'],
  16: ['The Picture of Dorian Gray', 'Oscar Wilde', 'A young man stays beautiful while his portrait carries the marks of his deeds.'],
  17: ['The Adventures of Sherlock Holmes', 'Arthur Conan Doyle', 'Cases from the investigations of Sherlock Holmes and his friend Dr Watson.'],
  18: ['The Time Machine', 'H. G. Wells', 'An inventor travels through time to a strange, distant future.'],
  19: ['The War of the Worlds', 'H. G. Wells', 'An invasion of England by creatures from Mars.'],
  20: ['Treasure Island', 'Robert Louis Stevenson', 'A boy, a treasure map and a crew of pirates.'],
  21: ['Strange Case of Dr Jekyll and Mr Hyde', 'Robert Louis Stevenson', 'A respectable doctor and a darker personality living inside him.'],
  22: ['Great Expectations', 'Charles Dickens', 'An orphan\'s journey towards a better life in Victorian England.'],
  23: ['A Tale of Two Cities', 'Charles Dickens', 'London and Paris in the days of the French Revolution.'],
  24: ['Jane Eyre', 'Charlotte Brontë', 'The life of a strong-willed orphan and the secret of Thornfield Hall.'],
  25: ['Wuthering Heights', 'Emily Brontë', 'A harsh love story set on the English moors.'],
  26: ['The Adventures of Tom Sawyer', 'Mark Twain', 'The adventures of a mischievous boy on the banks of the Mississippi.'],
  27: ['Crime and Punishment', 'Fyodor Dostoevsky', 'A poor student commits a crime and wrestles with his conscience.'],
  28: ['The Great Gatsby', 'F. Scott Fitzgerald', 'The dream of a mysterious millionaire in 1920s America.'],
  29: ['The Call of the Wild', 'Jack London', 'A tame dog is pulled into the harsh life of the wilderness.']
};
var FR = {
  1: ['Kalila et Dimna', 'Ibn al-Muqaffa\'', 'Fables animalières servant de conseils aux princes et aux gens, traduites en arabe par Ibn al-Muqaffa\'.'],
  2: ['La Muqaddima', 'Ibn Khaldoun', 'Introduction d\'Ibn Khaldoun à la science de la civilisation : solidarité de groupe, essor et chute des États, nature de la société.'],
  3: ['Poèmes choisis d\'al-Moutanabbi (commentés)', 'Abou at-Tayyib al-Moutanabbi', 'Sélection commentée du plus célèbre poète de langue arabe.'],
  11: ['Orgueil et Préjugés', 'Jane Austen', 'Elizabeth Bennet, M. Darcy et le choc de l\'orgueil et des idées reçues.'],
  12: ['Emma', 'Jane Austen', 'Une jeune femme brillante qui adore marier les autres et commet des erreurs amusantes.'],
  13: ['Frankenstein', 'Mary Shelley', 'Un savant crée un être vivant et affronte les conséquences de son geste.'],
  14: ['Dracula', 'Bram Stoker', 'Le roman d\'épouvante classique du comte Dracula.'],
  16: ['Le Portrait de Dorian Gray', 'Oscar Wilde', 'Un jeune homme reste beau tandis que son portrait porte les traces de ses actes.'],
  17: ['Les Aventures de Sherlock Holmes', 'Arthur Conan Doyle', 'Des enquêtes de Sherlock Holmes et de son ami le docteur Watson.'],
  18: ['La Machine à explorer le temps', 'H. G. Wells', 'Un inventeur voyage vers un futur lointain et étrange.'],
  19: ['La Guerre des mondes', 'H. G. Wells', 'L\'invasion de l\'Angleterre par des créatures venues de Mars.'],
  20: ['L\'Île au trésor', 'Robert Louis Stevenson', 'Un garçon, une carte au trésor et des pirates.'],
  21: ['L\'Étrange Cas du Dr Jekyll et de M. Hyde', 'Robert Louis Stevenson', 'Un médecin respectable et une autre personnalité, sombre, qui vit en lui.'],
  22: ['De grandes espérances', 'Charles Dickens', 'Le parcours d\'un orphelin vers une vie meilleure dans l\'Angleterre victorienne.'],
  23: ['Un conte de deux villes', 'Charles Dickens', 'Londres et Paris à l\'époque de la Révolution française.'],
  24: ['Jane Eyre', 'Charlotte Brontë', 'La vie d\'une orpheline au caractère fort et le secret de Thornfield Hall.'],
  25: ['Les Hauts de Hurlevent', 'Emily Brontë', 'Une histoire d\'amour rude dans la campagne anglaise.'],
  26: ['Les Aventures de Tom Sawyer', 'Mark Twain', 'Les aventures d\'un garçon espiègle sur les rives du Mississippi.'],
  27: ['Crime et Châtiment', 'Fiodor Dostoïevski', 'Un étudiant pauvre commet un crime et lutte avec sa conscience.'],
  28: ['Gatsby le Magnifique', 'F. Scott Fitzgerald', 'Le rêve d\'un mystérieux millionnaire dans l\'Amérique des années 1920.'],
  29: ['L\'Appel de la forêt', 'Jack London', 'Un chien domestique est happé par la vie rude de la nature sauvage.']
};

var freeById = {}; FREE.forEach(function (b) { freeById[b[0]] = b; });
function loc(id) { var l = I18N.lang; return l === 'en' ? EN[id] : l === 'fr' ? FR[id] : null; }

var K = {
  CAT_KEYS: ['nov', 'self', 'sci', 'study', 'kids', 'hist', 'faith', 'other'],
  FREE: FREE, STORE: KB,
  cat: function (c) { return t('cat.' + (c || 'other')); },

  /* ---- المكتبة المجانية ---- */
  free: function (id) { return freeById[id] || null; },
  freeTitle: function (id) { var l = loc(id), b = freeById[id]; return l ? l[0] : (b ? b[1] : ''); },
  freeAllTitles: function (id) { var b = freeById[id]; if (!b) return []; var o = [b[1]]; if (EN[id]) o.push(EN[id][0]); if (FR[id]) o.push(FR[id][0]); return o; },
  freeAuthor: function (id) { var l = loc(id), b = freeById[id]; return l ? l[1] : (b ? b[2] : ''); },
  freeDesc: function (id) { var l = loc(id); return l ? l[2] : (DESC[id] || ''); },
  freeMeta: function (id) { // "عربي · PDF · 476 صفحة" بلغة الواجهة
    var b = freeById[id]; if (!b) return '';
    var m = String(b[8] || ''), ar = /عربي/.test(m), pg = (m.match(/(\d+)\s*صفحة/) || [])[1];
    return [t(ar ? 'lang.ar' : 'lang.en'), 'PDF'].concat(pg ? [tn('count.pages', +pg)] : []).join(' · ');
  },
  freePages: function (id) { var b = freeById[id], m = b && String(b[8] || '').match(/(\d+)\s*صفحة/); return m ? +m[1] : 0; },
  freeLang: function (id) { var b = freeById[id]; return b && /عربي/.test(b[8]) ? 'ar' : 'en'; },
  freeCover: function (id) { return 'covers/f' + id + '.jpg'; },
  freeFallback: function (id) { var b = freeById[id]; return b ? b[5] : ''; },
  readable: function (id) { var b = freeById[id]; return !!b && String(b[7]).indexOf('books/') === 0; },
  freeHref: function (id) { var b = freeById[id]; return !b ? '#library' : K.readable(id) ? '#read/' + id : b[6]; },

  /* ---- كتالوج المتجر (بيتحدد بالأيزبن) ---- */
  store: function (idx) { return KB[idx] || null; },
  storeCover: function (b) { return b[5] || 'covers/' + b[4] + '.jpg'; },
  storeFallback: function (b) { return 'https://covers.openlibrary.org/b/isbn/' + b[4] + '-M.jpg?default=false|https://m.media-amazon.com/images/I/' + b[3] + '.jpg'; },
  /* تعديلات الأدمن على المتجر (سعر/متوفر/مخفي) + كتب مضافة من الأدمن */
  over: {}, custom: [],
  storeInfo: function (idx) {
    idx = +idx;
    if (idx >= 1000) { // كتاب أضافه الأدمن
      var c = K.custom.filter(function (x) { return 1000 + x.id === idx; })[0]; if (!c) return null;
      return { idx: idx, ref: 'c' + c.id, title: c.title, author: c.author || '', cat: c.category || 'other', price: c.price == null ? null : +c.price, inStock: c.in_stock !== false, hidden: !!c.hidden, cover: c.thumb || '', fallback: '', custom: true };
    }
    var b = KB[idx]; if (!b) return null; var o = K.over[b[4]] || {};
    return { idx: idx, ref: b[4], title: b[0], author: b[1], cat: b[2], price: o.price == null ? null : +o.price, inStock: o.in_stock !== false, hidden: !!o.hidden, cover: K.storeCover(b), fallback: K.storeFallback(b) };
  },
  storeList: function () {
    var out = []; KB.forEach(function (b, i) { var s = K.storeInfo(i); if (!s.hidden) out.push(s); });
    K.custom.forEach(function (c) { var s = K.storeInfo(1000 + c.id); if (s && !s.hidden) out.push(s); });
    return out;
  },
  /* سوق القرّاء (بيتحدّث من shop.js) */
  market: [],

  /* ---- كتاب بمفتاحه: f12 / k5 / l30 ---- */
  byKey: function (key) {
    if (!key) return null; var s = key.charAt(0), n = key.slice(1);
    if (s === 'f') { var id = +n, b = freeById[id]; if (!b) return null; return { key: key, src: 'f', id: id, title: K.freeTitle(id), author: K.freeAuthor(id), cat: b[3], img: K.freeCover(id), alt: K.freeFallback(id), link: '#book/' + id, free: true, readable: K.readable(id), lang: K.freeLang(id), pages: K.freePages(id) }; }
    if (s === 'k') { var i = +n, si = K.storeInfo(i); if (!si) return null; return { key: key, src: 'k', id: i, title: si.title, author: si.author, cat: si.cat, img: si.cover, alt: si.fallback, link: '#request/' + i, price: si.price, inStock: si.inStock, lang: /[؀-ۿ]/.test(si.title) ? 'ar' : 'en' }; }
    if (s === 'l') { var l = K.market.filter(function (x) { return x.id === +n; })[0]; if (!l) return null; return { key: key, src: 'l', id: l.id, title: l.title, author: l.author || '', cat: l.category, img: l.thumb || '', link: '#item/' + l.id, price: l.price, lang: /[؀-ۿ]/.test(l.title) ? 'ar' : 'en' }; }
    return null;
  },
  all: function () {
    var out = [];
    FREE.forEach(function (b) { out.push(K.byKey('f' + b[0])); });
    KB.forEach(function (b, i) { out.push(K.byKey('k' + i)); });
    K.custom.forEach(function (c) { out.push(K.byKey('k' + (1000 + c.id))); });
    K.market.forEach(function (l) { out.push(K.byKey('l' + l.id)); });
    return out.filter(Boolean);
  },
  /* HTML صورة الغلاف مع بدائل (data-alt) لو الصورة وقعت */
  coverImg: function (b, cls) {
    var e = KU.esc;
    return '<img' + (cls ? ' class="' + cls + '"' : '') + ' src="' + e(b.img) + '"' + (b.alt ? ' data-alt="' + e(b.alt) + '"' : '') + ' alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">';
  }
};
window.KBK = K;
})();
