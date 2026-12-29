'use strict';

// One lead game, four shots. Only the active shot owns a playing video.
class Showcase {
  constructor() {
    const id = s => document.getElementById(s);
    this.hero = id('hero');
    this.deck = id('deck');
    this.stage = id('stage');
    this.motion = id('motion');
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.hover = matchMedia('(hover: hover) and (pointer: fine)');
    this.saver = !!navigator.connection?.saveData;
    this.paused = this.saver || this.reduced.matches;
    this.index = 0;
    this.inView = false;
    this.motion.onclick = () => {
      this.paused = !this.paused;
      this.sync();
    };
    this.reduced.onchange = () => {
      this.paused = this.saver || this.reduced.matches;
      this.sync();
    };
    id('prev').onclick = () => this.select(this.index-1);
    id('next').onclick = () => this.select(this.index+1);
    this.hero.addEventListener('keydown', e => {
      if (!['ArrowLeft','ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      this.select(this.index + (e.key === 'ArrowLeft' ? -1 : 1));
      if (this.deck.contains(e.target)) this.current.focus({preventScroll:true});
    });
    let origin;
    this.hero.addEventListener('touchstart', e => {
      origin = e.touches.length === 1 ? e.touches[0] : null;
    },{passive:true});
    this.hero.addEventListener('touchend',e => {
      if (!origin) return;
      const dx=e.changedTouches[0].clientX-origin.clientX, dy=e.changedTouches[0].clientY-origin.clientY;
      if (Math.abs(dx)>45 && Math.abs(dx)>1.6*Math.abs(dy)) this.select(this.index-Math.sign(dx));
      origin=null;
    },{passive:true});
    const watch = new IntersectionObserver(entries=>{
      this.inView=entries[0].intersectionRatio>.12;
      this.sync();
    },{threshold:[0,.13]});
    watch.observe(this.hero);
    const overlays = new MutationObserver(()=>this.sync());
    for (const el of document.querySelectorAll('dialog')) overlays.observe(el,{attributes:true,attributeFilter:['open']});
    document.addEventListener('visibilitychange',()=>this.sync());
    window.addEventListener('pagehide',()=>{this.video?.pause();this.clearCards();});
    window.addEventListener('pageshow',()=>this.sync());
    const bar = document.querySelector('.top');
    const scroll = () => bar.classList.toggle('solid',scrollY>42);
    window.addEventListener('scroll',scroll,{passive:true});
    scroll();
  }
  set(game) {
    if (this.game?.scenes.map(s=>s.video).join()===game.scenes.map(s=>s.video).join()) return;
    this.game=game;
    this.stage.style.backgroundImage='url("'+game.banner+'")';
    this.deck.replaceChildren(...game.scenes.map((scene,i)=>{
      const card=document.createElement('button');
      card.className='scene';
      card.style.setProperty('--n',i);
      card.setAttribute('aria-label','切换镜头 · '+scene.name);
      const face=document.createElement('span');
      face.className='face';
      const img=new Image();
      img.alt='';
      img.src=[game.banner,game.thumb][i] || scene.image;
      const name=document.createElement('strong');
      name.textContent=scene.name;
      const num=document.createElement('small');
      num.textContent=('0'+(i+1)).slice(-2);
      const lens=document.createElement('i');
      lens.className='foil';
      face.append(img,lens,num,name);
      card.append(face);
      this.tilt(card,face);
      card.onclick=()=>this.select(i);
      return card;
    }));
    this.select(0);
  }
  tilt(card,face) {
    const reset=()=>{
      face.style.removeProperty('--x');
      face.style.removeProperty('--y');
    };
    card.addEventListener('pointermove',e=>{
      if (!this.hover.matches || this.reduced.matches) return;
      const box=card.getBoundingClientRect();
      face.style.setProperty('--x', ((e.clientX-box.left)/box.width-.5).toFixed(3));
      face.style.setProperty('--y', ((e.clientY-box.top)/box.height-.5).toFixed(3));
    });
    card.addEventListener('pointerleave',reset);
    card.addEventListener('pointercancel',reset);
  }
  select(n) {
    if (!this.game) return;
    const clips=this.game.scenes;
    this.index=(n+clips.length)%clips.length;
    this.current=this.deck.children[this.index];
    for(const c of this.deck.children)c.setAttribute('aria-pressed',String(c===this.current));
    const scene=clips[this.index];
    document.getElementById('scene-name').textContent=scene.name;
    document.getElementById('scene-number').textContent=String(this.index+1).padStart(2,'0');
    this.current.style.setProperty('--played',0);
    const previous=this.video;
    previous?.pause();
    if (previous) {
      previous.onended=previous.onplaying=previous.ontimeupdate=previous.onerror=null;
      if (!previous.classList.contains('visible')) previous.remove();
    }
    this.video=null;
    this.stage.style.setProperty('--still','url("'+scene.image+'")');
    this.stage.classList.toggle('still',this.paused && this.index!==0);
    this.stage.querySelectorAll('video').forEach(v=>{if(v!==previous)v.remove();});
    if (this.paused) previous?.remove();
    this.sync();
  }
  mount() {
    const video=this.video=document.createElement('video');
    video.muted=true;
    video.defaultMuted=true;
    video.playsInline=true;
    video.disablePictureInPicture=true;
    video.disableRemotePlayback=true;
    video.setAttribute('aria-hidden','true');
    video.onplaying=()=>{
      if (this.video!==video) return;
      const reveal=()=>{
        if (this.video!==video) return;
        this.stage.classList.remove('still');
        video.classList.add('visible');
        for (const old of this.stage.querySelectorAll('video')) if (old!==video) setTimeout(()=>old.remove(),850);
      };
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(reveal);
      else reveal();
    };
    video.ontimeupdate=()=>{
      if (video.duration) this.current.style.setProperty('--played',video.currentTime/video.duration);
    };
    video.onended=()=>{
      if (this.paused) return;
      if (this.reduced.matches) {this.paused=true;this.sync();}
      else this.select(this.index+1);
    };
    video.onerror=()=>{
      if (this.video!==video) return;
      this.stage.classList.add('still');
      this.stage.replaceChildren();
      this.video=null;
      this.paused=true;
      this.sync();
    };
    this.stage.append(video);
    video.src=this.game.scenes[this.index].video;
  }
  sync() {
    const away=document.hidden || document.getElementById('home').hidden || document.querySelector('dialog[open]');
    if (away) this.clearCards();
    if (!this.game) return;
    const label=this.paused?'播放背景视频':'暂停背景视频';
    this.motion.title=label;
    this.motion.setAttribute('aria-label',label);
    this.motion.querySelector('use').setAttribute('href','icons.svg#'+(this.paused?'play':'pause'));
    if (this.paused || this.hero.hidden || away || !this.inView) {
      this.video?.pause();
      return;
    }
    if (!this.video) this.mount();
    const video=this.video;
    if (video.paused) video.play().catch(error=>{
      if (video===this.video && error.name!=='AbortError') {
        this.paused=true;
        this.sync();
      }
    });
  }
  clearCards() {
    clearTimeout(this.waiting);
    if (this.peek) {
      this.peek.pause();
      this.peek.removeAttribute('src');
      this.peek.load();
      this.peek.remove();
      this.peek=null;
    }
  }
  enhance(tile,game) {
    const poster=tile.querySelector('.poster');
    this.tilt(tile,poster);
    if (!game.preview || !this.hover.matches || this.saver) return;
    tile.addEventListener('pointerenter',()=>{
      if (this.reduced.matches) return;
      this.clearCards();
      this.waiting=setTimeout(()=>{
        if (!tile.isConnected || !tile.matches(':hover') || document.hidden) return;
        const peek=this.peek=document.createElement('video');
        peek.muted=peek.defaultMuted=peek.playsInline=peek.loop=true;
        peek.onplaying=()=>peek.classList.add('show');
        peek.src=game.preview;
        poster.insertBefore(peek,poster.querySelector('.play-icon'));
        peek.play().catch(()=>peek.remove());
      },330);
    });
    tile.addEventListener('pointerleave',()=>this.clearCards());
  }
}
