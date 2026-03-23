/**
 * @module presets
 * @description Preset management: factory presets + custom user presets via IndexedDB.
 */

import { savePreset, getPresets, deletePreset } from '../utils/history.js';

/**
 * Factory preset definitions.
 */
export const FACTORY_PRESETS = {
  whatsapp: {
    label: '📱 WhatsApp (<1 MB)',
    image: { quality: 60, format: 'jpeg', maxWidth: 1600, maxHeight: 1200, stripExif: true, targetSize: 1000 },
    video: { codec: 'libx264', method: 'size', targetSizeMB: 16, resolution: '720', fps: '30', audioBitrate: 64 },
    audio: { format: 'mp3', bitrate: 64, normalize: false },
    pdf: { imageQuality: 'high', stripMeta: true, stripFonts: true, convertWebp: false },
  },
  email: {
    label: '✉️ Email (<5 MB)',
    image: { quality: 70, format: 'jpeg', maxWidth: 2048, maxHeight: 1536, stripExif: true, targetSize: 2000 },
    video: { codec: 'libx264', method: 'size', targetSizeMB: 5, resolution: '480', fps: '24', audioBitrate: 64 },
    audio: { format: 'mp3', bitrate: 128, normalize: false },
    pdf: { imageQuality: 'medium', stripMeta: true, stripFonts: false, convertWebp: false },
  },
  web: {
    label: '🌐 Formulario (<500 KB)',
    image: { quality: 55, format: 'webp', maxWidth: 1200, maxHeight: 900, stripExif: true, targetSize: 500 },
    video: { codec: 'libx264', method: 'size', targetSizeMB: 2, resolution: '480', fps: '24', audioBitrate: 64 },
    audio: { format: 'mp3', bitrate: 64, normalize: false },
    pdf: { imageQuality: 'max', stripMeta: true, stripFonts: true, convertWebp: true },
  },
  maxquality: {
    label: '✨ Máxima calidad',
    image: { quality: 95, format: 'webp', maxWidth: null, maxHeight: null, stripExif: false },
    video: { codec: 'libx264', method: 'crf', crf: 18, resolution: 'original', fps: 'original', audioBitrate: 192 },
    audio: { format: 'mp3', bitrate: 320, normalize: false },
    pdf: { imageQuality: 'low', stripMeta: false, stripFonts: false, convertWebp: false },
  },
};

/**
 * Get the current configuration from the UI controls.
 * @param {string} category - 'image'|'video'|'audio'|'pdf'.
 * @returns {Object} Configuration object.
 */
export function getCurrentConfig(category) {
  switch (category) {
    case 'image':
      return {
        quality: parseInt(document.getElementById('imgQuality')?.value || '80'),
        format: document.getElementById('imgFormat')?.value || 'jpeg',
        maxWidth: parseInt(document.getElementById('imgMaxWidth')?.value) || null,
        maxHeight: parseInt(document.getElementById('imgMaxHeight')?.value) || null,
        stripExif: document.getElementById('imgStripExif')?.checked ?? true,
        targetSize: parseInt(document.getElementById('imgTargetSize')?.value) || null,
      };
    case 'video':
      return {
        codec: document.getElementById('vidCodec')?.value || 'libx264',
        method: document.getElementById('vidMethod')?.value || 'crf',
        crf: parseInt(document.getElementById('vidCrf')?.value || '23'),
        bitrate: parseInt(document.getElementById('vidBitrate')?.value || '2000'),
        targetSizeMB: parseInt(document.getElementById('vidTargetSize')?.value) || null,
        resolution: document.getElementById('vidResolution')?.value || 'original',
        fps: document.getElementById('vidFps')?.value || 'original',
        audioBitrate: parseInt(document.getElementById('vidAudioBitrate')?.value || '128'),
      };
    case 'audio':
      return {
        format: document.getElementById('audFormat')?.value || 'mp3',
        bitrate: parseInt(document.getElementById('audBitrate')?.value || '128'),
        normalize: document.getElementById('audNormalize')?.checked ?? false,
        targetSize: parseInt(document.getElementById('audTargetSize')?.value) || null,
      };
    case 'pdf':
      return {
        imageQuality: document.getElementById('pdfImageQuality')?.value || 'medium',
        stripMeta: document.getElementById('pdfStripMeta')?.checked ?? true,
        stripFonts: document.getElementById('pdfStripFonts')?.checked ?? false,
        convertWebp: document.getElementById('pdfConvertWebp')?.checked ?? false,
      };
    default:
      return {};
  }
}

