/* كتابي: استقبال صورة واحدة multipart (حقل اسمه file) في الذاكرة. الحد 2MB، والـ mimetype لازم image/*.
   الـ mimetype بيجي من العميل فمش كفاية لوحده؛ فحص البايتات بيتعمل في الـ controller (utils/image.js). */
import multer from 'multer';
import { AppError } from '../utils/AppError.js';

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

export function createImageUpload({ maxBytes = MAX_IMAGE_BYTES } = {}) {
  const parser = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1, fields: 0, parts: 2 },
    fileFilter(req, file, cb) {
      if (!/^image\//i.test(file.mimetype)) return cb(new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Only image files are allowed'));
      cb(null, true);
    },
  }).single('file');

  return function imageUpload(req, res, next) {
    // رفض بدري لو الحجم المعلن أكبر بكتير (من غير ما نقرأ الجسم)
    const declared = Number(req.headers['content-length']);
    if (Number.isFinite(declared) && declared > maxBytes + 64 * 1024) {
      return next(new AppError(413, 'FILE_TOO_LARGE', `Image must be at most ${maxBytes / 1024 / 1024}MB`));
    }
    parser(req, res, (err) => {
      if (err) {
        if (err instanceof AppError) return next(err);
        if (err.code === 'LIMIT_FILE_SIZE') return next(new AppError(413, 'FILE_TOO_LARGE', `Image must be at most ${maxBytes / 1024 / 1024}MB`));
        if (err.code === 'LIMIT_UNEXPECTED_FILE') return next(new AppError(400, 'UNEXPECTED_FILE', 'Send exactly one file in the "file" field'));
        return next(new AppError(400, 'BAD_UPLOAD', 'Malformed upload'));
      }
      if (!req.file) return next(new AppError(400, 'NO_FILE', 'Send an image in the "file" field as multipart/form-data'));
      next();
    });
  };
}
