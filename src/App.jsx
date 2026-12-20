import { useEffect, useRef, useState } from 'react';
import { processImage, MAX_BYTES } from './lib/processImage.js';

const fmt = (b) => (b >= 1e6 ? `${(b / 1e6).toFixed(2)} MB` : `${Math.round(b / 1e3)} KB`);

function download(url, name) {
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export default function App() {
  const [status, setStatus] = useState('idle'); // idle | working | done | error
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [drag, setDrag] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => () => result && URL.revokeObjectURL(result.url), [result]);

  async function handle(file) {
    if (!file) return;
    setStatus('working');
    setError('');
    setResult(null);
    try {
      const r = await processImage(file);
      const url = URL.createObjectURL(r.blob);
      const name = `${file.name.replace(/\.[^.]+$/, '') || 'photo'}_4x6.jpg`;
      setResult({ ...r, url, name, originalSize: file.size });
      setStatus('done');
      download(url, name);
    } catch (e) {
      setError(e.message || 'Something went wrong.');
      setStatus('error');
    } finally {
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <main>
      <h1>4:6 Photo Cropper</h1>
      <p className="sub">
        Upload any photo (JPEG, PNG, WebP, HEIC). It's center-cropped to 4:6 portrait,
        compressed under {fmt(MAX_BYTES)}, and downloaded. Processing happens in your browser.
      </p>

      <label
        className={`drop ${drag ? 'over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); handle(e.dataTransfer.files[0]); }}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/*,.heic,.heif"
          onChange={(e) => handle(e.target.files[0])}
          disabled={status === 'working'}
        />
        {status === 'working' ? 'Processing…' : 'Click to choose a photo, or drop it here'}
      </label>

      {status === 'error' && <p className="error">{error}</p>}

      {result && (
        <section className="result">
          <img src={result.url} alt="Cropped 4:6 result" />
          <div>
            <table>
              <tbody>
                <tr><td>Original</td><td>{result.originalWidth}×{result.originalHeight}, {fmt(result.originalSize)}{result.heic ? ' (HEIC)' : ''}</td></tr>
                <tr><td>Output</td><td>{result.width}×{result.height}, {fmt(result.blob.size)}</td></tr>
                <tr><td>JPEG quality</td><td>{Math.round(result.quality * 100)}</td></tr>
                <tr><td>Time</td><td>{result.ms} ms</td></tr>
              </tbody>
            </table>
            <button onClick={() => download(result.url, result.name)}>Download again</button>
          </div>
        </section>
      )}
    </main>
  );
}
