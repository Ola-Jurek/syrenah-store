import sharp from "sharp";

export const IMAGE_MAX_WIDTH = 1920;
export const IMAGE_WEBP_QUALITY = 80;
/** Poniżej tego rozmiaru skrypt uznaje plik za już OK (chyba że --force). */
export const IMAGE_SKIP_BELOW_BYTES = 350 * 1024;

export async function optimizeImageBuffer(input: Buffer): Promise<Buffer> {
  return sharp(input)
    .rotate()
    .resize({ width: IMAGE_MAX_WIDTH, withoutEnlargement: true })
    .webp({ quality: IMAGE_WEBP_QUALITY })
    .toBuffer();
}
