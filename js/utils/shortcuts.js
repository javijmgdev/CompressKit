/**
 * @module shortcuts
 * @description Register global keyboard shortcuts for CompressKit.
 */

/**
 * Initialize keyboard shortcuts.
 * @param {Object} handlers - Map of action names to handler functions.
 * @param {Function} handlers.openFile - Ctrl+O
 * @param {Function} handlers.compressAll - Ctrl+Enter
 * @param {Function} handlers.downloadCurrent - Ctrl+S
 * @param {Function} handlers.closeModal - Escape
 */
export function initShortcuts(handlers) {
  document.addEventListener('keydown', (e) => {
    // Don't trigger in inputs/textareas
    const tag = e.target.tagName;
    const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    if (e.key === 'Escape') {
      e.preventDefault();
      handlers.closeModal?.();
      return;
    }

    if (isInput) return;

    if (e.ctrlKey || e.metaKey) {
      switch (e.key.toLowerCase()) {
        case 'o':
          e.preventDefault();
          handlers.openFile?.();
          break;
        case 'enter':
          e.preventDefault();
          handlers.compressAll?.();
          break;
        case 's':
          e.preventDefault();
          handlers.downloadCurrent?.();
          break;
      }
    }
  });
}
