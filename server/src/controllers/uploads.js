/* كتابي: controller رفع الصور. بيرجّع { data: { url } } والرابط بيتبعت بعدين في photo_url/photo2_url لـ POST /listings. */
import { AppError } from '../utils/AppError.js';
import { sniffImage } from '../utils/image.js';

export function createUploadsController({ cloudinary }) {
  return {
    async image(req, res) {
      cloudinary.assertEnabled();
      const mime = sniffImage(req.file.buffer);
      if (!mime) throw new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Only JPEG, PNG or WebP images are allowed');
      const { url } = await cloudinary.uploadImage(req.file.buffer, mime, req.user.id);
      res.status(201).json({ data: { url } });
    },
  };
}
