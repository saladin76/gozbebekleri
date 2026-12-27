import { MAX_IMAGE_BYTES } from "./image-file-rules";

/**
 * Shrink a photograph in the browser before it is uploaded.
 *
 * Two problems, one fix.
 *
 * The first is that the upload was failing outright. A serverless function on
 * the platform accepts a request body of about 4.5 MB, which no route setting
 * raises — `maxDuration` is a time limit, not a size one. The browser was
 * allowing 8 MB, so a photograph between the two was refused by the platform
 * before the route ran, and the refusal is not the route's JSON, so the form
 * could only show its generic "تعذّر رفع الصورة". A field photograph from a
 * phone is routinely in exactly that band.
 *
 * The second is that it did not need to be that large anyway. The gallery
 * renders these at a few hundred pixels and the site serves them to donors on
 * phones; a 12-megapixel original is between eight and twenty times the pixels
 * anyone sees, and every byte of it is paid for twice — once on the upload and
 * again on every page view.
 *
 * So the long edge is capped and the image re-encoded. An 8 MB phone photo
 * comes out around 400 KB with no visible difference at the sizes it is shown.
 *
 * Fails open: anything that goes wrong returns the original file, and the size
 * check that follows decides. A broken compressor must not become a second way
 * for an upload to fail.
 */

/** Long edge, in pixels. Twice the widest the site ever renders one. */
export const MAX_IMAGE_EDGE = 2000;

/** Below this, re-encoding costs quality and saves nothing worth having. */
const COMPRESS_ABOVE_BYTES = 900 * 1024;

/**
 * Formats that must pass through untouched: a vector has no pixels to resample,
 * and drawing an animation to a canvas keeps one frame and silently discards
 * the rest.
 */
const PASS_THROUGH = new Set(["image/svg+xml", "image/gif"]);

export interface CompressionResult {
  file: File;
  /** The original size, when the file was actually re-encoded. */
  originalBytes?: number;
}

export async function compressImage(file: File): Promise<CompressionResult> {
  if (PASS_THROUGH.has(file.type.toLowerCase())) return { file };
  if (file.size <= COMPRESS_ABOVE_BYTES) return { file };
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") return { file };

  let bitmap: ImageBitmap | null = null;
  try {
    // `from-image` applies the EXIF rotation; without it a portrait photo
    // taken on a phone is re-encoded on its side, and the rotation flag is
    // lost in the process so nothing downstream can put it back.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });

    const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return { file };
    context.drawImage(bitmap, 0, 0, width, height);

    // JPEG rather than the source type: a photograph in PNG is several times
    // the size for no gain, and transparency on a field photograph would only
    // come from a screenshot, which this does not shrink much anyway.
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (!blob || blob.size >= file.size) return { file };

    const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
    return { file: new File([blob], name, { type: "image/jpeg", lastModified: Date.now() }), originalBytes: file.size };
  } catch {
    return { file };
  } finally {
    bitmap?.close?.();
  }
}

/** True when even a compressed file is still too big to send. */
export function stillTooLarge(file: File): boolean {
  return file.size > MAX_IMAGE_BYTES;
}
