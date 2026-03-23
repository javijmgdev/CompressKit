/**
 * @module videoWorker
 * @description Web Worker stub for video compression coordination.
 * ffmpeg.wasm manages its own threading internally.
 * This worker provides the message-passing interface.
 */

self.onmessage = async function (e) {
  const { id, type } = e.data;

  if (type === 'ping') {
    self.postMessage({ id, type: 'pong' });
    return;
  }

  // ffmpeg.wasm uses its own internal worker/thread pool.
  // Video compression is coordinated from the main thread
  // with progress reporting via the ffmpeg event system.
  self.postMessage({
    id,
    type: 'info',
    message: 'Video compression is managed by ffmpeg.wasm internal workers',
  });
};
