/**
 * @module targetSizeSolver
 * @description Binary search to find optimal quality for a target file size.
 */

/**
 * Find the optimal quality setting to produce a file at or below the target size.
 * Uses binary search with up to maxIterations attempts.
 *
 * @param {Function} compressFn - Async function(quality: number) => Blob. Quality is 0-100.
 * @param {number} targetBytes - Target max file size in bytes.
 * @param {Object} [options]
 * @param {number} [options.minQuality=5] - Minimum quality to try.
 * @param {number} [options.maxQuality=100] - Maximum quality to try.
 * @param {number} [options.maxIterations=8] - Max binary search iterations.
 * @param {Function} [options.onProgress] - Called with {iteration, quality, size}.
 * @returns {Promise<{blob: Blob, quality: number, iterations: number}>}
 */
export async function findOptimalQuality(compressFn, targetBytes, options = {}) {
  const {
    minQuality = 5,
    maxQuality = 100,
    maxIterations = 8,
    onProgress,
  } = options;

  let lo = minQuality;
  let hi = maxQuality;
  let bestBlob = null;
  let bestQuality = lo;
  let iterations = 0;

  while (lo <= hi && iterations < maxIterations) {
    const mid = Math.round((lo + hi) / 2);
    iterations++;

    const blob = await compressFn(mid);

    onProgress?.({ iteration: iterations, quality: mid, size: blob.size });

    if (blob.size <= targetBytes) {
      // Under target — try higher quality
      bestBlob = blob;
      bestQuality = mid;
      lo = mid + 1;
    } else {
      // Over target — try lower quality
      hi = mid - 1;
    }
  }

  // If we never found a blob under target, use the best (lowest quality) attempt
  if (!bestBlob) {
    bestBlob = await compressFn(minQuality);
    bestQuality = minQuality;
  }

  return { blob: bestBlob, quality: bestQuality, iterations };
}
