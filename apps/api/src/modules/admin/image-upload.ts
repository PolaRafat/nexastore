import multer from 'multer';
import { AppError } from '../../shared/errors/app-error.js';
import { ERROR_CODES } from '../../shared/errors/error-codes.js';
import { ACCEPTED_IMAGE_MIME_TYPES } from '../../shared/storage/image-storage.js';

export const MAX_IMAGES_PER_REQUEST = 8;

/**
 * Reads the upload into memory instead of writing straight to disk: the file is
 * only written once the row that points at it can be created, so a rejected
 * request leaves no orphan files. The size and type checks happen here, before
 * a byte is stored.
 */
export function createImageUpload(options: { maxBytes: number }) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: options.maxBytes, files: MAX_IMAGES_PER_REQUEST, fields: 4 },
    fileFilter(_req, file, callback) {
      if (!ACCEPTED_IMAGE_MIME_TYPES.includes(file.mimetype)) {
        callback(
          new AppError(
            422,
            ERROR_CODES.UNSUPPORTED_IMAGE_TYPE,
            'Only JPEG, PNG and WebP images are accepted.',
          ),
        );
        return;
      }
      callback(null, true);
    },
  });
}
