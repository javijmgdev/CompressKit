/**
 * @module fileList
 * @description Batch file list UI with drag-and-drop reorder and status badges.
 */

import { formatBytes } from '../utils/formatBytes.js';

/**
 * @typedef {Object} FileEntry
 * @property {string} id - Unique ID.
 * @property {File} file - Original file.
 * @property {string} name - Display name.
 * @property {number} size - Original size in bytes.
 * @property {string} category - 'image'|'video'|'audio'|'pdf'.
 * @property {'pending'|'processing'|'done'|'error'} status
 * @property {Blob|null} result - Compressed blob.
 * @property {number} compressedSize - Compressed size.
 * @property {Object|null} stats - Extra stats (dimensions, duration, etc.).
 */

/** @type {Function|null} Callback when item is selected */
let onSelectCallback = null;
/** @type {Function|null} Callback when list order changes */
let onReorderCallback = null;

/** Currently dragged item ID */
let draggedId = null;

/**
 * Set callback for when a file item is selected.
 * @param {Function} fn - (id: string) => void
 */
export function onFileSelect(fn) {
  onSelectCallback = fn;
}

/**
 * Set callback for when list is reordered.
 * @param {Function} fn - (orderedIds: string[]) => void
 */
export function onFileReorder(fn) {
  onReorderCallback = fn;
}

/**
 * Render the file list from the given entries.
 * @param {FileEntry[]} entries
 * @param {string|null} activeId - Currently selected file ID.
 */
export function renderFileList(entries, activeId = null) {
  const container = document.getElementById('fileList');
  const wrapper = document.getElementById('fileListContainer');
  if (!container || !wrapper) return;

  if (entries.length === 0) {
    wrapper.style.display = 'none';
    return;
  }

  wrapper.style.display = '';
  container.innerHTML = '';

  for (const entry of entries) {
    const item = document.createElement('div');
    item.className = `file-item${entry.id === activeId ? ' active' : ''}`;
    item.setAttribute('role', 'listitem');
    item.setAttribute('draggable', 'true');
    item.dataset.id = entry.id;

    const iconSVG = getCategoryIcon(entry.category);
    const statusBadge = getStatusBadge(entry.status);
    const sizeInfo = entry.status === 'done' && entry.compressedSize
      ? `${formatBytes(entry.size)} → ${formatBytes(entry.compressedSize)}`
      : formatBytes(entry.size);

    item.innerHTML = `
      <div class="file-item__icon">${iconSVG}</div>
      <div class="file-item__info">
        <div class="file-item__name" title="${entry.name}">${entry.name}</div>
        <div class="file-item__meta">${sizeInfo} ${statusBadge}</div>
      </div>
      <div class="file-item__actions">
        ${entry.status === 'done' ? `
          <button class="btn btn--sm btn--ghost file-download-btn" data-id="${entry.id}" title="Descargar" aria-label="Descargar ${entry.name}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          </button>
        ` : ''}
        <button class="btn btn--sm btn--ghost file-remove-btn" data-id="${entry.id}" title="Eliminar" aria-label="Eliminar ${entry.name}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
    `;

    // Click to select
    item.addEventListener('click', (e) => {
      if (e.target.closest('.file-download-btn') || e.target.closest('.file-remove-btn')) return;
      onSelectCallback?.(entry.id);
    });

    // Drag and drop for reorder
    item.addEventListener('dragstart', (e) => {
      draggedId = entry.id;
      item.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });
    item.addEventListener('dragend', () => {
      item.classList.remove('dragging');
      draggedId = null;
    });
    item.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
    });
    item.addEventListener('drop', (e) => {
      e.preventDefault();
      if (draggedId && draggedId !== entry.id) {
        // Notify parent of reorder
        const items = container.querySelectorAll('.file-item');
        const ids = Array.from(items).map(el => el.dataset.id);
        const fromIdx = ids.indexOf(draggedId);
        const toIdx = ids.indexOf(entry.id);
        if (fromIdx !== -1 && toIdx !== -1) {
          ids.splice(fromIdx, 1);
          ids.splice(toIdx, 0, draggedId);
          onReorderCallback?.(ids);
        }
      }
    });

    container.appendChild(item);
  }
}

/**
 * Get SVG icon for a file category.
 */
function getCategoryIcon(category) {
  const icons = {
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
    video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>',
    audio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
    pdf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
  };
  return icons[category] || icons.image;
}

/**
 * Get status badge HTML.
 */
function getStatusBadge(status) {
  const map = {
    pending: '<span class="badge badge--pending">Pendiente</span>',
    processing: '<span class="badge badge--processing animate-pulse">Procesando</span>',
    done: '<span class="badge badge--done">Listo</span>',
    error: '<span class="badge badge--error">Error</span>',
  };
  return map[status] || '';
}