/**
 * Apply a preset configuration to the UI controls.
 * @param {Object} preset - The preset config for the current category.
 * @param {string} category
 */
export function applyPresetConfig(preset, category) {
  const cfg = preset[category];
  if (!cfg) return;

  switch (category) {
    case 'image':
      setVal('imgQuality', cfg.quality);
      setVal('imgFormat', cfg.format);
      setVal('imgMaxWidth', cfg.maxWidth || '');
      setVal('imgMaxHeight', cfg.maxHeight || '');
      setChecked('imgStripExif', cfg.stripExif);
      setVal('imgTargetSize', cfg.targetSize || '');
      // Update displayed value
      const qv = document.getElementById('imgQualityValue');
      if (qv) qv.textContent = cfg.quality;
      break;
    case 'video':
      setVal('vidCodec', cfg.codec);
      setVal('vidMethod', cfg.method);
      setVal('vidCrf', cfg.crf);
      setVal('vidBitrate', cfg.bitrate || 2000);
      setVal('vidTargetSize', cfg.targetSizeMB || '');
      setVal('vidResolution', cfg.resolution);
      setVal('vidFps', cfg.fps);
      setVal('vidAudioBitrate', cfg.audioBitrate);
      const cv = document.getElementById('vidCrfValue');
      if (cv) cv.textContent = cfg.crf || 23;
      // Toggle method UI
      updateVideoMethodUI(cfg.method);
      break;
    case 'audio':
      setVal('audFormat', cfg.format);
      setVal('audBitrate', cfg.bitrate);
      setChecked('audNormalize', cfg.normalize);
      setVal('audTargetSize', cfg.targetSize || '');
      break;
    case 'pdf':
      setVal('pdfImageQuality', cfg.imageQuality);
      setChecked('pdfStripMeta', cfg.stripMeta);
      setChecked('pdfStripFonts', cfg.stripFonts);
      setChecked('pdfConvertWebp', cfg.convertWebp);
      break;
  }
}

/**
 * Update video method UI visibility.
 * @param {string} method
 */
export function updateVideoMethodUI(method) {
  const crfGroup = document.getElementById('vidCrfGroup');
  const bitrateGroup = document.getElementById('vidBitrateGroup');
  const sizeGroup = document.getElementById('vidTargetSizeGroup');

  if (crfGroup) crfGroup.style.display = method === 'crf' ? '' : 'none';
  if (bitrateGroup) bitrateGroup.style.display = method === 'bitrate' ? '' : 'none';
  if (sizeGroup) sizeGroup.style.display = method === 'size' ? '' : 'none';
}

/**
 * Load and render custom presets in the settings modal.
 */
export async function renderCustomPresets() {
  const container = document.getElementById('customPresetsList');
  if (!container) return;

  const presets = await getPresets();

  if (presets.length === 0) {
    container.innerHTML = '<p style="color:var(--text-tertiary);font-size:0.82rem">No hay presets personalizados.</p>';
    return;
  }

  container.innerHTML = '';
  for (const p of presets) {
    const div = document.createElement('div');
    div.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:8px;background:var(--bg-input);border-radius:8px;';
    div.innerHTML = `
      <span style="font-size:0.85rem">${p.name}</span>
      <div style="display:flex;gap:4px">
        <button class="btn btn--sm btn--ghost preset-use-btn" data-name="${p.name}">Usar</button>
        <button class="btn btn--sm btn--ghost preset-export-btn" data-name="${p.name}">Exportar</button>
        <button class="btn btn--sm btn--danger preset-delete-btn" data-name="${p.name}">✕</button>
      </div>
    `;
    container.appendChild(div);
  }
}

/** Helpers */
function setVal(id, value) {
  const el = document.getElementById(id);
  if (el) el.value = value;
}

function setChecked(id, checked) {
  const el = document.getElementById(id);
  if (el) el.checked = checked;
}
