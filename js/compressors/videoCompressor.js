/**
 * @module videoCompressor
 * @description Video compression using ffmpeg.wasm (lazy-loaded).
 * Supports H.264, H.265, VP9 codecs with CRF/bitrate/target-size control.
 */

let ffmpeg = null;
let ffmpegLoaded = false;

/**
 * Lazy-load and initialize ffmpeg.wasm.
 * @param {Function} [onLog] - Optional log callback.
 * @returns {Promise<Object>} ffmpeg instance.
 */
async function loadFFmpeg(onLog) {
  if (ffmpegLoaded && ffmpeg) return ffmpeg;

  const { FFmpeg } = await import('https://esm.sh/@ffmpeg/ffmpeg@0.12.10');
  const { toBlobURL } = await import('https://esm.sh/@ffmpeg/util@0.12.1');

  ffmpeg = new FFmpeg();

  if (onLog) {
    ffmpeg.on('log', ({ message }) => onLog(message));
  }

  const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';
  await ffmpeg.load({
    coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
    wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
  });

  ffmpegLoaded = true;
  return ffmpeg;
}

/**
 * Compress a video file.
 * @param {File} file - Input video file.
 * @param {Object} config
 * @param {string} config.codec - 'libx264'|'libx265'|'libvpx-vp9'.
 * @param {string} config.method - 'crf'|'bitrate'|'size'.
 * @param {number} [config.crf=23] - CRF value (for crf method).
 * @param {number} [config.bitrate=2000] - Target bitrate kbps (for bitrate method).
 * @param {number} [config.targetSizeMB] - Target size in MB (for size method).
 * @param {string} [config.resolution='original'] - '480'|'720'|'1080'|'original'.
 * @param {string} [config.fps='original'] - '24'|'30'|'60'|'original'.
 * @param {number} [config.audioBitrate=128] - Audio bitrate kbps.
 * @param {Function} [config.onProgress] - Progress callback ({progress, time}).
 * @param {Function} [config.onLog] - Log callback.
 * @returns {Promise<{blob: Blob, duration: number}>}
 */
export async function compressVideo(file, config) {
  const {
    codec = 'libx264',
    method = 'crf',
    crf = 23,
    bitrate = 2000,
    targetSizeMB,
    resolution = 'original',
    fps = 'original',
    audioBitrate = 128,
    onProgress,
    onLog,
  } = config;

  const ff = await loadFFmpeg(onLog);

  // Progress handler
  if (onProgress) {
    ff.on('progress', ({ progress, time }) => {
      onProgress({ progress: Math.round(progress * 100), time });
    });
  }

  // Write input file
  const inputName = 'input' + getExtension(file.name);
  const isVP9 = codec === 'libvpx-vp9';
  const outputName = isVP9 ? 'output.webm' : 'output.mp4';

  const inputData = new Uint8Array(await file.arrayBuffer());
  await ff.writeFile(inputName, inputData);

  // Build ffmpeg arguments
  const args = ['-i', inputName];

  // Video codec
  args.push('-c:v', codec);

  // Compression method
  if (method === 'crf') {
    if (isVP9) {
      args.push('-crf', String(crf), '-b:v', '0');
    } else {
      args.push('-crf', String(crf));
    }
  } else if (method === 'bitrate') {
    args.push('-b:v', `${bitrate}k`);
  } else if (method === 'size' && targetSizeMB) {
    // Calculate bitrate from target size and approximate duration
    // We'll use a rough estimate; for precision, one would need 2-pass
    const durationSec = await getVideoDuration(file);
    const targetBits = targetSizeMB * 8 * 1024 * 1024;
    const audioBits = audioBitrate * 1000 * durationSec;
    const videoBitrateCalc = Math.max(100, Math.floor((targetBits - audioBits) / durationSec / 1000));
    args.push('-b:v', `${videoBitrateCalc}k`);
  }

  // Resolution scaling
  if (resolution !== 'original') {
    args.push('-vf', `scale=-2:${resolution}`);
  }

  // FPS
  if (fps !== 'original') {
    args.push('-r', fps);
  }

  // Audio
  args.push('-c:a', isVP9 ? 'libopus' : 'aac');
  args.push('-b:a', `${audioBitrate}k`);

  // Faststart for MP4
  if (!isVP9) {
    args.push('-movflags', '+faststart');
  }

  // Preset for speed
  if (codec === 'libx264' || codec === 'libx265') {
    args.push('-preset', 'fast');
  }

  args.push(outputName);

  // Execute
  await ff.exec(args);

  // Read output
  const outputData = await ff.readFile(outputName);
  const mime = isVP9 ? 'video/webm' : 'video/mp4';
  const blob = new Blob([outputData.buffer], { type: mime });

  // Cleanup
  await ff.deleteFile(inputName);
  await ff.deleteFile(outputName);

  const duration = await getVideoDuration(blob);

  return { blob, duration };
}

/**
 * Get extension from filename.
 * @param {string} name
 * @returns {string}
 */
function getExtension(name) {
  const parts = name.split('.');
  return parts.length > 1 ? '.' + parts.pop().toLowerCase() : '.mp4';
}

/**
 * Get video duration from a File or Blob.
 * @param {Blob} blob
 * @returns {Promise<number>} Duration in seconds.
 */
function getVideoDuration(blob) {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      resolve(video.duration || 0);
      URL.revokeObjectURL(video.src);
    };
    video.onerror = () => resolve(0);
    video.src = URL.createObjectURL(blob instanceof File ? blob : blob);
  });
}

/**
 * Check if ffmpeg is already loaded.
 * @returns {boolean}
 */
export function isFFmpegLoaded() {
  return ffmpegLoaded;
}
