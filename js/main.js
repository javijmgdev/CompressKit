/**
 * @module main
 * @description CompressKit — Main entry point.
 * Central state management, event bus, theme toggling, tab switching,
 * file handling, and compression coordination.
 */

// ── Imports ──
import { detectMime } from './utils/detectMime.js';
import { formatBytes, formatTime } from './utils/formatBytes.js';
import { addHistoryEntry, getHistory, savePreset, getPresets, deletePreset, exportPresets, importPresets } from './utils/history.js';
import { initShortcuts } from './utils/shortcuts.js';
import { downloadFile, downloadAsZip } from './utils/zipExporter.js';
import { findOptimalQuality } from './utils/targetSizeSolver.js';

import { compressImage, createPreviewURL } from './compressors/imageCompressor.js';
import { compressVideo } from './compressors/videoCompressor.js';
import { compressAudio } from './compressors/audioCompressor.js';
import { compressPDF } from './compressors/pdfCompressor.js';

import { initComparator, setComparatorImages, initFullscreenComparator } from './ui/comparatorSlider.js';
import { initWaveforms, destroyWaveforms } from './ui/waveformPlayer.js';
import { initVideoPlayers, setVideoSources, destroyVideoPlayers } from './ui/videoPlayer.js';
import { initPDFPreview, initPDFNavigation, renderSinglePDF } from './ui/pdfPreview.js';
import { renderFileList, onFileSelect, onFileReorder } from './ui/fileList.js';
import { updateStats, showProcessing, resetStats } from './ui/statsPanel.js';
import { FACTORY_PRESETS, getCurrentConfig, applyPresetConfig, updateVideoMethodUI, renderCustomPresets } from './ui/presets.js';

// ═══════════════════════════════════════════
// STATE
// ═══════════════════════════════════════════

/** @type {Object} Global application state */
const state = {
  /** @type {'image'|'video'|'audio'|'pdf'} Current active tab */
  activeTab: 'image',
  /** @type {Array<Object>} Files in the queue */
  files: [],
  /** @type {string|null} Currently selected file ID */
  selectedFileId: null,
  /** @type {boolean} Is currently processing */
  processing: false,
  /** @type {number} Counter for unique file IDs */
  idCounter: 0,
};

// ═══════════════════════════════════════════
// EVENT BUS (simple pub/sub)
// ═══════════════════════════════════════════

const bus = {
  _listeners: {},
  on(event, fn) {
    (this._listeners[event] ||= []).push(fn);
  },
  emit(event, data) {
    (this._listeners[event] || []).forEach(fn => fn(data));
  },
};

// ═══════════════════════════════════════════
// TOAST NOTIFICATIONS
// ═══════════════════════════════════════════

/**
 * Show a toast notification.
 * @param {string} message
 * @param {'success'|'error'|'info'} [type='info']
 * @param {number} [duration=3000]
 */
function showToast(message, type = 'info', duration = 3000) {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = 'fadeOut 300ms ease-out forwards';
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// ═══════════════════════════════════════════
// THEME
// ═══════════════════════════════════════════

function initTheme() {
  const saved = localStorage.getItem('compresskit-theme') || 'dark';
  document.documentElement.setAttribute('data-theme', saved);
  updateThemeToggle(saved);

  document.getElementById('themeToggle')?.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('compresskit-theme', next);
    updateThemeToggle(next);
  });
}

function updateThemeToggle(theme) {
  const toggle = document.getElementById('themeToggle');
  if (!toggle) return;
  toggle.setAttribute('aria-checked', theme === 'light' ? 'true' : 'false');
  const moon = toggle.querySelector('.icon-moon');
  const sun = toggle.querySelector('.icon-sun');
  if (moon) moon.style.display = theme === 'dark' ? '' : 'none';
  if (sun) sun.style.display = theme === 'light' ? '' : 'none';
}

// ═══════════════════════════════════════════
// TABS
// ═══════════════════════════════════════════

