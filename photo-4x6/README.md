# 4:6 Photo Cropper (React + Express, Vercel)

Upload any photo. It gets center-cropped to 4:6 portrait, compressed under 2 MB as a JPEG, and downloaded.

- **React (Vite)**: the UI, plus all image processing in `src/lib/processImage.js`
- **Express on Node**: `api/index.js`, a minimal API (`/api/health`) deployed by Vercel as one serverless function
- No database and no login: nothing is stored anywhere

## Run locally
```bash
npm install
# terminal 1
npm run dev:api
# terminal 2
npm run dev        # http://localhost:5173
```

## Deploy to Vercel
1. Push the repo to GitHub, then import it in Vercel. It detects Vite on its own (build `npm run build`, output `dist`).
2. Deploy. No environment variables are needed. `/api/*` goes to the Express app (see `vercel.json`).

## How a 10 MB sideways HEIC is handled
1. **Size**: the file is never uploaded. Vercel rejects request bodies over about 4.5 MB, so sending 10 MB to the server would fail. Instead the browser processes it locally, which is also faster and keeps the photo private.
2. **Detecting HEIC**: the app checks the MIME type, the file extension, *and* the magic bytes (`ftypheic`, `ftypmif1`, …). Windows and Chrome often report `file.type` as an empty string for HEIC.
3. **Decoding**: it first tries the browser's native decoder (`createImageBitmap`). Safari 17+ decodes HEIC itself. If that fails, it lazy-loads `heic2any` (libheif compiled to WASM), so only HEIC users download that roughly 1 MB library.
4. **Sideways**: `createImageBitmap(file, { imageOrientation: 'from-image' })` applies the EXIF orientation for JPEGs. For HEIC, libheif applies the `irot`/`imir` transform boxes while converting. Either way, the crop is calculated on the upright image, so a sideways portrait is not cropped as if it were a landscape.
5. **Crop**: the largest centered 4:6 rectangle (width = height × 2/3), with output capped at 1600×2400 (a 4×6" print at 400 dpi).
6. **Compress under 2 MB**: it tries JPEG quality 0.92 first. If that's too big, it binary-searches the quality between 0.4 and 0.92 (6 encodes). If 0.4 is still too big, it scales the pixels down by 20% and repeats. The limit is 2,000,000 bytes, so it passes whether "2 MB" means decimal or binary.
7. **Memory**: a 12 MP decode takes about 48 MB of RAM, and `bitmap.close()` frees it right away.

**Possible improvements**: move processing to a Web Worker with `OffscreenCanvas` so the UI never freezes; add face or saliency-aware cropping instead of a plain center crop. For server-side processing, upload straight to S3 or Vercel Blob with a presigned URL, then process it with `sharp` (`.rotate()` applies EXIF, and libvips with libheif decodes HEIC).
