# Frame — 4:6 Image Cropper

A browser-only React + TypeScript image utility built for the Niyo Product Builder Intern proof of work.

## Features
- Upload JPG, PNG, WebP and HEIC/HEIF images (HEIC conversion via `heic2any`).
- Automatically centre-crop to 4:6 (2:3) portrait ratio.
- Resize large images and iteratively reduce JPEG quality to stay below 2 MB.
- Preview original and processed images, compare file sizes, and download the result.
- Files are processed locally in the browser; no upload server or public file URL is used.
- Drag-and-drop, validation and helpful error states.

## Run locally

```bash
npm install
npm run dev
```

## Build for deployment

```bash
npm run build
```

Deploy the project to Vercel by importing the folder/repository. Framework preset: Vite. Build command: `npm run build`. Output directory: `dist`.

## Technical notes / interview discussion
- The crop uses a centred 2:3 rectangle. For landscape images it trims the sides; for portrait images it trims the top/bottom.
- Canvas draws the crop to a new bitmap and `toBlob('image/jpeg', quality)` encodes it.
- JPEG quality is lowered in steps; if still over 2 MB, dimensions are reduced and encoding is retried. The app verifies the final Blob size before enabling download.
- HEIC/HEIF is converted to JPEG client-side using `heic2any` before decoding. A production implementation should also explicitly validate orientation handling for device-specific HEIC/EXIF samples, use a worker for expensive conversion, and consider server-side processing for very large uploads or unsupported browsers.
- The demo accepts source files up to 30 MB to limit browser memory pressure. The output is capped at 2 MB (2,097,152 bytes).