function initTabs() {
  const tabs = document.querySelectorAll('.tab-btn');
  tabs.forEach(btn => {
    btn.addEventListener('click', () => {
      const type = btn.dataset.type;
      if (type) switchTab(type);
    });
  });
}

function switchTab(type) {
  state.activeTab = type;

  // Update tab buttons
  document.querySelectorAll('.tab-btn').forEach(btn => {
    const isActive = btn.dataset.type === type;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
  });

  // Update control panels
  const panels = {
    image: 'imageControls',
    video: 'videoControls',
    audio: 'audioControls',
    pdf: 'pdfControls',
  };
  Object.entries(panels).forEach(([key, id]) => {
    const panel = document.getElementById(id);
    if (panel) {
      panel.classList.toggle('active', key === type);
      panel.style.display = key === type ? '' : 'none';
    }
  });

  // Update dropzone hint text
  const hints = {
    image: 'JPG, PNG, WebP, GIF, AVIF',
    video: 'MP4, MKV, MOV, AVI, WebM',
    audio: 'MP3, WAV, OGG, AAC, FLAC',
    pdf: 'PDF',
  };
  const hintEl = document.getElementById('dropzoneHint');
  if (hintEl) hintEl.textContent = hints[type] || '';

  // Update file input accept attribute
  const acceptMap = {
    image: 'image/*,.avif',
    video: 'video/*,.mkv',
    audio: 'audio/*,.flac,.ogg',
    pdf: '.pdf,application/pdf',
  };
  const fileInput = document.getElementById('fileInput');
  if (fileInput) fileInput.accept = acceptMap[type] || '*/*';

  // Hide all comparators
  hideAllComparators();

  // Show comparator for selected file if applicable
  const selected = state.files.find(f => f.id === state.selectedFileId);
  if (selected && selected.status === 'done' && selected.category === type) {
    showComparator(selected);
  }
}

function hideAllComparators() {
  ['imageComparator', 'videoComparator', 'audioComparator', 'pdfComparator'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });
}

// ═══════════════════════════════════════════
// FILE HANDLING
// ═══════════════════════════════════════════

function initDropzone() {
  const dropzone = document.getElementById('dropzone');
  const fileInput = document.getElementById('fileInput');

  if (!dropzone || !fileInput) return;

  // Click to open
  dropzone.addEventListener('click', (e) => {
    if (e.target !== fileInput) fileInput.click();
  });

  // Keyboard support
  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });

  // File input change
  fileInput.addEventListener('change', (e) => {
    if (e.target.files.length) {
      handleFiles(Array.from(e.target.files));
      fileInput.value = ''; // Reset for re-upload
    }
  });

  // Drag events
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });
  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('dragover');
  });
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    if (e.dataTransfer.files.length) {
      handleFiles(Array.from(e.dataTransfer.files));
    }
  });
}

/**
 * Process newly added files.
 * @param {File[]} files
 */
async function handleFiles(files) {
  for (const file of files) {
    const detection = await detectMime(file);

    if (detection.category === 'unknown') {
      showToast(`Formato no soportado: ${file.name}`, 'error');
      continue;
    }

    const entry = {
      id: `file-${++state.idCounter}`,
      file,
      name: file.name,
      size: file.size,
      category: detection.category,
      mime: detection.mime,
      ext: detection.ext,
      status: 'pending',
      result: null,
      compressedSize: 0,
      stats: null,
      originalURL: null,
      compressedURL: null,
    };

    state.files.push(entry);

    // Auto-switch tab to match file type
    if (state.files.length === 1 || state.activeTab !== detection.category) {
      switchTab(detection.category);
    }
  }

  // Select first file if nothing selected
  if (!state.selectedFileId && state.files.length > 0) {
    state.selectedFileId = state.files[0].id;
  }

  updateUI();
  showToast(`${files.length} archivo(s) añadido(s)`, 'success');

  // Show compress button
  const btnCompress = document.getElementById('btnCompress');
  if (btnCompress) btnCompress.style.display = '';
}

