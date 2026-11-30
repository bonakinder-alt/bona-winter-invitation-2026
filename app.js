/* BONA winter invitation v11: four concepts, one user gesture, one continuous MP4.
   Voice, Winter Gift song and sound effects are mixed into each film. No separate audio.
   Optional manifest overrides: images, films, captions:[{start,end,kind,lines}]. */
(() => {
  'use strict';
  const DEFAULTS = {
    images:{mailbox:'assets/mailbox.jpg',globe:'assets/globe.jpg',book:'assets/book.jpg',starlight:'assets/starlight-v10.jpg',starlightEnding:'assets/starlight-ending-v10.jpg',theatre:'assets/theatre.jpg',endingWave:'assets/ending-wave-v11.jpg'},
    films:{mailbox:'assets/invitation-mailbox-v11.mp4',globe:'assets/invitation-globe-v11.mp4',book:'assets/invitation-book-v11.mp4',starlight:'assets/invitation-starlight-v11.mp4'},
    captions:[
      {start:0,end:5.55,kind:'date',lines:['2026년 12월 19일, 토요일']},
      {start:5.55,end:9.0,kind:'body',lines:['보나 친구들의 잠재된','재능과 감성을 깨우는']},
      {start:9.0,end:14.95,kind:'title',lines:['2026 보나 겨울예술제에','초대합니다']},
      {start:14.95,end:20.75,kind:'body',lines:['뮤지컬과 다양한 예술활동을 통해','한 해 동안 성장한']},
      {start:20.75,end:26.5,kind:'body',lines:['아이들의 빛나는 이야기를','함께 응원해 주시기 바랍니다']},
      {start:26.5,end:33.1,kind:'greeting',lines:['보나 가족 여러분,','2027년 보나 겨울예술제에서','만나요!']},
      {start:33.1,end:Infinity,kind:'event',lines:['2026 보나 겨울예술제','2026년 12월 19일 토요일','도봉구민회관 소강당','1회 13:00 · 2회 15:30']}
    ]
  };
  let assets={...DEFAULTS,images:{...DEFAULTS.images},films:{...DEFAULTS.films}};
  const $=id=>document.getElementById(id);
  const els={chooser:$('chooser'),experience:$('experience'),ambient:$('ambient'),frame:$('scene-frame'),still:$('scene-still'),video:$('scene-video'),start:$('start'),startLabel:$('start-label'),loading:$('loading'),caption:$('caption'),status:$('status'),seek:$('seek'),elapsed:$('elapsed'),duration:$('duration')};
  const variants={mailbox:'금빛 초대장',globe:'스노우볼의 비밀',book:'마법책 속 무대',starlight:'별빛이 여는 무대'};
  let current=null,phase='idle',muted=false,generation=0,playAttempt=0,hasStarted=false,captionIndex=-1,watchdog=null,resumeAfterVisibility=false;
  const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const clock=s=>`${Math.floor(Math.max(0,s)/60)}:${String(Math.floor(Math.max(0,s)%60)).padStart(2,'0')}`;
  const duration=()=>Number.isFinite(els.video.duration)&&els.video.duration>0?els.video.duration:43.5;
  function announce(text){els.status.textContent=text;}
  function clearWatchdog(){if(watchdog!==null)clearTimeout(watchdog);watchdog=null;}
  function updatePlayIcon(){const playing=phase==='playing'||phase==='loading';$('play-icon').setAttribute('href',playing?'#i-pause':'#i-play');$('play-pause').setAttribute('aria-label',playing?'초대영상 일시 정지':phase==='ended'?'초대영상 처음부터 재생':'초대영상 재생');}
  function setPhase(next){phase=next;els.loading.hidden=next!=='loading';updatePlayIcon();}
  function showStart(label){els.startLabel.textContent=label;els.start.hidden=false;}
  function setStill(name){const src=assets.images[name]||assets.images.theatre;els.still.src=src;els.ambient.style.backgroundImage=`url(${JSON.stringify(src)})`;els.frame.style.setProperty('--scene-art',`url(${JSON.stringify(src)})`);}
  function showCaption(t,forceEnd=false){const list=assets.captions;let index=forceEnd?list.length-1:list.findIndex(c=>t>=c.start&&(c.end===null||c.end===undefined||t<c.end));if(index===captionIndex)return;captionIndex=index;els.caption.replaceChildren();if(index<0){els.caption.dataset.kind='';return;}const entry=list[index];els.caption.dataset.kind=entry.kind||'body';const lines=Array.isArray(entry.lines)?entry.lines:String(entry.text||'').split('\n');lines.forEach(line=>{const p=document.createElement('p');p.textContent=line;els.caption.appendChild(p);});}
  function updateTimeline(forceEnd=false){const total=duration(),t=forceEnd?total:Math.min(els.video.currentTime||0,total);els.seek.max=String(total);els.seek.value=String(t);els.seek.style.setProperty('--progress',`${t/total*100}%`);els.seek.setAttribute('aria-valuetext',`${Math.floor(t)}초 / ${Math.floor(total)}초`);els.elapsed.textContent=clock(t);els.duration.textContent=clock(total);showCaption(t,forceEnd);}
  function stop(){generation++;playAttempt++;clearWatchdog();resumeAfterVisibility=false;els.video.pause();els.video.removeAttribute('src');els.video.load();els.frame.classList.remove('is-video');els.experience.classList.remove('completed');hasStarted=false;captionIndex=-1;setPhase('idle');}
  function route(scene,{push=true,autostart=false}={}){
    stop();current=variants[scene]?scene:null;
    if(push){const url=new URL(location.href);if(current)url.searchParams.set('scene',current);else url.searchParams.delete('scene');history.pushState({},'',url);}
    els.chooser.hidden=!!current;els.experience.hidden=!current;document.body.style.overflow=current?'hidden':'';
    if(!current){document.title='큐코의 마법 초대장 · 보나유치원';return;}
    document.title=`${variants[current]} · 큐코의 마법 초대장`;setStill(current);els.video.poster=assets.images[current];els.video.src=assets.films[current];els.video.muted=muted;els.video.preload='metadata';showStart('초대장 열기');updateTimeline();resizeSnow();
    if(autostart)requestPlay();
    else announce('초대장 열기를 누르면 음악과 함께 처음부터 끝까지 재생됩니다.');
  }
  function stallWatch(){if(!current||els.video.paused||els.video.ended)return;setPhase('loading');clearWatchdog();const token=generation;watchdog=setTimeout(()=>{if(token!==generation||!current||els.video.ended||els.video.readyState>=3)return;playAttempt++;els.video.pause();setPhase('paused');showStart('눌러서 이어보기');announce('영상을 불러오는 데 시간이 걸리고 있습니다. 눌러서 이어보기로 다시 시도할 수 있습니다.');},12000);}
  function playbackFailure(error,token,attempt){if(token!==generation||attempt!==playAttempt||!current)return;clearWatchdog();setPhase('error');showStart('눌러서 이어보기');announce(error?.name==='NotAllowedError'?'재생하려면 눌러서 이어보기를 선택해 주세요.':'영상을 재생하지 못했습니다. 눌러서 이어보기로 다시 시도해 주세요.');}
  function requestPlay({restart=false}={}){
    if(!current)return;const token=generation,attempt=++playAttempt;clearWatchdog();resumeAfterVisibility=false;
    if(restart||els.video.ended){try{els.video.currentTime=0;}catch{}hasStarted=false;captionIndex=-1;els.experience.classList.remove('completed');setStill(current);}
    if(els.video.error){const resumeAt=restart?0:(els.video.currentTime||0);els.video.src=assets.films[current];els.video.load();els.video.addEventListener('loadedmetadata',()=>{if(token===generation&&attempt===playAttempt&&resumeAt>0)els.video.currentTime=Math.min(resumeAt,duration());},{once:true});}
    els.video.muted=muted;els.start.hidden=true;setPhase('loading');updateTimeline();
    // This play() is synchronous with the gallery/start/replay click. Never await manifest or timers first.
    const result=els.video.play();
    if(result&&typeof result.catch==='function')result.catch(error=>playbackFailure(error,token,attempt));
    stallWatch();
  }
  function pause(){playAttempt++;clearWatchdog();resumeAfterVisibility=false;els.video.pause();setPhase('paused');}
  document.querySelectorAll('[data-scene]').forEach(a=>a.addEventListener('click',e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();route(a.dataset.scene,{autostart:e.isTrusted});}));
  $('home').addEventListener('click',()=>{const previous=current;route(null);document.querySelector(`[data-scene="${previous}"]`)?.focus({preventScroll:true});});
  $('replay').addEventListener('click',()=>requestPlay({restart:true}));
  els.start.addEventListener('click',()=>requestPlay({restart:phase==='ended'}));
  $('play-pause').addEventListener('click',()=>{if(phase==='playing'||phase==='loading')pause();else requestPlay({restart:phase==='ended'});});
  $('mute').addEventListener('click',()=>{muted=!muted;els.video.muted=muted;$('mute').setAttribute('aria-pressed',String(muted));$('mute').setAttribute('aria-label',muted?'소리 켜기':'소리 끄기');$('sound-icon').setAttribute('href',muted?'#i-muted':'#i-sound');});
  els.seek.addEventListener('input',()=>{if(!current||!Number.isFinite(els.video.duration))return;const wasEnded=phase==='ended';els.video.currentTime=Math.min(Number(els.seek.value),duration());if(wasEnded){els.experience.classList.remove('completed');els.frame.classList.add('is-video');setPhase('paused');}captionIndex=-1;updateTimeline();});
  els.video.addEventListener('loadedmetadata',()=>{if(current)updateTimeline();});
  els.video.addEventListener('durationchange',()=>{if(current)updateTimeline();});
  els.video.addEventListener('playing',()=>{if(!current)return;clearWatchdog();hasStarted=true;els.start.hidden=true;els.frame.classList.add('is-video');setPhase('playing');announce('초대영상을 재생합니다.');});
  els.video.addEventListener('timeupdate',()=>{if(!current)return;updateTimeline();if(!els.video.paused&&!els.video.ended&&els.video.readyState>=3){clearWatchdog();setPhase('playing');}});
  els.video.addEventListener('seeked',()=>{if(current)updateTimeline();});
  els.video.addEventListener('waiting',stallWatch);els.video.addEventListener('stalled',stallWatch);
  els.video.addEventListener('pause',()=>{if(current&&!els.video.ended&&phase==='playing'){clearWatchdog();setPhase('paused');}});
  els.video.addEventListener('ended',()=>{if(!current)return;clearWatchdog();resumeAfterVisibility=false;setPhase('ended');els.start.hidden=true;els.experience.classList.add('completed');setStill('endingWave');els.frame.classList.remove('is-video');updateTimeline(true);announce('초대영상이 끝났습니다. 다시 보기 버튼으로 처음부터 감상할 수 있습니다.');});
  els.video.addEventListener('error',()=>{if(current&&els.video.getAttribute('src'))playbackFailure(els.video.error,generation,playAttempt);});
  addEventListener('popstate',()=>route(new URLSearchParams(location.search).get('scene'),{push:false}));
  document.addEventListener('visibilitychange',()=>{if(document.hidden){resumeAfterVisibility=!!(current&&!els.video.paused&&!els.video.ended);if(resumeAfterVisibility){playAttempt++;clearWatchdog();els.video.pause();setPhase('paused');}}else if(resumeAfterVisibility&&current&&!els.video.ended){resumeAfterVisibility=false;requestPlay();}});
  const canvas=$('snow'),ctx=canvas.getContext('2d');let flakes=[],snowWidth=0,snowHeight=0,lastFrame=0;
  function resizeSnow(){const dpr=Math.min(devicePixelRatio||1,2);snowWidth=innerWidth;snowHeight=innerHeight;canvas.width=snowWidth*dpr;canvas.height=snowHeight*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);flakes=Array.from({length:Math.min(62,Math.floor(snowWidth/14)+22)},()=>({x:Math.random()*snowWidth,y:Math.random()*snowHeight,r:.6+Math.random()*1.5,speed:8+Math.random()*16,phase:Math.random()*6.28}));}
  function snow(t){requestAnimationFrame(snow);const delta=Math.min((t-lastFrame)/1000,.05);lastFrame=t;if(!current||document.hidden||reduceMotion.matches)return;ctx.clearRect(0,0,snowWidth,snowHeight);ctx.fillStyle='#fff2d9';for(const f of flakes){f.y+=f.speed*delta;f.x+=Math.sin(t/2400+f.phase)*5*delta;if(f.y>snowHeight+4){f.y=-4;f.x=Math.random()*snowWidth;}ctx.globalAlpha=.2+f.r*.18;ctx.beginPath();ctx.arc(f.x,f.y,f.r,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;}
  addEventListener('resize',resizeSnow);resizeSnow();requestAnimationFrame(snow);
  fetch('assets/manifest.json?v=11').then(r=>r.ok?r.json():null).then(manifest=>{if(!manifest)return;const validCaptions=Array.isArray(manifest.captions)&&manifest.captions.length&&manifest.captions.every(c=>Number.isFinite(c.start)&&(Array.isArray(c.lines)||typeof c.text==='string'));assets={...DEFAULTS,images:{...DEFAULTS.images,...manifest.images},films:{...DEFAULTS.films,...manifest.films},captions:validCaptions?manifest.captions:DEFAULTS.captions};document.querySelectorAll('[data-asset]').forEach(img=>img.src=assets.images[img.dataset.asset]);captionIndex=-1;if(current){if(!hasStarted&&phase==='idle'){setStill(current);els.video.poster=assets.images[current];els.video.src=assets.films[current];}updateTimeline(phase==='ended');}}).catch(()=>{});
  route(new URLSearchParams(location.search).get('scene'),{push:false});
  window.BonaInvitation={get state(){return {scene:current,phase,muted,hasStarted,currentTime:els.video.currentTime,duration:duration()};},get assets(){return assets;}};
})();
