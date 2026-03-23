/**
 * @module audioWorker
 * @description Web Worker stub for audio compression coordination.
 * ffmpeg.wasm manages its own threading internally.
 */

self.onmessage = async function (e) {
  const { id, type } = e.data;

  if (type === 'ping') {
    self.postMessage({ id, type: 'pong' });
    return;
  }

  self.postMessage({
    id,
    type: 'info',
    message: 'Audio compression is managed by ffmpeg.wasm internal workers',
  });
};