// ═══════════════════════════════════════════
// UI UPDATE
// ═══════════════════════════════════════════

function updateUI() {
  renderFileList(state.files, state.selectedFileId);
  updateZipButton();
}

function updateZipButton() {
  const doneFiles = state.files.filter(f => f.status === 'done');
  const btnZip = document.getElementById('btnDownloadZip');
  if (btnZip) {
    btnZip.style.display = doneFiles.length > 1 ? '' : 'none';
  }
}

// ═══════════════════════════════════════════
// COMPARATOR DISPLAY
// ═══════════════════════════════════════════

function showComparator(entry) {
  hideAllComparators();
  if (!entry.result) return;

  switch (entry.category) {
    case 'image': {
      const panel = document.getElementById('imageComparator');
      if (panel) panel.style.display = '';
      const origURL = entry.originalURL || createPreviewURL(entry.file);
      const compURL = entry.compressedURL || createPreviewURL(entry.result);
      entry.originalURL = origURL;
      entry.compressedURL = compURL;
      setComparatorImages(origURL, compURL);
      break;
    }
    case 'video': {
      const panel = document.getElementById('videoComparator');
      if (panel) panel.style.display = '';
      setVideoSources(entry.file, entry.result);
      break;
    }
    case 'audio': {
      const panel = document.getElementById('audioComparator');
      if (panel) panel.style.display = '';
      initWaveforms(entry.file, entry.result);
      break;
    }
    case 'pdf': {
      const panel = document.getElementById('pdfComparator');
      if (panel) panel.style.display = '';
      initPDFPreview(entry.file, entry.result);
      break;
    }
  }

  // Show stats
  if (entry.stats) {
    updateStats(entry.stats);
  }
}

// ═══════════════════════════════════════════
// COMPRESSION
// ═══════════════════════════════════════════

/**
 * Compress a single file entry.
 * @param {Object} entry - File entry from state.
 * @param {Object} [configOverride] - Optional config override.
 */
async function compressFile(entry, configOverride) {
  const config = configOverride || getCurrentConfig(entry.category);
  entry.status = 'processing';
  updateUI();

  const startTime = performance.now();

  // Show progress modal for video/audio
  const isHeavy = entry.category === 'video' || entry.category === 'audio';
  if (isHeavy) {
    showProgressModal(entry.name);
  }

  try {
    let result;

    switch (entry.category) {
      case 'image': {
        showProcessing();

        // Target size solver
        if (config.targetSize && config.targetSize > 0) {
          const targetBytes = config.targetSize * 1024;
          const solverResult = await findOptimalQuality(
            async (q) => {
              const r = await compressImage(entry.file, { ...config, quality: q });
              return r.blob;
            },
            targetBytes,
            {
              onProgress: ({ iteration, quality, size }) => {
                updateProgressModal(0, `Iteración ${iteration}: calidad ${quality} → ${formatBytes(size)}`);
              },
            }
          );
          const dim = await getImageDims(solverResult.blob);
          result = { blob: solverResult.blob, ...dim };
        } else {
          result = await compressImage(entry.file, {
            ...config,
            onProgress: (p) => updateProgressModal(p),
          });
        }

        entry.stats = {
          originalSize: entry.size,
          compressedSize: result.blob.size,
          timeMs: performance.now() - startTime,
          category: 'image',
          width: result.width,
          height: result.height,
          codec: config.format?.toUpperCase(),
        };
        break;
      }

      case 'video': {
        result = await compressVideo(entry.file, {
          ...config,
          onProgress: ({ progress }) => {
            updateProgressModal(progress);
          },
          onLog: (msg) => console.log('[ffmpeg]', msg),
        });

        entry.stats = {
          originalSize: entry.size,
          compressedSize: result.blob.size,
          timeMs: performance.now() - startTime,
          category: 'video',
          duration: result.duration,
          codec: config.codec,
        };
        break;
      }

      case 'audio': {
        result = await compressAudio(entry.file, {
          ...config,
          onProgress: ({ progress }) => {
            updateProgressModal(progress);
          },
          onLog: (msg) => console.log('[ffmpeg]', msg),
        });

        entry.stats = {
          originalSize: entry.size,
          compressedSize: result.blob.size,
          timeMs: performance.now() - startTime,
          category: 'audio',
          duration: result.duration,
          codec: config.format?.toUpperCase(),
        };
        break;
      }

      case 'pdf': {
        showProcessing();
        result = await compressPDF(entry.file, {
          ...config,
          onProgress: (p) => updateProgressModal(p),
        });

        entry.stats = {
          originalSize: entry.size,
          compressedSize: result.blob.size,
          timeMs: performance.now() - startTime,
          category: 'pdf',
        };
        break;
      }
    }

    entry.status = 'done';
    entry.result = result.blob;
    entry.compressedSize = result.blob.size;

    // Add to history
    addHistoryEntry({
      filename: entry.name,
      category: entry.category,
      originalSize: entry.size,
      compressedSize: result.blob.size,
      ratio: ((1 - result.blob.size / entry.size) * 100).toFixed(1),
      config: config,
    });

    hideProgressModal();
    showToast(`${entry.name} comprimido: ${formatBytes(result.blob.size)}`, 'success');

    // Show comparator
    if (entry.id === state.selectedFileId) {
      showComparator(entry);
      if (entry.stats) updateStats(entry.stats);
    }

  } catch (err) {
    console.error('Compression error:', err);
    entry.status = 'error';
    hideProgressModal();
    showToast(`Error comprimiendo ${entry.name}: ${err.message}`, 'error', 5000);
  }

  updateUI();
}

