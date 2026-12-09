/* إعدادات كتابي. المفتاح هنا publishable (عادي يظهر في المتصفح)، والأمان بيعتمد على صلاحيات الجداول في Supabase. */
window.KITABI_CONFIG = {
  SUPABASE_URL: "https://txfzrjlvbqgfktyictgz.supabase.co",
  SUPABASE_KEY: "sb_publishable_E0HaWFd40As_cYGqEe16KQ_Cx7CcO0U",
  ADMIN_WHATSAPP: "",       // رقم واتساب الإدارة (يتغيّر كمان من لوحة الأدمن ← إعدادات الموقع)
  API_URL: "",              // ⚠️ TODO(صاحب المشروع): املاها بدومين الـ API بعد نشره على Render. دومين الـ API على Render (مثال: "https://kitabi-api.onrender.com"، من غير / في الآخر). فاضي = الطلبات والإعلانات والرفع على Supabase مباشرة والإشعارات الفورية مقفولة
  CHAT_ENDPOINT: ""         // اتركه فاضي: المساعد بيشتغل محليًا. لتفعيل LLM: "/api/chat" (انظر functions/api/chat.js)
};
