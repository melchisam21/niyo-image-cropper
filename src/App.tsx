import { useEffect, useRef, useState } from 'react'
import { ArrowDownToLine, Check, FileImage, ImagePlus, LoaderCircle, RefreshCw, ShieldCheck, Sparkles, X } from 'lucide-react'
import heic2any from 'heic2any'

type Processed = { url: string; blob: Blob; width: number; height: number; size: number }
const MAX_BYTES = 2 * 1024 * 1024
const MAX_INPUT_BYTES = 30 * 1024 * 1024
const MAX_SIDE = 1600

function formatBytes(bytes: number) {
  return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

async function loadImage(file: File): Promise<HTMLImageElement> {
  let source: Blob = file
  const isHeic = /heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)
  if (isHeic) {
    const converted = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 })
    source = Array.isArray(converted) ? converted[0] : converted
  }
  const objectUrl = URL.createObjectURL(source)
  try {
    const image = new Image()
    image.src = objectUrl
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('This image could not be opened. Try a JPG or PNG file.'))
    })
    return image
  } finally {
    // The image has decoded; its pixels remain available after revoking the source URL.
    URL.revokeObjectURL(objectUrl)
  }
}

function canvasBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not process this image.')), 'image/jpeg', quality)
  })
}

async function makeOutput(file: File): Promise<Processed> {
  const image = await loadImage(file)
  const ratio = 2 / 3
  // Centre-crop to 2:3 (equivalent to 4:6), then cap dimensions to keep memory use sensible.
  let cropWidth = image.naturalWidth
  let cropHeight = image.naturalHeight
  if (cropWidth / cropHeight > ratio) cropWidth = cropHeight * ratio
  else cropHeight = cropWidth / ratio

  const scale = Math.min(1, MAX_SIDE / cropHeight)
  const outWidth = Math.max(1, Math.round(cropWidth * scale))
  const outHeight = Math.max(1, Math.round(cropHeight * scale))
  const sx = (image.naturalWidth - cropWidth) / 2
  const sy = (image.naturalHeight - cropHeight) / 2
  const canvas = document.createElement('canvas')
  canvas.width = outWidth
  canvas.height = outHeight
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Your browser does not support image processing.')
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, sx, sy, cropWidth, cropHeight, 0, 0, outWidth, outHeight)

  // Reduce JPEG quality gradually until under the 2 MB limit.
  let quality = 0.9
  let blob = await canvasBlob(canvas, quality)
  while (blob.size > MAX_BYTES && quality > 0.42) {
    quality = Math.max(0.42, quality - 0.08)
    blob = await canvasBlob(canvas, quality)
  }
  // If quality alone is not enough, downscale dimensions and retry.
  while (blob.size > MAX_BYTES && canvas.width > 480) {
    const nextWidth = Math.round(canvas.width * 0.82)
    const nextHeight = Math.round(canvas.height * 0.82)
    const smaller = document.createElement('canvas')
    smaller.width = nextWidth
    smaller.height = nextHeight
    const smallerContext = smaller.getContext('2d')
    if (!smallerContext) break
    smallerContext.imageSmoothingEnabled = true
    smallerContext.imageSmoothingQuality = 'high'
    smallerContext.drawImage(canvas, 0, 0, nextWidth, nextHeight)
    canvas.width = nextWidth
    canvas.height = nextHeight
    const resizedContext = canvas.getContext('2d')
    if (!resizedContext) break
    resizedContext.drawImage(smaller, 0, 0)
    blob = await canvasBlob(canvas, 0.42)
  }
  if (blob.size > MAX_BYTES) throw new Error('This image could not be reduced below 2 MB. Please try a smaller image.')
  return { url: URL.createObjectURL(blob), blob, width: canvas.width, height: canvas.height, size: blob.size }
}