/**
 * Compress all files in the queue.
 */
async function compressAllFiles() {
  if (state.processing) return;
  state.processing = true;

  const pending = state.files.filter(f => f.status === 'pending' || f.status === 'error');
  for (const entry of pending) {
    await compressFile(entry);
  }

  state.processing = false;

  const doneCount = state.files.filter(f => f.status === 'done').length;
  if (doneCount > 0) {
    showToast(`${doneCount} archivo(s) comprimido(s) correctamente`, 'success');
  }
}

// ═══════════════════════════════════════════
// PROGRESS MODAL
// ═══════════════════════════════════════════

function showProgressModal(filename) {
  const modal = document.getElementById('modalProgress');
  const title = document.getElementById('progressTitle');
  const subtitle = document.getElementById('progressSubtitle');
  if (modal) modal.classList.add('active');
  if (title) title.textContent = 'Procesando...';
  if (subtitle) subtitle.textContent = filename || 'Comprimiendo archivo';
  updateProgressModal(0, 'Iniciando...');
}

function updateProgressModal(percent, eta) {
  const bar = document.getElementById('progressBar');
  const pctEl = document.getElementById('progressPercent');
  const etaEl = document.getElementById('progressEta');

  if (bar) bar.style.width = `${Math.min(100, percent || 0)}%`;
  if (pctEl) pctEl.textContent = `${Math.round(percent || 0)}%`;
  if (etaEl && eta) etaEl.textContent = eta;
}

function hideProgressModal() {
  const modal = document.getElementById('modalProgress');
  if (modal) modal.classList.remove('active');
}

// ═══════════════════════════════════════════
// IMAGE DIMENSIONS HELPER
// ═══════════════════════════════════════════

