/* كتابي: التعرّف على نوع الصورة من أول بايتات الملف (الـ mimetype اللي العميل بيبعته ممكن يتزوّر).
   المسموح jpeg/png/webp بس، زي قيد base64 القديم. SVG وGIF وغيرهم مرفوضين. */
export function sniffImage(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}
