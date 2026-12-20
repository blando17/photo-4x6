// All image work happens in the browser: decode -> fix orientation -> center-crop 4:6 -> compress < 2 MB.

export const MAX_BYTES = 2_000_000; // "under 2 MB" holds for both 2 MB (decimal) and 2 MiB
const RATIO = 4 / 6; // width / height, portrait
const MAX_HEIGHT = 2400; // 1600x2400 is plenty for a 4x6" print at 400 dpi
const MIN_HEIGHT = 300;

// Detect HEIC by MIME, extension, OR magic bytes (Windows/Chrome often report type "").
export async function isHeic(file) {
  if (/image\/hei[cf]/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)) return true;
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const box = String.fromCharCode(...head.slice(4, 12)); // e.g. "ftypheic"
  return box.startsWith('ftyp') && /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)/.test(box.slice(4));
}

// imageOrientation: 'from-image' applies the EXIF rotation, so sideways phone photos come out upright.
async function decode(file) {
  const heic = await isHeic(file);
  try {
    // Safari 17+ decodes HEIC natively; every browser handles JPEG/PNG/WebP here.
    return { bitmap: await createImageBitmap(file, { imageOrientation: 'from-image' }), heic };
  } catch {
    if (!heic) throw new Error('This file could not be read as an image.');
  }
  // Chrome/Firefox can't decode HEIC: lazy-load the converter (only HEIC users pay for it).
  // libheif applies the HEIC rotation box (irot) while converting, so output is upright.
  const { default: heic2any } = await import('heic2any');
  const out = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.95 });
  const jpeg = Array.isArray(out) ? out[0] : out;
  return { bitmap: await createImageBitmap(jpeg, { imageOrientation: 'from-image' }), heic };
}

// Largest centered 4:6 rectangle that fits inside w x h.
export function cropRect(w, h) {
  if (w / h > RATIO) {
    const cw = Math.round(h * RATIO);
    return { x: Math.round((w - cw) / 2), y: 0, w: cw, h };
  }
  const ch = Math.round(w / RATIO);
  return { x: 0, y: Math.round((h - ch) / 2), w, h: ch };
}

function render(bitmap, rect, outH) {
  const outW = Math.round(outH * RATIO);
  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // transparent PNGs -> white, since JPEG has no alpha
  ctx.fillRect(0, 0, outW, outH);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, rect.x, rect.y, rect.w, rect.h, 0, 0, outW, outH);
  return canvas;
}

const toBlob = (canvas, q) =>
  new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Encoding failed'))), 'image/jpeg', q)
  );

// Try high quality first; otherwise binary-search the highest quality that fits.
async function compress(canvas) {
  const first = await toBlob(canvas, 0.92);
  if (first.size < MAX_BYTES) return { blob: first, quality: 0.92 };
  let lo = 0.4, hi = 0.92, best = null;
  for (let i = 0; i < 6; i++) {
    const q = (lo + hi) / 2;
    const blob = await toBlob(canvas, q);
    if (blob.size < MAX_BYTES) { best = { blob, quality: q }; lo = q; } else { hi = q; }
  }
  if (best) return best;
  const floor = await toBlob(canvas, 0.4);
  return floor.size < MAX_BYTES ? { blob: floor, quality: 0.4 } : null;
}

export async function processImage(file) {
  const t0 = performance.now();
  const { bitmap, heic } = await decode(file);
  try {
    const rect = cropRect(bitmap.width, bitmap.height);
    let outH = Math.min(rect.h, MAX_HEIGHT);
    // If even quality 0.4 is too big (very noisy images), shrink the pixels and try again.
    for (;;) {
      const canvas = render(bitmap, rect, outH);
      const result = await compress(canvas);
      if (result) {
        return {
          ...result,
          width: canvas.width,
          height: canvas.height,
          originalWidth: bitmap.width,
          originalHeight: bitmap.height,
          heic,
          ms: Math.round(performance.now() - t0),
        };
      }
      outH = Math.round(outH * 0.8);
      if (outH < MIN_HEIGHT) throw new Error('Could not compress this image under 2 MB.');
    }
  } finally {
    bitmap.close();
  }
}