function getImageDims(blob) {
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

// ═══════════════════════════════════════════
// MODALS
// ═══════════════════════════════════════════

function initModals() {
  // History
  document.getElementById('btnHistory')?.addEventListener('click', async () => {
    await renderHistory();
    document.getElementById('modalHistory')?.classList.add('active');
  });
  document.getElementById('btnCloseHistory')?.addEventListener('click', () => {
    document.getElementById('modalHistory')?.classList.remove('active');
  });

  // Settings
  document.getElementById('btnSettings')?.addEventListener('click', async () => {
    await renderCustomPresets();
    document.getElementById('modalSettings')?.classList.add('active');
  });
  document.getElementById('btnCloseSettings')?.addEventListener('click', () => {
    document.getElementById('modalSettings')?.classList.remove('active');
  });

  // Shortcuts
  document.getElementById('btnShortcuts')?.addEventListener('click', () => {
    document.getElementById('modalShortcuts')?.classList.add('active');
  });
  document.getElementById('btnCloseShortcuts')?.addEventListener('click', () => {
    document.getElementById('modalShortcuts')?.classList.remove('active');
  });

  // Save Preset
  document.getElementById('btnSavePreset')?.addEventListener('click', () => {
    document.getElementById('modalSavePreset')?.classList.add('active');
  });
  document.getElementById('btnCloseSavePreset')?.addEventListener('click', () => {
    document.getElementById('modalSavePreset')?.classList.remove('active');
  });
  document.getElementById('btnConfirmSavePreset')?.addEventListener('click', async () => {
    const name = document.getElementById('presetName')?.value?.trim();
    if (!name) {
      showToast('Introduce un nombre para el preset', 'error');
      return;
    }
    const config = {};
    ['image', 'video', 'audio', 'pdf'].forEach(cat => {
      config[cat] = getCurrentConfig(cat);
    });
    await savePreset(name, config);
    showToast(`Preset "${name}" guardado`, 'success');
    document.getElementById('modalSavePreset')?.classList.remove('active');
    document.getElementById('presetName').value = '';
  });

  // Close modals with click on overlay
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay && overlay.id !== 'modalProgress') {
        overlay.classList.remove('active');
      }
    });
  });
}

function closeAllModals() {
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    if (overlay.id !== 'modalProgress' || !state.processing) {
      overlay.classList.remove('active');
    }
  });
}

// ═══════════════════════════════════════════
// HISTORY
// ═══════════════════════════════════════════

async function renderHistory() {
  const container = document.getElementById('historyList');
  if (!container) return;

  const entries = await getHistory();
  if (entries.length === 0) {
    container.innerHTML = '<p style="color:var(--text-tertiary);font-size:0.85rem;text-align:center;padding:var(--sp-6)">No hay compresiones recientes.</p>';
    return;
  }

  container.innerHTML = '';
  for (const entry of entries) {
    const item = document.createElement('div');
    item.className = 'history-item';
    const date = new Date(entry.timestamp);
    const dateStr = date.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    item.innerHTML = `
      <div style="flex:1;min-width:0">
        <div style="font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${entry.filename}</div>
        <div style="font-size:0.72rem;color:var(--text-tertiary)">${dateStr} · ${entry.category}</div>
      </div>
      <div style="text-align:right">
        <div class="history-item__ratio" style="color:var(--accent-green)">${entry.ratio}%</div>
        <div style="font-size:0.72rem;color:var(--text-tertiary)">${formatBytes(entry.originalSize)} → ${formatBytes(entry.compressedSize)}</div>
      </div>
    `;
    container.appendChild(item);
  }
}

// ═══════════════════════════════════════════
// PRESETS
// ═══════════════════════════════════════════

