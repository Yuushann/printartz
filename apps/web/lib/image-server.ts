import sharp from "sharp";

/** Reduced-quality preview for the browser (the sharp original stays server-side). */
export async function makePreview(png: Buffer, width = 640): Promise<Buffer> {
  return sharp(png).resize({ width, withoutEnlargement: true }).jpeg({ quality: 62 }).toBuffer();
}

/**
 * Whitespace trim (Renderer V2, server-side): find the tight bounding box of the
 * artwork against the corner-average background colour and crop to it, so the
 * caller can place it at an exact physical size.
 */
export async function trimWhitespace(
  png: Buffer,
  { threshold = 28, paddingFrac = 0.02 }: { threshold?: number; paddingFrac?: number } = {},
): Promise<Buffer> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width;
  const h = info.height;
  const px = (x: number, y: number) => (y * w + x) * 4;
  const corners = [px(0, 0), px(w - 1, 0), px(0, h - 1), px(w - 1, h - 1)];
  let br = 0, bg = 0, bb = 0;
  for (const c of corners) {
    br += data[c]; bg += data[c + 1]; bb += data[c + 2];
  }
  br /= 4; bg /= 4; bb /= 4;

  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = px(x, y);
      if (data[i + 3] < 16) continue;
      if (Math.abs(data[i] - br) + Math.abs(data[i + 1] - bg) + Math.abs(data[i + 2] - bb) > threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return png; // blank image: nothing to trim

  const pad = Math.round(Math.max(maxX - minX, maxY - minY) * paddingFrac);
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(w - 1, maxX + pad);
  maxY = Math.min(h - 1, maxY + pad);
  return sharp(png)
    .extract({ left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 })
    .png()
    .toBuffer();
}
