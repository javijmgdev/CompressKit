/**
 * @module waveformPlayer
 * @description Dual WaveSurfer.js waveform visualization for audio comparison.
 * Lazy-loads WaveSurfer from CDN on first use.
 */

let WaveSurfer = null;

/**
 * Lazy-load WaveSurfer.js.
 */
async function loadWaveSurfer() {
  if (!WaveSurfer) {
    const mod = await import('https://esm.sh/wavesurfer.js@7.8.6');
    WaveSurfer = mod.default || mod;
  }
}

/** @type {Object|null} Original waveform instance */
let wsOriginal = null;
/** @type {Object|null} Compressed waveform instance */
let wsCompressed = null;

/**
 * Initialize or update the dual waveform players.
 * @param {Blob} originalBlob - Original audio Blob.
 * @param {Blob} compressedBlob - Compressed audio Blob.
 */
export async function initWaveforms(originalBlob, compressedBlob) {
  await loadWaveSurfer();

  // Destroy previous instances
  destroyWaveforms();

  const theme = document.documentElement.getAttribute('data-theme');
  const waveColor = theme === 'dark' ? '#3b82f6' : '#2563eb';
  const progressColor = theme === 'dark' ? '#1d4ed8' : '#1e40af';
  const cursorColor = theme === 'dark' ? '#f0f0f3' : '#1a1a2e';

  const commonOpts = {
    height: 72,
    waveColor,
    progressColor,
    cursorColor,
    cursorWidth: 1,
    barWidth: 2,
    barGap: 1,
    barRadius: 2,
    responsive: true,
    normalize: true,
  };

  // Original
  wsOriginal = WaveSurfer.create({
    container: '#waveOriginal',
    ...commonOpts,
  });

  // Compressed
  wsCompressed = WaveSurfer.create({
    container: '#waveCompressed',
    ...commonOpts,
    waveColor: '#10b981',
    progressColor: '#059669',
  });

  // Load audio
  const origURL = URL.createObjectURL(originalBlob);
  const compURL = URL.createObjectURL(compressedBlob);

  wsOriginal.load(origURL);
  wsCompressed.load(compURL);

  // Synchronize playback
  wsOriginal.on('play', () => wsCompressed?.play());
  wsOriginal.on('pause', () => wsCompressed?.pause());
  wsOriginal.on('seek', (progress) => wsCompressed?.seekTo(progress));

  wsCompressed.on('play', () => wsOriginal?.play());
  wsCompressed.on('pause', () => wsOriginal?.pause());
  wsCompressed.on('seek', (progress) => wsOriginal?.seekTo(progress));
}

/**
 * Destroy existing waveform instances.
 */
export function destroyWaveforms() {
  if (wsOriginal) {
    wsOriginal.destroy();
    wsOriginal = null;
  }
  if (wsCompressed) {
    wsCompressed.destroy();
    wsCompressed = null;
  }
}
