/**
 * @module imageWorker
 * @description Web Worker for image compression.
 * Receives files, runs compression in background, posts results back.
 *
 * NOTE: Since browser-image-compression uses its own internal web worker,
 * and Canvas API is not available in worker context, this worker acts as
 * a message relay for main-thread compression coordination.
 * The actual heavy lifting is done via the library's internal worker.
 */

// In a pure Web Worker, we can't access DOM/Canvas, so image compression
// is handled on the main thread with browser-image-compression's built-in
// web worker support. This file is kept as a placeholder for the architecture
// and can be extended with OffscreenCanvas where supported.

self.onmessage = async function (e) {
  const { id, type, data } = e.data;

  if (type === 'ping') {
    self.postMessage({ id, type: 'pong' });
    return;
  }

  // For future OffscreenCanvas support
  self.postMessage({
    id,
    type: 'error',
    error: 'Image compression runs on main thread via browser-image-compression worker',
  });
};
