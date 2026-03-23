/**
 * @module statsPanel
 * @description Real-time compression statistics panel.
 */

import { formatBytes, formatTime } from '../utils/formatBytes.js';

/**
 * Update the stats panel with compression results.
 * @param {Object} stats
 * @param {number} stats.originalSize - Original size in bytes.
 * @param {number} stats.compressedSize - Compressed size in bytes.
 * @param {number} stats.timeMs - Processing time in milliseconds.
 * @param {string} [stats.category] - 'image'|'video'|'audio'|'pdf'.
 * @param {number} [stats.width] - Width (images/video).
 * @param {number} [stats.height] - Height (images/video).
 * @param {number} [stats.duration] - Duration in seconds (audio/video).
 * @param {string} [stats.codec] - Codec used.
 */
export function updateStats(stats) {
  const card = document.getElementById('statsCard');
  if (card) card.style.display = '';

  const {
    originalSize,
    compressedSize,
    timeMs,
    category,
    width,
    height,
    duration,
    codec,
  } = stats;

  // Sizes
  setStatValue('statOrigSize', formatBytes(originalSize));
  setStatValue('statCompSize', formatBytes(compressedSize));

  // Reduction percentage
  const reduction = originalSize > 0
    ? ((1 - compressedSize / originalSize) * 100)
    : 0;
  const reductionEl = document.getElementById('statReduction');
  if (reductionEl) {
    reductionEl.textContent = `${reduction.toFixed(1)}%`;
    // Color based on reduction
    reductionEl.className = 'stat-item__value';
    if (reduction > 50) {
      reductionEl.classList.add('stat-item__value--green');
    } else if (reduction > 20) {
      reductionEl.classList.add('stat-item__value--yellow');
    } else {
      reductionEl.classList.add('stat-item__value--orange');
    }
  }

  // Time
  setStatValue('statTime', formatTime(timeMs));

  // Progress bar
  const bar = document.getElementById('reductionBar');
  const progress = document.getElementById('reductionProgress');
  if (bar && progress) {
    const pct = Math.min(100, Math.max(0, reduction));
    bar.style.width = `${pct}%`;
    bar.className = 'progress__bar';
    if (reduction > 50) {
      bar.classList.add('progress__bar--green');
    } else if (reduction > 20) {
      bar.classList.add('progress__bar--yellow');
    } else {
      bar.classList.add('progress__bar--orange');
    }
    progress.classList.remove('progress--active');
  }

  // Dimensions (image/video)
  const dimItem = document.getElementById('statDimensionsItem');
  if (dimItem) {
    if ((category === 'image' || category === 'video') && width && height) {
      dimItem.style.display = '';
      setStatValue('statDimensions', `${width} × ${height}`);
    } else {
      dimItem.style.display = 'none';
    }
  }

  // Duration (audio/video)
  const durItem = document.getElementById('statDurationItem');
  if (durItem) {
    if ((category === 'audio' || category === 'video') && duration) {
      durItem.style.display = '';
      setStatValue('statDuration', formatDuration(duration));
    } else {
      durItem.style.display = 'none';
    }
  }

  // Codec
  const codecItem = document.getElementById('statCodecItem');
  if (codecItem) {
    if (codec) {
      codecItem.style.display = '';
      setStatValue('statCodec', codec);
    } else {
      codecItem.style.display = 'none';
    }
  }

  // Show download button
  const btnDL = document.getElementById('btnDownloadSingle');
  if (btnDL) btnDL.style.display = '';
}

/**
 * Show processing state in the stats panel.
 */
export function showProcessing() {
  const card = document.getElementById('statsCard');
  if (card) card.style.display = '';

  const bar = document.getElementById('reductionBar');
  const progress = document.getElementById('reductionProgress');
  if (bar && progress) {
    bar.style.width = '100%';
    bar.className = 'progress__bar progress__bar--blue';
    progress.classList.add('progress--active');
  }
}

/**
 * Reset the stats panel to empty state.
 */
export function resetStats() {
  setStatValue('statOrigSize', '—');
  setStatValue('statCompSize', '—');
  setStatValue('statReduction', '—');
  setStatValue('statTime', '—');

  const card = document.getElementById('statsCard');
  if (card) card.style.display = 'none';

  const btnDL = document.getElementById('btnDownloadSingle');
  if (btnDL) btnDL.style.display = 'none';
}

/**
 * Set a stat value by element ID.
 */
function setStatValue(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

/**
 * Format seconds to MM:SS.
 * @param {number} seconds
 * @returns {string}
 */
function formatDuration(seconds) {
  if (!seconds || !isFinite(seconds)) return '—';
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}
