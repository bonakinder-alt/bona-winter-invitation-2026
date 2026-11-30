/* Reassemble the original MP3 bytes for the native choir audio player. */
(() => {
  'use strict';

  function init() {
    const audio = document.getElementById('chorus-audio');
    const status = document.getElementById('song-load-status');
    const retry = document.getElementById('song-retry');
    if (!audio || !audio.dataset.parts) return;

    let loading = false;
    let ready = false;
    let objectURL = null;
    let controller = null;
    let attempt = 0;
    const announce = (text) => { if (status) status.textContent = text; };

    async function prepareSong() {
      if (loading || ready) return;
      loading = true;
      const currentAttempt = ++attempt;
      controller = new AbortController();
      const signal = controller.signal;
      const timer = setTimeout(() => controller.abort(), 25000);
      audio.dataset.status = 'loading';
      audio.setAttribute('aria-busy', 'true');
      announce('음원을 준비하고 있어요.');
      if (retry) { retry.hidden = true; retry.disabled = true; }

      try {
        const manifestResponse = await fetch(new URL(audio.dataset.parts, document.baseURI), { signal, cache: 'no-cache' });
        if (!manifestResponse.ok) throw new Error('Manifest unavailable');
        const manifest = await manifestResponse.json();
        if (manifest.mime !== 'audio/mpeg' || !Number.isSafeInteger(manifest.bytes) || manifest.bytes <= 0 ||
            !Array.isArray(manifest.parts) || !manifest.parts.length || manifest.parts.some((part) => typeof part !== 'string' || !part)) {
          throw new Error('Invalid audio manifest');
        }
        const parts = await Promise.all(manifest.parts.map(async (part) => {
          const response = await fetch(new URL(part, document.baseURI), { signal, cache: 'no-cache' });
          if (!response.ok) throw new Error('Audio part unavailable');
          return response.arrayBuffer();
        }));
        if (signal.aborted || currentAttempt !== attempt) throw new Error('Audio loading cancelled');
        if (parts.reduce((total, part) => total + part.byteLength, 0) !== manifest.bytes) throw new Error('Audio size mismatch');

        const nextURL = URL.createObjectURL(new Blob(parts, { type: manifest.mime }));
        const previousURL = objectURL;
        objectURL = nextURL;
        audio.src = nextURL;
        audio.load();
        if (previousURL) URL.revokeObjectURL(previousURL);
        ready = true;
        audio.dataset.status = 'ready';
        announce('아래 가사를 보며 아이와 함께 불러 보세요.');
      } catch (_) {
        controller.abort();
        if (currentAttempt !== attempt) return;
        audio.dataset.status = 'error';
        announce('음원을 불러오지 못했어요. 다시 시도해 주세요.');
        if (retry) { retry.hidden = false; retry.disabled = false; }
      } finally {
        clearTimeout(timer);
        if (currentAttempt === attempt) {
          loading = false;
          controller = null;
          audio.setAttribute('aria-busy', 'false');
        }
      }
    }

    if (retry) retry.addEventListener('click', prepareSong);
    window.addEventListener('pagehide', (event) => {
      // A bfcache return keeps its player and object URL intact.
      if (event.persisted) return;
      attempt += 1;
      if (controller) controller.abort();
      if (objectURL) { URL.revokeObjectURL(objectURL); objectURL = null; }
    });
    prepareSong();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
