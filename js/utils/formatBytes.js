/**
 * @module formatBytes
 * @description Human-readable file size formatting.
 */

/**
 * Format a byte count to a human-readable string.
 * @param {number} bytes - Number of bytes.
 * @param {number} [decimals=2] - Decimal places.
 * @returns {string} Formatted size string (e.g., "1.45 MB").
 */
export function formatBytes(bytes, decimals = 2) {
  if (bytes === 0) return '0 B';
  if (bytes < 0) return '—';

  const k = 1024;
  const dm = Math.max(0, decimals);
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];

  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const val = bytes / Math.pow(k, i);

  return `${val.toFixed(dm)} ${sizes[i]}`;
}

/**
 * Format milliseconds to a human-readable time string.
 * @param {number} ms - Milliseconds.
 * @returns {string} e.g., "1.2s", "3m 45s"
 */
export function formatTime(ms) {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1)}s`;
  const m = Math.floor(s / 60);
  const rem = Math.round(s % 60);
  return `${m}m ${rem}s`;
}
