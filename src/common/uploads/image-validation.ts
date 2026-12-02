import * as sharp from 'sharp';
import { BYTES_PER_MB, IMAGE_UPLOAD } from '@common/uploads/image-upload.constants';

export interface ImageUploadRules {
  maxMb: number;
  minDimensionPx: number;
}

/**
 * Checks an upload by content, never by the client-sent MIME type or
 * extension: sharp decodes the header and reports the real format, so an SVG
 * renamed to ".png" is still rejected.
 */
export async function isAcceptedImage(
  file: Express.Multer.File | undefined,
  rules: ImageUploadRules,
): Promise<boolean> {
  if (!file?.buffer?.length || file.size > rules.maxMb * BYTES_PER_MB) return false;

  let metadata: sharp.Metadata;
  try {
    metadata = await sharp(file.buffer, {
      limitInputPixels: IMAGE_UPLOAD.maxInputPixels,
    }).metadata();
  } catch {
    return false;
  }

  return (
    IMAGE_UPLOAD.acceptedFormats.includes(metadata.format ?? '') &&
    (metadata.width ?? 0) >= rules.minDimensionPx &&
    (metadata.height ?? 0) >= rules.minDimensionPx
  );
}