export default function App() {
  const inputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [result, setResult] = useState<Processed | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url) }, [result])

  async function handleFile(nextFile?: File) {
    if (!nextFile) return
    setError('')
    setResult(null)
    if (!nextFile.type.startsWith('image/') && !/\.(heic|heif)$/i.test(nextFile.name)) {
      setError('Please choose an image file (JPG, PNG, WebP or HEIC).'); return
    }
    if (nextFile.size > MAX_INPUT_BYTES) {
      setError('This prototype accepts uploads up to 30 MB.'); return
    }
    setFile(nextFile)
    setPreview(URL.createObjectURL(nextFile))
    setBusy(true)
    try {
      const processed = await makeOutput(nextFile)
      setResult(processed)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong while processing the image.')
    } finally { setBusy(false) }
  }

  function reset() {
    setFile(null); setPreview(null); setResult(null); setError('')
    if (inputRef.current) inputRef.current.value = ''
  }

  function download() {
    if (!result) return
    const link = document.createElement('a')
    link.href = result.url
    link.download = `${file?.name.replace(/\.[^.]+$/, '') || 'image'}-4x6.jpg`
    document.body.appendChild(link); link.click(); link.remove()
  }

  return (
    <main className="shell">
      <nav className="topbar"><a className="brand" href="#top"><span className="brand-mark"><span /></span> frame<span className="brand-dot">.</span></a><div className="top-note"><ShieldCheck size={15} /> Processed privately in your browser</div></nav>
      <section className="hero" id="top">
        <div className="eyebrow"><Sparkles size={14} /> QUICK IMAGE TOOL</div>
        <h1>The perfect frame.<br /><em>In seconds.</em></h1>
        <p className="intro">Upload a photo. We’ll crop it to a clean 4:6 portrait, optimise the file size, and get it ready to download.</p>
      </section>

      <section className="workspace" aria-label="Image cropper">
        {!preview ? (
          <button className={`dropzone ${dragging ? 'dragging' : ''}`} onClick={() => inputRef.current?.click()}
            onDragOver={e => { e.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)}
            onDrop={e => { e.preventDefault(); setDragging(false); void handleFile(e.dataTransfer.files[0]) }}>
            <span className="upload-icon"><ImagePlus size={25} /></span>
            <strong>Drop your image here</strong>
            <span className="drop-sub">or <u>browse files</u> from your device</span>
            <span className="file-types">JPG · PNG · WEBP · HEIC &nbsp; / &nbsp; MAX 30 MB</span>
          </button>
        ) : (
          <div className="editor">
            <div className="editor-head"><div><span className="eyebrow">YOUR IMAGE</span><div className="filename"><FileImage size={16} /> {file?.name}</div></div><button className="icon-button" onClick={reset} aria-label="Remove image"><X size={18} /></button></div>
            <div className="preview-grid">
              <div className="source-panel"><span className="panel-label">ORIGINAL</span><div className="source-image"><img src={preview} alt="Original upload" /></div><span className="meta">{file ? formatBytes(file.size) : ''}</span></div>
              <div className="arrow-divider"><span>→</span></div>
              <div className="output-panel"><span className="panel-label">4:6 PORTRAIT</span><div className="output-image">{result && <img src={result.url} alt="Cropped 4 by 6 result" />}{busy && <div className="processing"><LoaderCircle className="spin" size={24} /><span>Optimising…</span></div>}</div><span className="meta">{result ? `${result.width} × ${result.height} px` : 'Preparing preview'}</span></div>
            </div>
            {busy && <div className="progress"><span /></div>}
            {result && <div className="result-bar"><div className="result-copy"><span className="success-icon"><Check size={15} /></span><div><strong>Ready to download</strong><small>{formatBytes(result.size)} · Under 2 MB</small></div></div><button className="download-button" onClick={download}>Download <ArrowDownToLine size={17} /></button></div>}
            {!busy && <button className="try-again" onClick={() => inputRef.current?.click()}><RefreshCw size={14} /> Choose another image</button>}
          </div>
        )}
        <input ref={inputRef} type="file" accept="image/*,.heic,.heif" hidden onChange={e => void handleFile(e.target.files?.[0])} />
        {error && <div className="error"><X size={16} /> {error}</div>}
      </section>

      <section className="steps"><div className="step"><span>01</span><div><strong>Upload</strong><p>Choose any photo</p></div></div><div className="step"><span>02</span><div><strong>Auto-crop</strong><p>Perfect 4:6 portrait</p></div></div><div className="step"><span>03</span><div><strong>Download</strong><p>Optimised under 2 MB</p></div></div></section>
      <footer><span>FRAME / IMAGE UTILITY</span><span>YOUR PHOTOS NEVER LEAVE YOUR DEVICE.</span></footer>
    </main>
  )
}
