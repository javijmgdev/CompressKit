/**
 * @module videoPlayer
 * @description Synchronized dual HTML5 video players for before/after comparison.
 */

let videoOrigEl = null;
let videoCompEl = null;
let syncing = false;

/**
 * Initialize video player synchronization.
 */
export function initVideoPlayers() {
  videoOrigEl = document.getElementById('videoOriginal');
  videoCompEl = document.getElementById('videoCompressed');

  if (!videoOrigEl || !videoCompEl) return;

  // Sync play/pause
  videoOrigEl.addEventListener('play', () => {
    if (!syncing) {
      syncing = true;
      videoCompEl.play();
      syncing = false;
    }
  });
  videoOrigEl.addEventListener('pause', () => {
    if (!syncing) {
      syncing = true;
      videoCompEl.pause();
      syncing = false;
    }
  });
  videoCompEl.addEventListener('play', () => {
    if (!syncing) {
      syncing = true;
      videoOrigEl.play();
      syncing = false;
    }
  });
  videoCompEl.addEventListener('pause', () => {
    if (!syncing) {
      syncing = true;
      videoOrigEl.pause();
      syncing = false;
    }
  });

  // Sync seek
  videoOrigEl.addEventListener('seeked', () => {
    if (!syncing && Math.abs(videoOrigEl.currentTime - videoCompEl.currentTime) > 0.5) {
      syncing = true;
      videoCompEl.currentTime = videoOrigEl.currentTime;
      syncing = false;
    }
  });
  videoCompEl.addEventListener('seeked', () => {
    if (!syncing && Math.abs(videoCompEl.currentTime - videoOrigEl.currentTime) > 0.5) {
      syncing = true;
      videoOrigEl.currentTime = videoCompEl.currentTime;
      syncing = false;
    }
  });
}

/**
 * Set video sources for comparison.
 * @param {Blob} originalBlob
 * @param {Blob} compressedBlob
 */
export function setVideoSources(originalBlob, compressedBlob) {
  if (!videoOrigEl) videoOrigEl = document.getElementById('videoOriginal');
  if (!videoCompEl) videoCompEl = document.getElementById('videoCompressed');

  if (videoOrigEl) {
    videoOrigEl.src = URL.createObjectURL(originalBlob);
  }
  if (videoCompEl) {
    videoCompEl.src = URL.createObjectURL(compressedBlob);
  }
}

/**
 * Clean up video player URLs.
 */
export function destroyVideoPlayers() {
  if (videoOrigEl?.src) {
    URL.revokeObjectURL(videoOrigEl.src);
    videoOrigEl.src = '';
  }
  if (videoCompEl?.src) {
    URL.revokeObjectURL(videoCompEl.src);
    videoCompEl.src = '';
  }
}
