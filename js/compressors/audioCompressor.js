/**
 * @module audioCompressor
 * @description Audio compression using ffmpeg.wasm (lazy-loaded).
 * Supports MP3, OGG, AAC output with bitrate control and volume normalization.
 */

let ffmpeg = null;
let ffmpegLoaded = false;

/**
 * Lazy-load and initialize ffmpeg.wasm for audio.
 * @param {Function} [onLog]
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
 * Compress an audio file.
 * @param {File} file - Input audio file.
 * @param {Object} config
 * @param {string} config.format - 'mp3'|'ogg'|'aac'.
 * @param {number} config.bitrate - Target bitrate in kbps (64, 128, 192, 320).
 * @param {boolean} [config.normalize=false] - Normalize volume.
 * @param {Function} [config.onProgress] - Progress callback ({progress, time}).
 * @param {Function} [config.onLog] - Log callback.
 * @returns {Promise<{blob: Blob, duration: number}>}
 */
export async function compressAudio(file, config) {
  const {
    format = 'mp3',
    bitrate = 128,
    normalize = false,
    onProgress,
    onLog,
  } = config;

  const ff = await loadFFmpeg(onLog);

  if (onProgress) {
    ff.on('progress', ({ progress, time }) => {
      onProgress({ progress: Math.round(progress * 100), time });
    });
  }

  // Determine input/output names and codec
  const inputExt = getExtension(file.name);
  const inputName = 'input' + inputExt;

  const codecMap = {
    mp3: { codec: 'libmp3lame', ext: '.mp3', mime: 'audio/mpeg' },
    ogg: { codec: 'libvorbis', ext: '.ogg', mime: 'audio/ogg' },
    aac: { codec: 'aac', ext: '.m4a', mime: 'audio/aac' },
  };
  const out = codecMap[format] || codecMap.mp3;
  const outputName = 'output' + out.ext;

  // Write input
  const inputData = new Uint8Array(await file.arrayBuffer());
  await ff.writeFile(inputName, inputData);

  // Build args
  const args = ['-i', inputName];

  // Audio codec + bitrate
  args.push('-c:a', out.codec);
  args.push('-b:a', `${bitrate}k`);

  // Volume normalization
  if (normalize) {
    args.push('-filter:a', 'loudnorm');
  }

  // No video stream
  args.push('-vn');

  args.push(outputName);

  // Execute
  await ff.exec(args);

  // Read output
  const outputData = await ff.readFile(outputName);
  const blob = new Blob([outputData.buffer], { type: out.mime });

  // Cleanup
  await ff.deleteFile(inputName);
  await ff.deleteFile(outputName);

  const duration = await getAudioDuration(blob);

  return { blob, duration };
}

/**
 * Get file extension.
 * @param {string} name
 * @returns {string}
 */
function getExtension(name) {
  const parts = name.split('.');
  return parts.length > 1 ? '.' + parts.pop().toLowerCase() : '.mp3';
}

/**
 * Get audio duration from a Blob.
 * @param {Blob} blob
 * @returns {Promise<number>}
 */
function getAudioDuration(blob) {
  return new Promise((resolve) => {
    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      resolve(audio.duration || 0);
      URL.revokeObjectURL(audio.src);
    };
    audio.onerror = () => resolve(0);
    audio.src = URL.createObjectURL(blob);
  });
}

/**
 * Check if ffmpeg is loaded.
 * @returns {boolean}
 */
export function isAudioFFmpegLoaded() {
  return ffmpegLoaded;
}
