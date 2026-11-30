/* 보나 겨울예술제 안내 · buildless, dependency-free interactions */
(() => {
  'use strict';

  function init() {
    const $ = (id) => document.getElementById(id);
    const announce = (node, message) => {
      if (node) node.textContent = message;
    };

    // The printed order numbers remain unchanged when an age is selected.
    const filters = Array.from(document.querySelectorAll('[data-age-filter]'));
    const rows = Array.from(document.querySelectorAll('#program-list .program-row[data-age]'));
    filters.forEach((button) => {
      button.addEventListener('click', () => {
        const age = button.dataset.ageFilter;
        if (!['all', '5', '6', '7'].includes(age)) return;
        let shown = 0;
        rows.forEach((row) => {
          const visible = age === 'all' || row.dataset.age === age;
          row.hidden = !visible;
          if (visible) shown += 1;
        });
        filters.forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
        announce($('filter-summary'), age === 'all'
          ? `전체 공연 ${shown}개를 순서대로 보고 있어요.`
          : `${age}세 공연 ${shown}개를 보고 있어요. 번호는 전체 공연 순서입니다.`);
      });
    });

    const video = $('invitation-video');
    const watch = $('watch-invitation');
    const filmStatus = $('film-status');
    const filmSelector = $('film-selector');
    const films = {
      starlight: { title: '별빛이 여는 무대', file: 'invitation-starlight-v11.mp4', poster: 'starlight-v10.jpg' },
      mailbox: { title: '금빛 초대장', file: 'invitation-mailbox-v11.mp4', poster: 'mailbox.jpg' },
      globe: { title: '스노우볼의 비밀', file: 'invitation-globe-v11.mp4', poster: 'globe.jpg' },
      book: { title: '마법책 속 무대', file: 'invitation-book-v11.mp4', poster: 'book.jpg' }
    };
    let playAttempt = 0;
    let chorusFrame = null;

    function pauseChorus() {
      if (!chorusFrame || !chorusFrame.contentWindow) return;
      chorusFrame.contentWindow.postMessage(JSON.stringify({
        event: 'command', func: 'pauseVideo', args: []
      }), 'https://www.youtube-nocookie.com');
    }

    if (video) {
      if (watch) watch.addEventListener('click', async () => {
        const attempt = ++playAttempt;
        watch.disabled = true;
        announce(filmStatus, '초대 영상을 불러오고 있어요.');
        pauseChorus();
        try {
          if (video.error) video.load();
          if (video.ended) video.currentTime = 0;
          await video.play();
        } catch (error) {
          if (attempt !== playAttempt) return;
          watch.hidden = false;
          announce(filmStatus, error && error.name === 'NotAllowedError'
            ? '영상의 재생 버튼을 한 번 더 눌러 주세요.'
            : '영상을 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 다시 재생해 주세요.');
        } finally {
          if (attempt === playAttempt) watch.disabled = false;
        }
      });

      video.addEventListener('playing', () => {
        if (watch) {
          watch.hidden = true;
          watch.disabled = false;
        }
        pauseChorus();
        announce(filmStatus, '');
      });
      video.addEventListener('error', () => {
        if (watch) {
          watch.hidden = false;
          watch.disabled = false;
        }
        announce(filmStatus, '영상을 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 다시 재생해 주세요.');
      });

      if (filmSelector) filmSelector.addEventListener('change', () => {
        const film = films[filmSelector.value];
        if (!film) return;
        playAttempt += 1;
        video.pause();
        video.poster = `assets/${film.poster}`;
        video.src = `assets/${film.file}`;
        video.load();
        if (watch) {
          watch.hidden = false;
          watch.disabled = false;
        }
        announce($('film-title'), film.title);
        const filmLink = $('open-film-link');
        if (filmLink) filmLink.href = `./?scene=${filmSelector.value}`;
        announce(filmStatus, `${film.title} 초대장입니다. 재생 버튼을 눌러 주세요.`);
      });
    }

    const youtubeButton = $('youtube-load');
    const youtubeMount = $('youtube-mount');
    if (youtubeButton && youtubeMount) youtubeButton.addEventListener('click', () => {
      if (chorusFrame) return;
      if (video) {
        playAttempt += 1;
        video.pause();
        if (watch) watch.disabled = false;
      }
      const source = new URL('https://www.youtube-nocookie.com/embed/eFIn9x7eCEw');
      source.searchParams.set('autoplay', '1');
      source.searchParams.set('playsinline', '1');
      source.searchParams.set('rel', '0');
      source.searchParams.set('enablejsapi', '1');
      if (/^https?:$/.test(location.protocol)) source.searchParams.set('origin', location.origin);
      const frame = document.createElement('iframe');
      frame.src = source.href;
      frame.title = '전체 합창 연습 영상';
      frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      frame.allowFullscreen = true;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.className = 'youtube-frame';
      frame.style.cssText = 'display:block;width:100%;height:100%;border:0;';
      chorusFrame = frame;
      youtubeMount.replaceChildren(frame);
      // The always-visible YouTube link outside this mount remains a fallback.
      frame.focus();
    });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) return;
      if (video) {
        playAttempt += 1;
        video.pause();
        if (watch) watch.disabled = false;
      }
      pauseChorus();
    });

    async function copyText(text) {
      if (window.isSecureContext && navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(text);
          return true;
        } catch (_) { /* Older and embedded browsers can still support selection copying. */ }
      }
      const previousFocus = document.activeElement;
      const field = document.createElement('textarea');
      field.value = text;
      field.readOnly = true;
      field.setAttribute('aria-label', '복사할 내용');
      field.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;';
      document.body.appendChild(field);
      field.focus({ preventScroll: true });
      field.select();
      field.setSelectionRange(0, field.value.length);
      let copied = false;
      try { copied = typeof document.execCommand === 'function' && document.execCommand('copy'); }
      catch (_) { copied = false; }
      field.remove();
      if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus({ preventScroll: true });
      return copied === true;
    }

    function showCopyFallback(status, text, label) {
      if (!status) return;
      status.textContent = `${label}를 길게 누르거나 선택해서 복사해 주세요.`;
      const field = document.createElement('textarea');
      field.value = text;
      field.readOnly = true;
      field.rows = 2;
      field.className = 'copy-fallback';
      field.setAttribute('aria-label', `${label} 직접 복사`);
      field.style.cssText = 'display:block;box-sizing:border-box;width:100%;max-width:100%;margin-top:.5rem;padding:.65rem;font:inherit;border:1px solid currentColor;border-radius:.4rem;background:transparent;color:inherit;resize:vertical;';
      status.appendChild(field);
      field.focus({ preventScroll: true });
      field.select();
      field.setSelectionRange(0, field.value.length);
    }

    const addressButton = $('copy-address');
    if (addressButton) addressButton.addEventListener('click', async () => {
      const address = '서울특별시 도봉구 도봉로 552';
      addressButton.disabled = true;
      try {
        if (await copyText(address)) announce($('copy-status'), '주소를 복사했습니다. 지도 앱에 붙여 넣어 주세요.');
        else showCopyFallback($('copy-status'), address, '주소');
      } finally { addressButton.disabled = false; }
    });

    const shareButton = $('share-page');
    if (shareButton) shareButton.addEventListener('click', async () => {
      const data = {
        title: '보나 겨울예술제 · 꿈이 무대가 되는 순간',
        text: '12월 19일, 아이들의 빛나는 무대에 초대합니다. 공연 순서와 전체 합창 연습 영상을 확인해 주세요.',
        url: 'https://bonakinder-alt.github.io/bona-winter-invitation-2026/guide.html'
      };
      shareButton.disabled = true;
      announce($('share-status'), '');
      try {
        if (navigator.share) {
          try {
            await navigator.share(data);
            return;
          } catch (error) {
            if (error && error.name === 'AbortError') return;
          }
        }
        if (await copyText(data.url)) announce($('share-status'), '초대장 링크를 복사했습니다. 카카오톡 등에 붙여 넣어 주세요.');
        else showCopyFallback($('share-status'), data.url, '초대장 링크');
      } finally { shareButton.disabled = false; }
    });

    const sectionLinks = Array.from(document.querySelectorAll('[data-section-link]'));
    const setCurrentSection = (id) => {
      sectionLinks.forEach((link) => {
        if (link.getAttribute('href') === `#${id}`) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      });
    };
    if ('IntersectionObserver' in window && sectionLinks.length) {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) setCurrentSection(entry.target.id);
        });
      }, { rootMargin: '-15% 0px -65% 0px', threshold: 0 });
      const observed = new Set();
      sectionLinks.forEach((link) => {
        const href = link.getAttribute('href') || '';
        const section = href.startsWith('#') ? $(href.slice(1)) : null;
        if (section && !observed.has(section)) {
          observed.add(section);
          observer.observe(section);
        }
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();

