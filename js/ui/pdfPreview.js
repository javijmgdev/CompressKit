/**
 * @module pdfPreview
 * @description PDF page rendering using PDF.js for before/after comparison.
 * Lazy-loads PDF.js from CDN on first use.
 */

let pdfjsLib = null;
let originalPdfDoc = null;
let compressedPdfDoc = null;
let currentPage = 1;

/**
 * Lazy-load PDF.js.
 */
async function loadPDFJS() {
  if (!pdfjsLib) {
    pdfjsLib = await import('https://esm.sh/pdfjs-dist@4.4.168/build/pdf.min.mjs');
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://esm.sh/pdfjs-dist@4.4.168/build/pdf.worker.min.mjs';
  }
}

/**
 * Load and render a PDF for comparison.
 * @param {Blob} originalBlob - Original PDF.
 * @param {Blob} compressedBlob - Compressed PDF.
 */
export async function initPDFPreview(originalBlob, compressedBlob) {
  await loadPDFJS();

  const origData = new Uint8Array(await originalBlob.arrayBuffer());
  const compData = new Uint8Array(await compressedBlob.arrayBuffer());

  originalPdfDoc = await pdfjsLib.getDocument({ data: origData }).promise;
  compressedPdfDoc = await pdfjsLib.getDocument({ data: compData }).promise;

  currentPage = 1;
  updatePageInfo();
  await renderPage(currentPage);
}

/**
 * Render a specific page on both canvases.
 * @param {number} pageNum - Page number (1-indexed).
 */
async function renderPage(pageNum) {
  if (!originalPdfDoc || !compressedPdfDoc) return;

  const canvasOrig = document.getElementById('pdfCanvasOriginal');
  const canvasComp = document.getElementById('pdfCanvasCompressed');

  if (!canvasOrig || !canvasComp) return;

  await renderPageToCanvas(originalPdfDoc, pageNum, canvasOrig);
  await renderPageToCanvas(compressedPdfDoc, pageNum, canvasComp);
}

/**
 * Render a PDF document page onto a canvas.
 * @param {Object} pdfDoc - PDF.js document.
 * @param {number} pageNum - Page number.
 * @param {HTMLCanvasElement} canvas - Target canvas.
 */
async function renderPageToCanvas(pdfDoc, pageNum, canvas) {
  const page = await pdfDoc.getPage(pageNum);
  const scale = canvas.parentElement.clientWidth / page.getViewport({ scale: 1 }).width;
  const viewport = page.getViewport({ scale: Math.min(scale, 2) });

  canvas.width = viewport.width;
  canvas.height = viewport.height;

  const ctx = canvas.getContext('2d');
  await page.render({
    canvasContext: ctx,
    viewport: viewport,
  }).promise;
}

/**
 * Navigate to next page.
 */
export function nextPage() {
  if (!originalPdfDoc) return;
  if (currentPage < originalPdfDoc.numPages) {
    currentPage++;
    updatePageInfo();
    renderPage(currentPage);
  }
}

/**
 * Navigate to previous page.
 */
export function prevPage() {
  if (currentPage > 1) {
    currentPage--;
    updatePageInfo();
    renderPage(currentPage);
  }
}

/**
 * Update page info display.
 */
function updatePageInfo() {
  const el = document.getElementById('pdfPageInfo');
  if (el && originalPdfDoc) {
    el.textContent = `${currentPage} / ${originalPdfDoc.numPages}`;
  }
}

/**
 * Initialize PDF page navigation.
 */
export function initPDFNavigation() {
  document.getElementById('btnPdfPrev')?.addEventListener('click', prevPage);
  document.getElementById('btnPdfNext')?.addEventListener('click', nextPage);
}

/**
 * Render a single PDF for preview (original only, before compression).
 * @param {Blob} blob
 * @param {string} canvasId
 */
export async function renderSinglePDF(blob, canvasId) {
  await loadPDFJS();
  const data = new Uint8Array(await blob.arrayBuffer());
  const pdfDoc = await pdfjsLib.getDocument({ data }).promise;
  const canvas = document.getElementById(canvasId);
  if (canvas) {
    await renderPageToCanvas(pdfDoc, 1, canvas);
  }
}
