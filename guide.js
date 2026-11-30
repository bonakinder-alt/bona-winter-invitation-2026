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


