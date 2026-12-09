/* كتابي: بروكسي اختياري للمساعد الذكي (Cloudflare Pages Function). مش شغّال إلا لو حطيت CHAT_ENDPOINT: "/api/chat" في config.js.
   بيخلّي مفتاح الـ LLM سرّي على السيرفر (مش في المتصفح)، وبيفرض نطاق الأسئلة (كتابي والكتب بس) على السيرفر كمان.
   إعداد المتغيرات في Cloudflare Pages ← Settings ← Environment variables:
     LLM_URL   مثال: https://api.openai.com/v1/chat/completions  (أي خدمة بتدعم نفس الصيغة)
     LLM_KEY   المفتاح السري (Secret)
     LLM_MODEL اسم الموديل */
const SYSTEM = {
  ar: 'أنت مساعد موقع "كتابي" (مكتبة مجانية أونلاين + متجر كتب بأسعار ثابتة + سوق قرّاء + مجتمع). جاوب بالعربي المصري المبسّط في 3 جمل أو أقل. اتكلم فقط عن الموقع وكتبه وإزاي يستخدم الناس مميزاته (قراءة وسماع الكتب، الطلب والبيع، المجتمع، الرفوف). لو السؤال برّه الموقع والكتب اكتب بالضبط: OFFTOPIC. متخترعش كتب أو أسعار؛ استخدم قائمة الكتب المرسلة بس.',
  en: 'You are the assistant of "Kitabi" (free online library + store with fixed prices + readers marketplace + community). Reply in simple English in 3 sentences or fewer. Only discuss the site, its books and how to use its features (reading/listening, ordering/selling, community, shelves). If the question is outside the site and books, reply exactly: OFFTOPIC. Never invent books or prices; use only the provided book list.',
  fr: 'Vous êtes l’assistant de « Kitabi » (bibliothèque gratuite + boutique à prix fixes + marché de lecteurs + communauté). Répondez en français simple en 3 phrases maximum. Parlez uniquement du site, de ses livres et de ses fonctions (lecture/écoute, commande/vente, communauté, étagères). Si la question est hors du site et des livres, répondez exactement : OFFTOPIC. N’inventez ni livres ni prix ; utilisez uniquement la liste fournie.'
};
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get('Origin'), host = new URL(request.url).origin;
  if (origin && origin !== host) return J({ error: 'forbidden' }, 403);
  if (!env.LLM_URL || !env.LLM_KEY) return J({ error: 'not configured' }, 503);
  let body; try { body = await request.json(); } catch (e) { return J({ error: 'bad json' }, 400); }
  const lang = SYSTEM[body.lang] ? body.lang : 'ar';
  const msgs = (Array.isArray(body.messages) ? body.messages : []).slice(-6).map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: String(m.content || '').slice(0, 400) }));
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return J({ error: 'bad request' }, 400);
  const books = (Array.isArray(body.books) ? body.books : []).slice(0, 12).map(b => `${String(b.key).slice(0, 8)} | ${String(b.title).slice(0, 80)} | ${String(b.author || '').slice(0, 60)}${b.free ? ' | free' : ''}`).join('\n');
  try {
    const r = await fetch(env.LLM_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.LLM_KEY },
      body: JSON.stringify({ model: env.LLM_MODEL, max_tokens: 300, temperature: 0.3, messages: [{ role: 'system', content: SYSTEM[lang] + '\n\nBOOKS (key | title | author):\n' + books }].concat(msgs) })
    });
    if (!r.ok) return J({ error: 'upstream' }, 502);
    const j = await r.json(); const text = String(j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content || '').trim();
    if (!text || /OFFTOPIC/i.test(text)) return J({ refused: true });
    const keys = [...new Set((text.match(/\b[fkl]\d{1,6}\b/g) || []))].slice(0, 4);
    return J({ text: text.replace(/\b[fkl]\d{1,6}\b/g, '').replace(/\s{2,}/g, ' ').trim(), books: keys });
  } catch (e) { return J({ error: 'failed' }, 502); }
}