function initPresets() {
  // Factory presets
  document.querySelectorAll('.preset-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const presetKey = chip.dataset.preset;
      const preset = FACTORY_PRESETS[presetKey];
      if (preset) {
        applyPresetConfig(preset, state.activeTab);
        // Highlight active chip
        document.querySelectorAll('.preset-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        showToast(`Preset "${chip.textContent.trim()}" aplicado`, 'info');
      }
    });
  });

  // Custom preset actions (delegated events)
  document.getElementById('customPresetsList')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const name = btn.dataset.name;

    if (btn.classList.contains('preset-use-btn')) {
      const presets = await getPresets();
      const p = presets.find(pr => pr.name === name);
      if (p?.config) {
        applyPresetConfig(p.config, state.activeTab);
        showToast(`Preset "${name}" aplicado`, 'success');
      }
    } else if (btn.classList.contains('preset-export-btn')) {
      const presets = await getPresets();
      const p = presets.find(pr => pr.name === name);
      if (p) {
        const blob = new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' });
        downloadFile(blob, `preset-${name}.json`);
      }
    } else if (btn.classList.contains('preset-delete-btn')) {
      await deletePreset(name);
      showToast(`Preset "${name}" eliminado`, 'info');
      await renderCustomPresets();
    }
  });

  // Export/Import config
  document.getElementById('btnExportConfig')?.addEventListener('click', async () => {
    const config = {};
    ['image', 'video', 'audio', 'pdf'].forEach(cat => {
      config[cat] = getCurrentConfig(cat);
    });
    const presets = await exportPresets();
    const data = { config, presets, version: 1 };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    downloadFile(blob, 'compresskit-config.json');
    showToast('Configuración exportada', 'success');
  });

  document.getElementById('importConfigInput')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (data.config) {
        Object.keys(data.config).forEach(cat => {
          const preset = { [cat]: data.config[cat] };
          applyPresetConfig({ [cat]: data.config[cat] }, cat);
        });
      }
      if (data.presets) {
        await importPresets(data.presets);
      }
      showToast('Configuración importada correctamente', 'success');
    } catch (err) {
      showToast('Error importando configuración: ' + err.message, 'error');
    }
    e.target.value = '';
  });
}

// ═══════════════════════════════════════════
// CONTROLS EVENTS
// ═══════════════════════════════════════════

function initControls() {
  // Image quality slider display update
  const imgQuality = document.getElementById('imgQuality');
  const imgQualityValue = document.getElementById('imgQualityValue');
  imgQuality?.addEventListener('input', () => {
    if (imgQualityValue) imgQualityValue.textContent = imgQuality.value;
  });

  // Video CRF slider display update
  const vidCrf = document.getElementById('vidCrf');
  const vidCrfValue = document.getElementById('vidCrfValue');
  vidCrf?.addEventListener('input', () => {
    if (vidCrfValue) vidCrfValue.textContent = vidCrf.value;
  });

  // Video method toggle
  document.getElementById('vidMethod')?.addEventListener('change', (e) => {
    updateVideoMethodUI(e.target.value);
  });

  // Compress button (single selected or all)
  document.getElementById('btnCompress')?.addEventListener('click', () => {
    const selected = state.files.find(f => f.id === state.selectedFileId);
    if (selected && (selected.status === 'pending' || selected.status === 'error')) {
      compressFile(selected);
    } else {
      compressAllFiles();
    }
  });

  // Compress all button
  document.getElementById('btnCompressAll')?.addEventListener('click', () => {
    compressAllFiles();
  });

  // Apply config to all files of same type
  document.getElementById('btnApplyAll')?.addEventListener('click', () => {
    showToast('Configuración actual se aplicará a todos los archivos del mismo tipo al comprimir', 'info');
  });

  // Download single
  document.getElementById('btnDownloadSingle')?.addEventListener('click', () => {
    downloadCurrentFile();
  });

  // Download ZIP
  document.getElementById('btnDownloadZip')?.addEventListener('click', () => {
    const doneFiles = state.files
      .filter(f => f.status === 'done' && f.result)
      .map(f => ({
        name: getOutputFilename(f),
        blob: f.result,
      }));
    if (doneFiles.length > 0) {
      downloadAsZip(doneFiles);
      showToast('Preparando ZIP...', 'info');
    }
  });

  // Copy to clipboard (images only)
  document.getElementById('btnCopyClipboard')?.addEventListener('click', async () => {
    const selected = state.files.find(f => f.id === state.selectedFileId);
    if (selected?.result && selected.category === 'image') {
      try {
        // Convert to PNG for clipboard compatibility
        const pngBlob = await convertToPNG(selected.result);
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': pngBlob })
        ]);
        showToast('Imagen copiada al portapapeles', 'success');
      } catch (err) {
        showToast('No se pudo copiar: ' + err.message, 'error');
      }
    }
  });

  // File list callbacks
  onFileSelect((id) => {
    state.selectedFileId = id;
    updateUI();
    const entry = state.files.find(f => f.id === id);
    if (entry) {
      switchTab(entry.category);
      if (entry.status === 'done') {
        showComparator(entry);
      } else {
        hideAllComparators();
        resetStats();
      }
    }
  });

  onFileReorder((orderedIds) => {
    const ordered = orderedIds.map(id => state.files.find(f => f.id === id)).filter(Boolean);
    state.files = ordered;
    updateUI();
  });

  // Remove file buttons (delegated)
  document.getElementById('fileList')?.addEventListener('click', (e) => {
    const removeBtn = e.target.closest('.file-remove-btn');
    if (removeBtn) {
      const id = removeBtn.dataset.id;
      state.files = state.files.filter(f => f.id !== id);
      if (state.selectedFileId === id) {
        state.selectedFileId = state.files[0]?.id || null;
      }
      updateUI();
      hideAllComparators();
      resetStats();

      if (state.files.length === 0) {
        document.getElementById('btnCompress').style.display = 'none';
      }
    }

    const dlBtn = e.target.closest('.file-download-btn');
    if (dlBtn) {
      const id = dlBtn.dataset.id;
      const entry = state.files.find(f => f.id === id);
      if (entry?.result) {
        downloadFile(entry.result, getOutputFilename(entry));
      }
    }
  });
}

