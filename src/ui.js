function renderParagraphs(container, text) {
  if (!container) return;
  container.textContent = '';
  if (typeof text !== 'string') return;

  const blocks = text
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  for (const block of blocks) {
    const p = document.createElement('p');
    const lines = block.split('\n');
    lines.forEach((line, idx) => {
      if (idx > 0) p.appendChild(document.createElement('br'));
      p.appendChild(document.createTextNode(line));
    });
    container.appendChild(p);
  }
}

export function initUI(gifts = [], callbacks = {}) {
  const totalGifts = Array.isArray(gifts) ? gifts.length : 0;

  const el = {
    loader: document.getElementById('loader'),
    cornerBadge: document.getElementById('corner-badge'),
    badgeLabel: document.getElementById('badge-label'),
    giftHint: document.getElementById('gift-hint'),
    webglError: document.getElementById('webgl-error'),
    giftModal: document.getElementById('gift-modal'),
    giftBackdrop: document.getElementById('gift-backdrop'),
    btnGiftClose: document.getElementById('btn-gift-close'),
    giftBadge: document.getElementById('gift-badge'),
    giftImage: document.getElementById('gift-image'),
    giftImagePlaceholder: document.getElementById('gift-image-placeholder'),
    giftCaption: document.getElementById('gift-caption'),
    giftTitle: document.getElementById('gift-title'),
    giftText: document.getElementById('gift-text'),
    giftProgress: document.getElementById('gift-progress'),
    btnGiftPrev: document.getElementById('btn-gift-prev'),
    btnGiftNext: document.getElementById('btn-gift-next')
  };

  const openedSet = new Set();
  let currentIndex = -1;
  let modalOpen = false;
  let hintHidden = false;

  function showPlaceholder(show) {
    if (el.giftImage) {
      el.giftImage.classList.toggle('is-hidden', show);
      el.giftImage.hidden = show;
      if (show) el.giftImage.removeAttribute('src');
    }
    if (el.giftImagePlaceholder) {
      el.giftImagePlaceholder.classList.toggle('is-hidden', !show);
      el.giftImagePlaceholder.hidden = !show;
    }
  }

  // Graceful image fallback (never show broken icon)
  el.giftImage?.addEventListener('error', () => {
    showPlaceholder(true);
  });

  function hideGiftHint() {
    if (hintHidden) return;
    hintHidden = true;
    if (el.giftHint) {
      el.giftHint.classList.add('is-hidden');
      el.giftHint.setAttribute('aria-hidden', 'true');
    }
  }

  function setHintVisible(visible) {
    if (!el.giftHint) return;
    const show = Boolean(visible) && !hintHidden;
    el.giftHint.classList.toggle('is-hidden', !show);
    el.giftHint.setAttribute('aria-hidden', String(!show));
  }

  function setBadgeVisible(visible) {
    if (!el.cornerBadge) return;
    const show = Boolean(visible);
    el.cornerBadge.classList.toggle('is-visible', show);
    el.cornerBadge.classList.toggle('is-hidden', !show);
    el.cornerBadge.setAttribute('aria-hidden', String(!show));
  }

  function hideLoader() {
    if (!el.loader) return;
    el.loader.classList.add('is-hidden');
    el.loader.setAttribute('aria-hidden', 'true');
  }

  function showWebGLError(message) {
    hideLoader();
    if (!el.webglError) return;
    el.webglError.classList.remove('is-hidden');
    el.webglError.hidden = false;
    el.webglError.setAttribute('aria-hidden', 'false');
    if (message) {
      const p = el.webglError.querySelector('p');
      if (p) p.textContent = message;
    }
  }

  function renderGift(index) {
    if (totalGifts === 0) return -1;
    const safeIdx = ((index % totalGifts) + totalGifts) % totalGifts;
    const gift = gifts[safeIdx] || {};

    currentIndex = safeIdx;
    openedSet.add(safeIdx);
    hideGiftHint();

    if (el.giftBadge) {
      el.giftBadge.textContent = `✦ Подарок №${safeIdx + 1} ✦`;
    }

    if (el.giftTitle) {
      el.giftTitle.textContent = typeof gift.title === 'string' ? gift.title : `Подарок №${safeIdx + 1}`;
    }

    renderParagraphs(el.giftText, typeof gift.text === 'string' ? gift.text : '');

    const imageSrc = typeof gift.image === 'string' ? gift.image.trim() : '';
    if (imageSrc && el.giftImage) {
      showPlaceholder(false);
      el.giftImage.alt = gift.title ? `Фото для Ксюши — ${gift.title}` : 'Подарок для Ксюши';
      el.giftImage.src = imageSrc;
    } else {
      showPlaceholder(true);
    }

    const caption = typeof gift.caption === 'string' ? gift.caption.trim() : '';
    if (el.giftCaption) {
      el.giftCaption.textContent = caption;
      el.giftCaption.classList.toggle('is-hidden', !caption);
      el.giftCaption.hidden = !caption;
    }

    if (el.giftProgress) {
      el.giftProgress.textContent = `Открыто ${openedSet.size} из ${totalGifts}`;
    }

    // Subtle per-gift accent color variable for CSS shimmer border
    if (el.giftModal) {
      const accent = typeof gift.accent === 'string' && gift.accent.trim() ? gift.accent.trim() : '#f6d38a';
      el.giftModal.style.setProperty('--gift-accent', accent);
    }

    return safeIdx;
  }

  function openGift(index) {
    const safeIdx = renderGift(index);
    if (safeIdx < 0) return;

    modalOpen = true;
    if (el.giftModal) {
      el.giftModal.classList.add('is-open');
      el.giftModal.setAttribute('aria-hidden', 'false');
    }
    callbacks.onGiftOpen?.(safeIdx);
  }

  function closeGift() {
    if (!modalOpen) return;
    const closingIndex = currentIndex;
    modalOpen = false;
    if (el.giftModal) {
      el.giftModal.classList.remove('is-open');
      el.giftModal.setAttribute('aria-hidden', 'true');
    }
    callbacks.onGiftClose?.(closingIndex);
  }

  function navigateGift(delta) {
    if (totalGifts === 0) return;
    const prevIdx = currentIndex;
    const nextIdx = (((prevIdx >= 0 ? prevIdx : 0) + delta) % totalGifts + totalGifts) % totalGifts;
    renderGift(nextIdx);
    callbacks.onGiftChange?.(nextIdx, prevIdx);
  }

  // Bind modal events
  el.btnGiftClose?.addEventListener('click', () => closeGift());
  el.giftBackdrop?.addEventListener('click', () => closeGift());
  el.btnGiftPrev?.addEventListener('click', () => navigateGift(-1));
  el.btnGiftNext?.addEventListener('click', () => navigateGift(1));

  // Keyboard navigation
  window.addEventListener('keydown', (event) => {
    if (!modalOpen) return;
    if (event.key === 'Escape') {
      closeGift();
    } else if (event.key === 'ArrowLeft') {
      navigateGift(-1);
    } else if (event.key === 'ArrowRight') {
      navigateGift(1);
    }
  });

  // Ensure corner badge is visible straight away
  if (el.cornerBadge) {
    el.cornerBadge.classList.add('is-visible');
    el.cornerBadge.setAttribute('aria-hidden', 'false');
  }

  return {
    hideLoader,
    showWebGLError,
    openGift,
    closeGift,
    hideGiftHint,
    setHintVisible,
    setBadgeVisible,
    isGiftModalOpen: () => modalOpen,
    getOpenedCount: () => openedSet.size,
    getCurrentGiftIndex: () => currentIndex
  };
}
