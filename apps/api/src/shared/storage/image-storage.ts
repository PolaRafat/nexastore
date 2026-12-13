import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { imageSize } from 'image-size';
import { AppError } from '../errors/app-error.js';
import { ERROR_CODES } from '../errors/error-codes.js';

/** A file as multer hands it over, before anything is written to disk. */
export type IncomingImage = {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
};

export type StoredImage = {
  /** Path relative to the storage root, e.g. "products/<id>/<file>.jpg". */
  storageKey: string;
  /** What the browser requests, e.g. "/uploads/products/<id>/<file>.jpg". */
  url: string;
  width: number;
  height: number;
};

/**
 * Product images are the one thing in this API that is not just a row, so the
 * file system sits behind this interface. Uploads are local files today; before
 * deploy the same interface gets a Cloudinary implementation and no module
 * above this one changes.
 */
export type ImageStorage = {
  readonly rootDir: string;
  readonly publicPrefix: string;
  save(folder: string, file: IncomingImage): Promise<StoredImage>;
  remove(storageKey: string): Promise<void>;
};

const EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const ACCEPTED_IMAGE_MIME_TYPES = Object.keys(EXTENSION_BY_MIME);

export function createImageStorage(options: {
  rootDir: string;
  publicPrefix: string;
}): ImageStorage {
  const rootDir = path.resolve(options.rootDir);
  const publicPrefix = options.publicPrefix.replace(/\/+$/, '');

  // Created once at startup: express.static is mounted on it, and a missing
  // folder there is a confusing 404 for every image.
  mkdirSync(rootDir, { recursive: true });

  async function save(folder: string, file: IncomingImage): Promise<StoredImage> {
    const extension = EXTENSION_BY_MIME[file.mimetype];
    if (!extension) {
      throw new AppError(
        422,
        ERROR_CODES.UNSUPPORTED_IMAGE_TYPE,
        'Only JPEG, PNG and WebP images are accepted.',
      );
    }

    // The file name and the declared content type are both just claims made by
    // the client. Reading the real header is what proves this is an image.
    let dimensions: { width?: number; height?: number };
    try {
      dimensions = imageSize(file.buffer);
    } catch {
      throw new AppError(
        422,
        ERROR_CODES.UNSUPPORTED_IMAGE_TYPE,
        'That file is not a readable image.',
      );
    }

    const { width, height } = dimensions;
    if (!width || !height) {
      throw new AppError(
        422,
        ERROR_CODES.UNSUPPORTED_IMAGE_TYPE,
        'That image has no readable dimensions.',
      );
    }

    const storageKey = `${folder.replace(/^\/+|\/+$/g, '')}/${randomUUID()}.${extension}`;
    const target = path.join(rootDir, storageKey);

    await mkdir(path.dirname(target), { recursive: true });
    // 'wx' refuses to overwrite: a generated key should never collide, and if it
    // somehow does, losing the other file is worse than failing here.
    await writeFile(target, file.buffer, { flag: 'wx' });

    return { storageKey, url: `${publicPrefix}/${storageKey}`, width, height };
  }

  async function remove(storageKey: string): Promise<void> {
    const target = path.join(rootDir, storageKey);
    // A key that resolves outside the storage root is not ours to delete.
    if (!target.startsWith(rootDir + path.sep)) return;
    await rm(target, { force: true });
  }

  return { rootDir, publicPrefix, save, remove };
}
