/**
 * @module zipExporter
 * @description Batch ZIP download using JSZip from CDN + native download.
 * Uses a native <a download> approach instead of FileSaver.js for reliability.
 */

let JSZip = null;

/**
 * Lazy-load JSZip.
 */
async function loadJSZip() {
  if (!JSZip) {
    const mod = await import('https://esm.sh/jszip@3.10.1');
    JSZip = mod.default || mod;
  }
}

/**
 * Download a single Blob/File using native browser download.
 * Creates a temporary <a> element with the download attribute.
 * @param {Blob} blob - The blob to download.
 * @param {string} filename - The desired filename with extension.
 */
export function downloadFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename || 'download';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();

  // Cleanup after a short delay to ensure download starts
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 200);
}

/**
 * Create a ZIP from multiple files and trigger download.
 * @param {Array<{name: string, blob: Blob}>} files
 * @param {string} [zipName='compresskit-output.zip']
 */
export async function downloadAsZip(files, zipName = 'compresskit-output.zip') {
  await loadJSZip();

  const zip = new JSZip();
  for (const f of files) {
    zip.file(f.name, f.blob);
  }

  const content = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  downloadFile(content, zipName);
}
