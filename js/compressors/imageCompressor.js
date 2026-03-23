/**
 * @module imageCompressor
 * @description Image compression using browser-image-compression + Canvas API.
 * Handles quality adjustment, format conversion, resizing, and EXIF stripping.
 */

let browserImageCompression = null;

/**
 * Lazy-load browser-image-compression.
 */
async function loadLib() {
  if (!browserImageCompression) {
    const mod = await import('https://esm.sh/browser-image-compression@2.0.2');
    browserImageCompression = mod.default || mod;
  }
}

/**
 * Compress an image file.
 * @param {File} file - The original image file.
 * @param {Object} config
 * @param {number} config.quality - 0–100.
 * @param {string} config.format - 'jpeg'|'webp'|'png'|'avif'.
 * @param {number} [config.maxWidth] - Max width in px.
 * @param {number} [config.maxHeight] - Max height in px.
 * @param {boolean} [config.stripExif=true] - Remove EXIF metadata.
 * @param {Function} [config.onProgress] - Progress callback (0–100).
 * @returns {Promise<{blob: Blob, width: number, height: number}>}
 */
export async function compressImage(file, config) {
  await loadLib();

  const {
    quality = 80,
    format = 'jpeg',
    maxWidth,
    maxHeight,
    stripExif = true,
    onProgress,
  } = config;

  // Map format to MIME
  const mimeMap = {
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    png: 'image/png',
    avif: 'image/avif',
  };
  const outputMime = mimeMap[format] || 'image/jpeg';

  // Use browser-image-compression for initial processing
  const options = {
    maxSizeMB: 100, // No size limit, we control quality manually
    maxWidthOrHeight: Math.max(maxWidth || 16384, maxHeight || 16384),
    useWebWorker: true,
    fileType: outputMime,
    quality: quality / 100,
    exifOrientation: stripExif ? -1 : undefined,
    onProgress: (p) => onProgress?.(p),
  };

  if (maxWidth && !maxHeight) {
    options.maxWidthOrHeight = maxWidth;
  } else if (maxHeight && !maxWidth) {
    options.maxWidthOrHeight = maxHeight;
  }

  try {
    // Try browser-image-compression first
    const compressed = await browserImageCompression(file, options);

    // If we need format conversion that the lib didn't handle, use Canvas
    if (format !== 'jpeg' && format !== 'webp' && format !== 'png') {
      const canvasBlob = await convertViaCanvas(compressed, outputMime, quality);
      const dim = await getImageDimensions(canvasBlob);
      return { blob: canvasBlob, ...dim };
    }

    const dim = await getImageDimensions(compressed);
    return { blob: compressed, ...dim };
  } catch (err) {
    // Fallback: use Canvas API directly
    console.warn('browser-image-compression failed, falling back to Canvas:', err);
    const canvasBlob = await compressViaCanvas(file, outputMime, quality, maxWidth, maxHeight);
    const dim = await getImageDimensions(canvasBlob);
    return { blob: canvasBlob, ...dim };
  }
}

/**
 * Compress/convert using Canvas API as fallback.
 * @param {Blob} blob
 * @param {string} mime
 * @param {number} quality
 * @param {number} [maxW]
 * @param {number} [maxH]
 * @returns {Promise<Blob>}
 */
function compressViaCanvas(blob, mime, quality, maxW, maxH) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let w = img.naturalWidth;
      let h = img.naturalHeight;

      // Resize if needed
      if (maxW && w > maxW) {
        h = Math.round(h * (maxW / w));
        w = maxW;
      }
      if (maxH && h > maxH) {
        w = Math.round(w * (maxH / h));
        h = maxH;
      }

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);

      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error('Canvas toBlob returned null'));
        },
        mime,
        quality / 100
      );
    };
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = URL.createObjectURL(blob);
  });
}

/**
 * Convert a Blob to another format via Canvas.
 */
function convertViaCanvas(blob, mime, quality) {
  return compressViaCanvas(blob, mime, quality);
}

/**
 * Get dimensions of an image Blob.
 * @param {Blob} blob
 * @returns {Promise<{width: number, height: number}>}
 */
function getImageDimensions(blob) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => resolve({ width: 0, height: 0 });
    img.src = URL.createObjectURL(blob);
  });
}

/**
 * Create an object URL for previewing an image file.
 * @param {Blob} blob
 * @returns {string}
 */
export function createPreviewURL(blob) {
  return URL.createObjectURL(blob);
}