// ═══════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════

/**
 * Get output filename with appropriate extension.
 */
function getOutputFilename(entry) {
  const config = getCurrentConfig(entry.category);
  const baseName = entry.name.replace(/\.[^.]+$/, '');

  const extMap = {
    image: { jpeg: '.jpg', webp: '.webp', png: '.png', avif: '.avif' },
    audio: { mp3: '.mp3', ogg: '.ogg', aac: '.m4a' },
  };

  if (entry.category === 'image') {
    const ext = extMap.image[config.format] || '.jpg';
    return `${baseName}-compressed${ext}`;
  } else if (entry.category === 'audio') {
    const ext = extMap.audio[config.format] || '.mp3';
    return `${baseName}-compressed${ext}`;
  } else if (entry.category === 'video') {
    const ext = config.codec === 'libvpx-vp9' ? '.webm' : '.mp4';
    return `${baseName}-compressed${ext}`;
  } else if (entry.category === 'pdf') {
    return `${baseName}-compressed.pdf`;
  }

  return `${baseName}-compressed`;
}

function downloadCurrentFile() {
  const entry = state.files.find(f => f.id === state.selectedFileId);
  if (entry?.result) {
    downloadFile(entry.result, getOutputFilename(entry));
  }
}

/**
 * Convert a blob to PNG for clipboard.
 */
function convertToPNG(blob) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      canvas.toBlob((result) => {
        if (result) resolve(result);
        else reject(new Error('Canvas toBlob failed'));
      }, 'image/png');
    };
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = URL.createObjectURL(blob);
  });
}

// ═══════════════════════════════════════════
// INITIALIZATION
// ═══════════════════════════════════════════

function init() {
  // Theme
  initTheme();

  // Tabs
  initTabs();

  // Dropzone
  initDropzone();

  // Modals
  initModals();

  // Controls
  initControls();

  // Presets
  initPresets();

  // Image comparator
  const comparator = document.getElementById('comparator');
  const divider = document.getElementById('comparatorDivider');
  if (comparator && divider) {
    initComparator(comparator, divider);
  }
  initFullscreenComparator();

  // Video players
  initVideoPlayers();

  // PDF navigation
  initPDFNavigation();

  // Keyboard shortcuts
  initShortcuts({
    openFile: () => document.getElementById('fileInput')?.click(),
    compressAll: () => compressAllFiles(),
    downloadCurrent: () => downloadCurrentFile(),
    closeModal: () => closeAllModals(),
  });

  // Hide progress modal initially
  hideProgressModal();

  // Ensure initial tab panel visibility
  switchTab('image');

  console.log('✅ CompressKit initialized');
}

// Start
document.addEventListener('DOMContentLoaded', init);
