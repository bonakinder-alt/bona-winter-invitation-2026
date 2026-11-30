/* Invitation, choir video and choir audio yield to one another; music yields to all. */
(() => {
  'use strict';

  function init() {
    const $ = (id) => document.getElementById(id);
    const gate = $('letter-gate');
    const openButton = $('open-letter');
    const page = $('page-content');
    const video = $('invitation-video');
    const watchButton = $('watch-invitation');
    const musicDock = $('music-dock');
    const musicToggle = $('music-toggle');
    const audio = $('background-music');
    const choirAudio = $('chorus-audio');
    let choirFrame = $('chorus-player');
    const say = (id, text) => { const node = $(id); if (node) node.textContent = text; };
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    let opened = !gate || gate.hidden;
    let opening = false;
    let away = document.hidden;
    let musicWanted = true;
    let filmRequested = false;
    let filmActive = false;
    let filmAttempt = 0;
    let choirActive = false;
    let choirUncertain = false;
    let songActive = false;
    let choirPauseRequested = false;
    let choirPlayer = null;
    let choirReady = false;
    let choirBinding = false;
    let choirReadyTimer = null;

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    let engine = AudioContextClass ? 'web' : 'native';
    let context = null;
    let gain = null;
    let buffer = null;
    let source = null;
    let offset = 0;
    let startedAt = 0;
    let audioLoading = false;
    let audioError = false;
    let needsGesture = false;
    let resumePending = false;
    let resumeAttempt = 0;
    let nativePending = false;
    let nativeAttempt = 0;
    const audioURL = audio ? (audio.getAttribute('src') || 'assets/festival-background.mp3') : 'assets/festival-background.mp3';

    const filmBusy = () => filmRequested || filmActive || Boolean(video && !video.paused && !video.ended && !video.error);
    const songBusy = () => songActive || Boolean(choirAudio && !choirAudio.paused && !choirAudio.ended && !choirAudio.error);
    const mediaBusy = () => filmBusy() || choirActive || choirUncertain || songBusy();
    const canPlayMusic = () => opened && musicWanted && !away && !document.hidden && !mediaBusy();
    const musicPlaying = () => engine === 'web'
      ? Boolean(source && context && context.state === 'running')
      : Boolean(audio && !audio.paused && !audio.ended && !nativePending);

    function updateMusicUI() {
      if (!musicToggle) return;
      let state = 'loading';
      let status = '배경음악 준비 중';
      let label = musicWanted ? '배경음악 켜짐' : '배경음악 꺼짐';
      let action = musicWanted ? '배경음악 끄기' : '배경음악 켜기';
      if (!musicWanted) {
        state = 'off'; status = '음악을 켜려면 눌러 주세요.';
      } else if (away || document.hidden) {
        state = 'blocked'; status = '화면을 벗어나 잠시 멈춤';
      } else if (mediaBusy()) {
        state = 'video';
        status = choirActive || choirUncertain || songBusy() ? '합창 연습 중 · 음악 잠시 멈춤' : '초대 영상 감상 중 · 음악 잠시 멈춤';
      } else if (audioError || needsGesture) {
        state = audioError ? 'error' : 'blocked';
        label = '배경음악 다시 켜기'; action = '배경음악 다시 재생';
        status = audioError ? '음악을 불러오지 못했어요. 눌러서 다시 시도해 주세요.' : '눌러서 배경음악을 재생해 주세요.';
      } else if (musicPlaying()) {
        state = 'playing'; status = '겨울의 작은 선물';
      }
      musicToggle.dataset.state = state;
      musicToggle.setAttribute('aria-pressed', String(musicWanted));
      musicToggle.setAttribute('aria-label', action);
      say('music-label', label);
      say('music-status', status);
    }

    function stopMusic() {
      nativeAttempt += 1;
      nativePending = false;
      if (source) {
        const previous = source;
        source = null;
        if (buffer && context) offset = (offset + Math.max(0, context.currentTime - startedAt)) % buffer.duration;
        try { previous.stop(); } catch (_) { /* The source may already have stopped. */ }
        previous.disconnect();
      }
      if (audio && !audio.paused) audio.pause();
    }

    function resumeContext() {
      if (!context || context.state === 'running' || resumePending) return;
      resumePending = true;
      const attempt = ++resumeAttempt;
      let resumed;
      try { resumed = context.resume(); }
      catch (_) { resumePending = false; needsGesture = true; updateMusicUI(); return; }
      const timer = setTimeout(() => {
        if (attempt !== resumeAttempt) return;
        resumePending = false;
        needsGesture = context.state !== 'running';
        updateMusicUI();
      }, 4000);
      Promise.resolve(resumed).then(() => {
        clearTimeout(timer);
        if (attempt !== resumeAttempt) return;
        resumePending = false;
        needsGesture = context.state !== 'running';
        syncMusic();
      }).catch(() => {
        clearTimeout(timer);
        if (attempt !== resumeAttempt) return;
        resumePending = false;
        needsGesture = true;
        updateMusicUI();
      });
    }

    // Called synchronously from a real button click; no awaited work precedes resume().
    function unlockMusic() {
      needsGesture = false;
      if (engine !== 'web') return;
      if (!context || context.state === 'closed') {
        try {
          context = new AudioContextClass();
          gain = context.createGain();
          gain.gain.value = 0.22;
          gain.connect(context.destination);
          context.addEventListener('statechange', () => {
            if (context.state !== 'running') stopMusic();
            updateMusicUI();
            if (context.state === 'running') { needsGesture = false; syncMusic(); }
          });
        } catch (_) {
          engine = 'native';
          context = null;
          return;
        }
      }
      resumeContext();
      // A silent, one-sample source also unlocks older iOS Web Audio implementations.
      try {
        const silent = context.createBufferSource();
        silent.buffer = context.createBuffer(1, 1, 22050);
        silent.connect(context.destination);
        silent.onended = () => silent.disconnect();
        silent.start(0);
      } catch (_) { /* resume() remains the primary unlock path. */ }
      loadMusic();
    }

    function loadMusic() {
      if (engine !== 'web' || !context || buffer || audioLoading || audioError) return;
      audioLoading = true;
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 25000) : null;
      fetch(audioURL, controller ? { signal: controller.signal } : undefined)
        .then((response) => {
          if (!response.ok) throw new Error('Audio unavailable');
          return response.arrayBuffer();
        })
        .then((bytes) => new Promise((resolve, reject) => context.decodeAudioData(bytes, resolve, reject)))
        .then((decoded) => {
          if (!decoded || !decoded.duration) throw new Error('Empty audio');
          buffer = decoded;
          audioLoading = false;
          if (timer) clearTimeout(timer);
          syncMusic();
        }).catch(() => {
          if (timer) clearTimeout(timer);
          audioLoading = false;
          audioError = true;
          updateMusicUI();
        });
    }

    function startWebMusic() {
      if (source || !buffer || !context || context.state !== 'running' || !canPlayMusic()) return;
      try {
        const next = context.createBufferSource();
        next.buffer = buffer;
        next.loop = true;
        next.connect(gain);
        next.onended = () => {
          if (source === next) { source = null; updateMusicUI(); }
          next.disconnect();
        };
        offset %= buffer.duration;
        startedAt = context.currentTime;
        next.start(0, offset);
        source = next;
      } catch (_) { audioError = true; }
      updateMusicUI();
    }

    function startNativeMusic() {
      if (!audio) { audioError = true; updateMusicUI(); return; }
      if (nativePending || !audio.paused || !canPlayMusic()) return;
      const attempt = ++nativeAttempt;
      nativePending = true;
      let playing;
      try { playing = audio.play(); }
      catch (error) { playing = Promise.reject(error); }
      Promise.resolve(playing).then(() => {
        if (attempt !== nativeAttempt) return;
        nativePending = false;
        if (!canPlayMusic()) audio.pause();
        updateMusicUI();
      }).catch((error) => {
        if (attempt !== nativeAttempt) return;
        nativePending = false;
        needsGesture = error && error.name === 'NotAllowedError';
        audioError = !needsGesture;
        updateMusicUI();
      });
    }

    function syncMusic() {
      if (!canPlayMusic() || audioError || needsGesture) {
        stopMusic();
        updateMusicUI();
        return;
      }
      if (engine === 'web') {
        if (!context) { needsGesture = true; updateMusicUI(); return; }
        loadMusic();
        if (context.state !== 'running') resumeContext();
        else startWebMusic();
      } else startNativeMusic();
      updateMusicUI();
    }

    if (audio) {
      audio.loop = true;
      audio.volume = 0.22;
      audio.addEventListener('playing', () => {
        if (engine !== 'native' || !canPlayMusic()) audio.pause();
        else nativePending = false;
        updateMusicUI();
      });
      audio.addEventListener('pause', updateMusicUI);
      audio.addEventListener('error', () => {
        if (engine === 'native') { audioError = true; nativePending = false; updateMusicUI(); }
      });
    }

    if (musicToggle) musicToggle.addEventListener('click', () => {
      const retry = musicWanted && !mediaBusy() && (audioError || needsGesture);
      if (!retry) musicWanted = !musicWanted;
      if (musicWanted) {
        audioError = false;
        needsGesture = false;
        if (engine === 'native' && audio && audio.error) audio.load();
        unlockMusic();
      }
      syncMusic();
    });

    function pauseChoir() {
      if (!choirActive && !choirUncertain) return;
      if (choirReady && choirPlayer) {
        try { choirPauseRequested = true; choirPlayer.pauseVideo(); return; }
        catch (_) { choirReady = false; }
      }
      // If the SDK is blocked, reloading a non-autoplay embed is a safe stop.
      // This is used only when leaving an unobservable choir session.
      if (choirFrame) choirFrame.src = choirFrame.src;
      choirActive = false;
      choirUncertain = false;
      choirPauseRequested = false;
    }

    function pauseSong() {
      if (choirAudio) choirAudio.pause();
      songActive = false;
    }

    function requestFilm() {
      if (!video) { filmRequested = false; syncMusic(); return; }
      const attempt = ++filmAttempt;
      filmRequested = true;
      stopMusic();
      pauseSong();
      pauseChoir();
      updateMusicUI();
      if (watchButton) watchButton.disabled = true;
      say('film-status', '초대 영상을 불러오고 있어요.');
      let playing;
      try {
        if (video.error) video.load();
        if (video.ended) video.currentTime = 0;
        playing = video.play();
      } catch (error) { playing = Promise.reject(error); }
      Promise.resolve(playing).then(() => {
        if (attempt !== filmAttempt) return;
        filmRequested = false;
        filmActive = !video.paused && !video.ended;
        if (watchButton) {
          watchButton.disabled = false;
          watchButton.hidden = filmActive;
        }
        syncMusic();
      }).catch((error) => {
        if (attempt !== filmAttempt) return;
        filmRequested = false;
        filmActive = false;
        if (watchButton) { watchButton.disabled = false; watchButton.hidden = false; }
        say('film-status', error && error.name === 'NotAllowedError'
          ? '재생 버튼을 눌러 초대 영상을 감상해 주세요.'
          : '영상을 불러오지 못했어요. 재생 버튼을 눌러 다시 시도해 주세요.');
        syncMusic();
      });
    }

    if (video) {
      video.addEventListener('play', () => {
        if (video.paused) return;
        filmActive = true;
        stopMusic();
        pauseSong();
        pauseChoir();
        updateMusicUI();
      });
      video.addEventListener('playing', () => {
        if (video.paused) return;
        filmRequested = false;
        filmActive = true;
        if (watchButton) { watchButton.hidden = true; watchButton.disabled = false; }
        say('film-status', '');
        syncMusic();
      });
      const releaseFilm = () => {
        if (!video.paused && !video.ended && !video.error) return;
        filmAttempt += 1;
        filmRequested = false;
        filmActive = false;
        if (watchButton) watchButton.disabled = false;
        syncMusic();
      };
      video.addEventListener('pause', releaseFilm);
      video.addEventListener('ended', releaseFilm);
      video.addEventListener('error', () => {
        releaseFilm();
        if (watchButton) watchButton.hidden = false;
        say('film-status', '영상을 불러오지 못했어요. 재생 버튼을 눌러 다시 시도해 주세요.');
      });
    }
    if (watchButton) watchButton.addEventListener('click', () => {
      filmRequested = true;
      if (musicWanted) unlockMusic();
      requestFilm();
    });

    if (choirAudio) {
      choirAudio.addEventListener('play', () => {
        if (choirAudio.paused) return;
        songActive = true;
        stopMusic();
        filmAttempt += 1;
        filmRequested = false;
        if (video) video.pause();
        filmActive = false;
        if (watchButton) watchButton.disabled = false;
        pauseChoir();
        updateMusicUI();
      });
      const releaseSong = () => {
        if (!choirAudio.paused && !choirAudio.ended && !choirAudio.error) return;
        songActive = false;
        syncMusic();
      };
      choirAudio.addEventListener('pause', releaseSong);
      choirAudio.addEventListener('ended', releaseSong);
      choirAudio.addEventListener('error', releaseSong);
    }

    function acceptChoirState(state) {
      if (![ -1, 0, 1, 2, 3, 5 ].includes(state)) return;
      if (choirPauseRequested && (state === 1 || state === 3)) {
        // Ignore a queued playing message from before our pause request.
        try { choirPlayer.pauseVideo(); } catch (_) { choirReady = false; }
        return;
      }
      choirPauseRequested = false;
      choirUncertain = false;
      choirActive = state === 1 || state === 3;
      if (choirActive) {
        // Set the choir state before pausing the film: its pause event may run syncMusic().
        stopMusic();
        pauseSong();
        filmAttempt += 1;
        filmRequested = false;
        if (video) video.pause();
        filmActive = false;
        if (watchButton) watchButton.disabled = false;
      }
      syncMusic();
    }

    function readChoirState() {
      if (!choirReady || !choirPlayer) return;
      try { acceptChoirState(choirPlayer.getPlayerState()); }
      catch (_) { choirReady = false; choirUncertain = true; syncMusic(); }
    }

    function bindChoir() {
      if (!choirFrame || choirBinding || !window.YT || typeof window.YT.Player !== 'function') return;
      choirBinding = true;
      try {
        choirPlayer = new window.YT.Player(choirFrame, {
          events: {
            onReady(event) {
              clearTimeout(choirReadyTimer);
              choirReady = true;
              choirPlayer = event.target;
              readChoirState();
              if (away || document.hidden) pauseChoir();
            },
            onStateChange(event) { acceptChoirState(event.data); },
            onError() {
              choirActive = false;
              choirUncertain = false;
              choirPauseRequested = false;
              syncMusic();
            }
          }
        });
      } catch (_) {
        choirBinding = false;
        choirReady = false;
      }
    }

    if (choirFrame) {
      choirFrame.title = '보나유치원 원가 〈꿈꾸는 어린이〉 전체 합창 연습 영상';
      try {
        const url = new URL(choirFrame.src, location.href);
        url.searchParams.set('enablejsapi', '1');
        url.searchParams.set('playsinline', '1');
        url.searchParams.set('rel', '0');
        url.searchParams.delete('autoplay');
        if (/^https?:$/.test(location.protocol)) url.searchParams.set('origin', location.origin);
        if (url.href !== choirFrame.src) choirFrame.src = url.href;
      } catch (_) { /* The native embed remains usable without the API. */ }

      const choirInteraction = () => {
        if (!opened || away || document.hidden) return;
        choirUncertain = true;
        stopMusic();
        pauseSong();
        filmAttempt += 1;
        filmRequested = false;
        if (video) video.pause();
        filmActive = false;
        if (watchButton) watchButton.disabled = false;
        updateMusicUI();
        // Without API confirmation, keep music paused rather than risk competing audio.
        if (choirReady) setTimeout(readChoirState, 200);
      };
      choirFrame.addEventListener('focus', choirInteraction);
      window.addEventListener('blur', () => {
        setTimeout(() => {
          if (document.activeElement === choirFrame) choirInteraction();
        }, 0);
      });

      if (window.YT && typeof window.YT.Player === 'function') bindChoir();
      else {
        const previousReady = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
          if (typeof previousReady === 'function') {
            try { previousReady(); } catch (_) { /* Preserve unrelated callbacks. */ }
          }
          bindChoir();
        };
        if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
          const sdk = document.createElement('script');
          sdk.src = 'https://www.youtube.com/iframe_api';
          sdk.async = true;
          sdk.addEventListener('load', bindChoir);
          sdk.addEventListener('error', () => { choirReady = false; updateMusicUI(); });
          document.head.appendChild(sdk);
        }
        choirReadyTimer = setTimeout(() => { if (!choirReady) updateMusicUI(); }, 15000);
      }
    }

    function finishOpening() {
      opening = false;
      if (gate) gate.hidden = true;
      document.body.classList.remove('letter-closed', 'is-opening-letter');
      document.body.classList.add('letter-open');
      if (page) { page.inert = false; page.removeAttribute('aria-hidden'); }
      if (musicDock) musicDock.hidden = false;
      const film = $('film');
      if (film) film.scrollIntoView({ behavior: 'instant', block: 'start' });
      const title = $('film-title');
      if (title) { title.setAttribute('tabindex', '-1'); title.focus({ preventScroll: true }); }
      syncMusic();
    }

    function openLetter() {
      if (opened || opening) return;
      opened = true;
      opening = true;
      filmRequested = Boolean(video);
      if (gate) gate.classList.add('is-opening');
      if (openButton) openButton.setAttribute('aria-disabled', 'true');
      document.body.classList.add('is-opening-letter');
      if (page) { page.inert = false; page.removeAttribute('aria-hidden'); }
      say('gate-status', '초대장을 여는 중입니다.');
      unlockMusic();
      requestFilm();
      setTimeout(finishOpening, reduceMotion.matches ? 0 : 850);
    }

    if (!opened && gate && openButton) {
      if (page) { page.inert = true; page.setAttribute('aria-hidden', 'true'); }
      openButton.addEventListener('click', openLetter);
      gate.addEventListener('keydown', (event) => {
        if (event.key !== 'Tab' || gate.hidden) return;
        const focusable = Array.from(gate.querySelectorAll('button, a[href], input, select, textarea, [tabindex]'))
          .filter((node) => !node.disabled && node.tabIndex >= 0 && !node.hidden);
        const first = focusable[0] || openButton;
        const last = focusable[focusable.length - 1] || openButton;
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      });
      if (!document.activeElement || document.activeElement === document.body) openButton.focus({ preventScroll: true });
    } else {
      if (page) { page.inert = false; page.removeAttribute('aria-hidden'); }
      if (musicDock) musicDock.hidden = false;
    }

    function leavePage() {
      away = true;
      filmAttempt += 1;
      filmRequested = false;
      stopMusic();
      pauseSong();
      if (video) video.pause();
      filmActive = false;
      if (watchButton) watchButton.disabled = false;
      pauseChoir();
      updateMusicUI();
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) leavePage();
      else {
        away = false;
        if (choirReady) readChoirState();
        syncMusic();
      }
    });
    window.addEventListener('pagehide', leavePage);
    window.addEventListener('pageshow', () => { away = document.hidden; syncMusic(); });
    updateMusicUI();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
