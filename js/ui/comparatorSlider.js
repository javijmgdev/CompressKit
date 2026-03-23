/**
 * @module comparatorSlider
 * @description Before/after image comparison slider with draggable divider
 * and fullscreen modal support.
 */

/**
 * Initialize the image comparator slider.
 * @param {HTMLElement} container - The .comparator element.
 * @param {HTMLElement} divider - The .comparator__divider element.
 */
export function initComparator(container, divider) {
  let isDragging = false;

  const updatePosition = (clientX) => {
    const rect = container.getBoundingClientRect();
    let x = clientX - rect.left;
    x = Math.max(0, Math.min(x, rect.width));
    const pct = (x / rect.width) * 100;

    divider.style.left = `${pct}%`;
    const afterImg = container.querySelector('.comparator__img--after');
    if (afterImg) {
      afterImg.style.clipPath = `inset(0 0 0 ${pct}%)`;
    }
  };

  // Mouse events
  container.addEventListener('mousedown', (e) => {
    isDragging = true;
    updatePosition(e.clientX);
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (isDragging) {
      updatePosition(e.clientX);
    }
  });

  document.addEventListener('mouseup', () => {
    isDragging = false;
  });

  // Touch events
  container.addEventListener('touchstart', (e) => {
    isDragging = true;
    updatePosition(e.touches[0].clientX);
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (isDragging) {
      updatePosition(e.touches[0].clientX);
    }
  }, { passive: true });

  document.addEventListener('touchend', () => {
    isDragging = false;
  });
}

/**
 * Set images in the comparator.
 * @param {string} beforeURL - URL for original image.
 * @param {string} afterURL - URL for compressed image.
 * @param {string} [containerId='comparator'] - Container element ID.
 */
export function setComparatorImages(beforeURL, afterURL, containerId = 'comparator') {
  const prefix = containerId === 'comparatorFullscreen' ? 'FS' : '';
  const imgBefore = document.getElementById(`imgBefore${prefix}`);
  const imgAfter = document.getElementById(`imgAfter${prefix}`);

  if (imgBefore) imgBefore.src = beforeURL;
  if (imgAfter) imgAfter.src = afterURL;

  // Reset divider to center
  const container = document.getElementById(containerId);
  const divider = container?.querySelector('.comparator__divider');
  if (divider) {
    divider.style.left = '50%';
  }
  if (imgAfter) {
    imgAfter.style.clipPath = 'inset(0 0 0 50%)';
  }
}

/**
 * Initialize fullscreen comparator modal.
 */
export function initFullscreenComparator() {
  const comparator = document.getElementById('comparator');
  const modal = document.getElementById('modalFullscreen');
  const btnClose = document.getElementById('btnCloseFullscreen');
  const fsComparator = document.getElementById('comparatorFullscreen');
  const fsDivider = document.getElementById('comparatorDividerFS');

  if (!comparator || !modal || !fsComparator || !fsDivider) return;

  // Double-click to open fullscreen
  comparator.addEventListener('dblclick', () => {
    // Copy images to fullscreen comparator
    const imgBefore = document.getElementById('imgBefore');
    const imgAfter = document.getElementById('imgAfter');
    if (imgBefore?.src) {
      setComparatorImages(imgBefore.src, imgAfter?.src || '', 'comparatorFullscreen');
    }
    modal.classList.add('active');
  });

  // Close fullscreen
  btnClose?.addEventListener('click', () => {
    modal.classList.remove('active');
  });

  // Init slider for fullscreen comparator
  initComparator(fsComparator, fsDivider);
}
