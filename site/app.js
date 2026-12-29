'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const element = (type, text) => {
    const node = document.createElement(type);
    if (text != null) node.textContent = text;
    return node;
  };
  const icon = key => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const use = document.createElementNS(svg.namespaceURI, 'use');
    use.setAttribute('href', 'icons.svg#' + key);
    svg.append(use);
    svg.setAttribute('aria-hidden', 'true');
    return svg;
  };
  const button = (text, fn, style) => {
    const b = element('button', text);
    b.onclick = fn;
    if (style) b.className = style;
    return b;
  };
  const selector = document.querySelector('.selector');
  const search = $('search');
  let checking = false, revision = '', nextCheck;
  const stateKey = 'flash-isle.shelf.1';
  let all = [], features = [], index = 0, filter = '', view = 'discover';
  let storage = true, launch = null, toastId, homeY = 0, lastFocus;
  const display = {discover:'发现游戏', recent:'最近玩过', saved:'我的收藏'};
  const symbols = {'':'grid','射击':'target','竞速':'speed','冒险':'mountain','益智':'puzzle'};
  const slug = /^[a-z0-9][a-z0-9_-]{0,63}$/;
  const gamesById = id => all.find(g => g.id === id);
  function readState() {
    let data = {};
    try { data = JSON.parse(localStorage.getItem(stateKey)) || {}; }
    catch { storage = false; }
    const ids = list => Array.isArray(list) ? [...new Set(list.filter(v => typeof v === 'string' && slug.test(v)))] : [];
    return {saved:ids(data.saved), recent:ids(data.recent)};
  }
  let mine = readState();
  function persist() {
    try { localStorage.setItem(stateKey, JSON.stringify(mine)); }
    catch { storage = false; }
  }
  function notify(message) {
    clearTimeout(toastId);
    $('toast').textContent = message;
    $('toast').hidden = false;
    toastId = setTimeout(() => { $('toast').hidden = true; }, 1850);
  }
  function likeState(btn, g) {
    const saved = mine.saved.includes(g.id);
    btn.dataset.game = g.id;
    btn.setAttribute('aria-pressed', String(saved));
    btn.setAttribute('aria-label', (saved ? '取消收藏' : '收藏') + '《' + g.title + '》');
    btn.title = saved ? '取消收藏' : '收藏';
    btn.onclick = () => {
      mine.saved = saved ? mine.saved.filter(id => id !== g.id) : [g.id, ...mine.saved];
      persist();
      document.querySelectorAll('.like').forEach(el => {
        if (el.dataset.game === g.id) likeState(el, g);
      });
      if (view === 'saved' && !launch) renderGrid();
      notify((saved ? '已取消收藏' : '已加入我的收藏') + (storage ? '' : ' · 仅本次有效'));
    };
  }
  window.addEventListener('storage', ev => {
    if (ev.key && ev.key !== stateKey) return;
    mine = readState();
    if (launch) likeState($('pin'), launch.game);
    else if (all.length) render();
  });

  // Only objects inside the configured catalog's directory are valid targets.
  // A game id in the hash is never treated as a URL.
  function parseCatalog(data, base) {
    if (data?.schema !== 1 || !Array.isArray(data.games)) throw new Error('无法识别游戏清单');
    const seen = new Set();
    const safe = (value, suffix) => {
      if (typeof value !== 'string' || !/^[a-zA-Z0-9_./-]+$/.test(value) ||
          value.split('/').some(p => !p || p === '.' || p === '..') || !suffix.test(value)) throw new Error('资源路径无效');
      const url = new URL(value, base);
      if (url.origin !== base.origin || !url.pathname.startsWith(new URL('.', base).pathname)) throw new Error('资源路径越界');
      return url.href;
    };
    const games = [];
    for (const item of data.games) {
      try {
        if (typeof item?.id !== 'string' || !slug.test(item.id) || seen.has(item.id)) throw new Error('游戏编号无效');
        const required = ['title','genre','description'];
        if (!required.every(k => typeof item[k] === 'string' && item[k].trim())) throw new Error('缺少游戏信息');
        const img = /\.(webp|avif|jpe?g|png)$/i;
        const game = {
          id:item.id, title:item.title.slice(0,50), description:item.description.slice(0,160),
          genre:item.genre.slice(0,12), tags:(Array.isArray(item.tags) ? item.tags.filter(x => typeof x === 'string').slice(0,4) : []),
          controls:Array.isArray(item.controls) ? item.controls.filter(row => Array.isArray(row) && row.length === 2 && row.every(v => typeof v === 'string')) : [],
          entry:safe(item.entry, /\.html?$/i), cover:item.cover && safe(item.cover,img),
          thumb:item.thumb && safe(item.thumb,img), bannerSm:item.bannerSm && safe(item.bannerSm,img),
          banner:item.banner && safe(item.banner,img), preview:item.preview && safe(item.preview,/\.mp4$/i),
          bytes:Number(item.bytes) || 0, featured:item.featured === true, version:String(item.version || '')
        };
        games.push(game);
        seen.add(item.id);
      } catch (err) { console.warn('已跳过一项不完整的游戏信息', err.message); }
    }
    if (!games.length && data.games.length) throw new Error('游戏清单里没有可用的入口');
    return games;
  }
  function artwork(img, src, small, hero=false) {
    if (!src) { img.src = 'cover.svg'; return; }
    img.onerror = () => {
      img.onerror = null;
      img.removeAttribute('srcset');
      img.src = 'cover.svg';
    };
    if (small) {
      img.sizes = hero ? '(max-width:700px) 930px, (max-width:1180px) 1130px, (max-width:1750px) 90vw, 1550px'
                       : '(max-width:700px) 44vw, (max-width:1000px) 30vw, (max-width:1750px) 18vw, 300px';
      img.srcset = small + (hero ? ' 1524w, ' : ' 480w, ') + src + (hero ? ' 2172w' : ' 786w');
    }
    img.src = src;
  }
  function feature(i) {
    if (!features.length) return;
    index = (i + features.length) % features.length;
    const g = features[index];
    const image = new Image();
    image.alt = '';
    image.fetchPriority = 'high';
    artwork(image, g.banner || g.cover, g.bannerSm, true);
    $('stage').classList.toggle('alt', !g.banner);
    $('stage').replaceChildren(image);
    $('feature-name').textContent = g.title;
    $('tags').replaceChildren(...(g.tags.length ? g.tags : [g.genre]).map(t => element('span',t)));
    $('blurb').textContent = g.description;
    $('start').onclick = () => openGame(g);
    $('preview').hidden = !g.preview;
    $('preview').onclick = () => showPreview(g);
    likeState($('keep'), g);
    [...$('dots').children].forEach((el,n) => {
      if (index === n) el.setAttribute('aria-current','true');
      else el.removeAttribute('aria-current');
    });
  }
  function setCarousel() {
    const current = features[index]?.id;
    features = all.filter(g => g.featured);
    if (!features.length && all.length) features = [all[0]];
    selector.hidden = features.length < 2;
    $('dots').replaceChildren(...features.map((g, i) => {
      const b = button('', () => feature(i));
      b.setAttribute('aria-label', '推荐《' + g.title + '》');
      return b;
    }));
    feature(Math.max(0,features.findIndex(g => g.id === current)));
  }
  $('prev').onclick = () => feature(index-1);
  $('next').onclick = () => feature(index+1);
  let touchPos;
  $('hero').addEventListener('touchstart', e => { touchPos = e.touches.length === 1 ? e.touches[0] : null; }, {passive:true});
  $('hero').addEventListener('touchend', e => {
    if (!touchPos) return;
    const dx = e.changedTouches[0].clientX - touchPos.clientX;
    const dy = e.changedTouches[0].clientY - touchPos.clientY;
    if (Math.abs(dx) > 45 && Math.abs(dx) > 1.5*Math.abs(dy)) feature(index - Math.sign(dx));
    touchPos = null;
  }, {passive:true});
  $('hero').onkeydown = e => {
    if (e.key === 'ArrowLeft') feature(index-1);
    if (e.key === 'ArrowRight') feature(index+1);
  };
  function showPreview(g) {
    const video = $('film');
    $('clip-title').textContent = g.title + ' · 实机预览';
    $('video-error').hidden = true;
    video.src = g.preview;
    $('video-dialog').showModal();
    video.play().catch(() => {});
    $('after-video').onclick = () => {
      $('video-dialog').close();
      openGame(g);
    };
  }
  $('film').onerror = () => { if ($('video-dialog').open) $('video-error').hidden = false; };
  $('video-dialog').onclose = () => {
    $('film').pause();
    $('film').removeAttribute('src');
    $('film').load();
  };
  function card(g) {
    const tile = $('card').content.firstElementChild.cloneNode(true);
    tile.dataset.id = g.id;
    const primary = tile.querySelector('.tile-main');
    primary.onclick = () => openGame(g);
    primary.setAttribute('aria-label', '开始游戏《' + g.title + '》');
    artwork(primary.querySelector('img'),g.cover,g.thumb);
    primary.querySelector('strong').textContent = g.title;
    primary.querySelector('.caption').textContent = (g.tags.length ? g.tags.slice(0,2) : [g.genre]).join('  ·  ');
    likeState(tile.querySelector('.save'),g);
    return tile;
  }
  function sources() {
    return view === 'discover' ? all : mine[view].map(gamesById).filter(Boolean);
  }
  function renderGrid() {
    const q = search.value.trim().toLocaleLowerCase();
    const source = sources();
    const genres = [...new Set(source.map(g => g.genre))];
    if (!genres.includes(filter)) filter = '';
    const games = source.filter(g => (!filter || g.genre === filter) && (!q ||
      [g.title,g.genre,g.id,...g.tags].join(' ').toLocaleLowerCase().includes(q)));
    $('section-title').textContent = q ? '搜索结果' : view === 'discover' ? '游戏库' : display[view];
    $('filters').hidden = view === 'recent' || genres.length < 2;
    const active = $('filters').contains(document.activeElement);
    $('filters').replaceChildren(...['', ...genres].map(genre => {
      const b = button(genre || '全部', () => {
        filter = genre;
        renderGrid();
      });
      b.setAttribute('aria-pressed', String(genre === filter));
      if (symbols[genre]) b.prepend(icon(symbols[genre]));
      return b;
    }));
    if (active) $('filters').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
    $('games').replaceChildren(...games.map(card));
    $('clear').hidden = view !== 'recent' || !mine.recent.length;
    $('empty').hidden = Boolean(games.length);
    if (games.length) return;
    const messages = {
      recent:['clock','还没玩过游戏','打开一款游戏，下次就能从这里找到它。'],
      saved:['heart','还没有收藏','点封面右上角的爱心，喜欢的游戏就会收在这里。'],
      discover:['controller','游戏库还没有游戏','请稍后再来。']
    };
    const [name,title,description] = q ? ['search','没有找到相关游戏','换个游戏名或类型试试。'] : messages[view];
    $('empty').querySelector('svg').replaceWith(icon(name));
    $('empty').querySelector('h3').textContent = title;
    $('empty').querySelector('p').textContent = description;
    $('reset').hidden = !q && view === 'discover';
    $('reset').textContent = q ? '清除搜索' : '发现游戏';
  }
  function render() {
    const searching = Boolean(search.value.trim());
    $('shelf').hidden = false;
    $('erase').hidden = !search.value;
    document.querySelector('.search kbd').hidden = searching;
    $('hero').hidden = view !== 'discover' || searching || !features.length;
    if (features.length) likeState($('keep'),features[index]);
    document.title = '闪游岛 · ' + display[view];
    document.querySelectorAll('nav a').forEach(a => {
      if (a.hash === '#' + view) a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    });
    renderGrid();
  }
  function searchNow() {
    if ($('notice').hidden) render();
  }
  $('magnify').onclick = () => search.focus();
  search.oninput = searchNow;
  search.onkeydown = e => {
    if (e.key === 'Escape' && !e.isComposing) {
      e.preventDefault();
      search.value = '';
      searchNow();
      search.blur();
    }
    if (e.key === 'Enter' && !e.isComposing) search.blur();
  };
  $('erase').onclick = () => { search.value = ''; searchNow(); search.focus(); };
  $('reset').onclick = () => {
    if (search.value) { search.value = filter = ''; searchNow(); }
    else location.hash = 'discover';
  };
  window.addEventListener('keydown', e => {
    if (launch || document.querySelector('dialog[open]') || document.activeElement === search || e.metaKey || e.ctrlKey || e.altKey || e.key !== '/') return;
    e.preventDefault(); search.focus();
  });
  document.querySelectorAll('nav a,.brand').forEach(link => {
    link.onclick = () => {
      if (link.hash === '#' + view) {
        filter = search.value = '';
        if (!$('notice').hidden) return;
        if (link.classList.contains('brand')) feature(0);
        render();
        window.scrollTo(0,0);
      }
    };
  });

  function dialog(title, nodes, actions = []) {
    $('panel-title').textContent = title;
    $('details').replaceChildren(...nodes);
    $('decisions').replaceChildren(...actions.map(([text,cb,style]) => button(text, () => {
      $('panel').close();
      if (cb) cb();
    }, style || 'soft')));
    $('panel').showModal();
  }
  const text = t => element('p',t);
  document.querySelectorAll('dialog').forEach(el => {
    el.querySelector('[data-close]').onclick = () => el.close();
    el.onclick = e => {
      if (e.target !== el) return;
      const r = el.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) el.close();
    };
  });
  $('profile').onclick = () => {
    const amount = key => mine[key].filter(gamesById).length;
    dialog('本机玩家',[
      text('你玩过 ' + amount('recent') + ' 款游戏，收藏了 ' + amount('saved') + ' 款。'),
      text(storage ? '收藏和最近玩过的记录仅保存在这个浏览器。清理网站数据会删除这些记录。' : '当前浏览器限制了本机存储，记录仅在本次访问中有效。')
    ], [['最近玩过',() => { location.hash = 'recent'; },'secondary'],['我的收藏',() => { location.hash = 'saved'; }]]);
  };
  $('clear').onclick = () => dialog('清空最近玩过的记录？',[
    text('游戏内的存档、分数和收藏会保留。')
  ],[['取消',null,'secondary'],['清空记录',() => { mine.recent = []; persist(); renderGrid(); }]]);
  $('about').onclick = () => dialog('关于闪游岛',[
    text('闪游岛是一个中文单机游戏站。选好游戏，点开就能玩。键鼠和触屏操作可在游戏上方查看。'),
    text('游戏进度和收藏保存在当前浏览器中。实机预览录自游戏画面。')
  ]);
  $('manual').onclick = () => {
    const game = launch?.game;
    if (!game) return;
    const dl = element('dl');
    game.controls.forEach(([key,move]) => dl.append(element('dt', key),element('dd', move)));
    dialog(game.title + ' · 操作说明', [text(game.description),dl,text('关闭说明后，点击游戏画面继续。')]);
  };
  $('panel').addEventListener('close', () => { launch?.frame?.focus({preventScroll:true}); });
  $('full').hidden = !document.fullscreenEnabled;
  document.onfullscreenchange = () => {
    const expanded = !!document.fullscreenElement;
    $('full').title = expanded ? '退出全屏' : '全屏';
    $('full').setAttribute('aria-label',$('full').title);
    $('full').replaceChildren(icon(expanded ? 'restore' : 'full'));
  };
  $('full').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await $('viewport').requestFullscreen();
      launch?.frame?.focus();
    } catch { notify('无法进入全屏，可以尝试在新标签页打开'); }
  };
  $('shrink').onclick = $('full').onclick;
  async function readObject(url, options={}, controller=new AbortController()) {
    const timer = setTimeout(() => controller.abort(),12000);
    try {
      const response = await fetch(url, {
        credentials:'omit',redirect:'error',signal:controller.signal,...options
      });
      if (options.method === 'HEAD') return response;
      if (response.status === 304) return null;
      if (!response.ok) throw new Error('游戏清单暂不可用');
      return {data:await response.json(), tag:response.headers.get('ETag')};
    } finally { clearTimeout(timer); }
  }
  function unload() {
    if (!launch) return;
    launch.abort.abort();
    clearTimeout(launch.slow);
    launch.frame?.remove();
    launch = null;
    if ($('panel').open) $('panel').close();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    $('player').hidden = true;
    $('home').hidden = false;
  }
  function status(title, body, failed=false) {
    const area = $('loading');
    area.hidden = false;
    area.querySelector('h3').textContent = title;
    area.querySelector('p').textContent = body;
    area.querySelector('.loader').hidden = failed;
    $('again').hidden = !failed;
  }
  async function loadGame(game) {
    unload();
    const run = {game, abort:new AbortController()};
    launch = run;
    $('home').hidden = true;
    $('player').hidden = false;
    $('toast').hidden = true;
    $('playing').textContent = game.title;
    $('standalone').href = game.entry;
    $('full').disabled = true;
    $('again').onclick = () => loadGame(game);
    likeState($('pin'),game);
    document.title = game.title + ' · 闪游岛';
    status('正在加载《' + game.title + '》', game.bytes > 1000000 ? '首次加载约 ' + (game.bytes/1e6).toFixed(1) + ' MB' : '正在连接游戏');
    // Check the entry without downloading the whole game twice.
    try {
      const headers = await readObject(game.entry,{method:'HEAD'},run.abort);
      if (launch !== run) return;
      if (!headers.ok) {
        status('暂时无法打开游戏','游戏入口不可用 (HTTP ' + headers.status + ')，请稍后重试。',true);
        return;
      }
      if (/attachment/i.test(headers.headers.get('Content-Disposition') || '') ||
          !/^text\/html(?:\s*;|$)/i.test(headers.headers.get('Content-Type') || '')) {
        status('游戏文件无法在线运行','当前链接返回了下载文件，请检查游戏域名和网页格式。',true);
        return;
      }
      const frame = document.createElement('iframe');
      run.frame = frame;
      frame.title = game.title;
      frame.allow = 'fullscreen; autoplay; gamepad';
      run.slow = setTimeout(() => {
        if (launch === run) status('游戏还在加载','可以继续等待，或点右上角的箭头在新标签页单独打开。',true);
      }, 45000);
      frame.onload = () => {
        if (launch !== run) return;
        clearTimeout(run.slow);
        $('loading').hidden = true;
        $('full').disabled = false;
        mine.recent = [game.id,...mine.recent.filter(id => id !== game.id)].slice(0,40);
        persist();
        if (!$('panel').open) frame.focus({preventScroll:true});
      };
      frame.src = game.entry;
      $('viewport').append(frame);
    } catch {
      if (launch === run) status('无法连接游戏','请检查网络或游戏域名的访问设置，然后重试。',true);
    }
  }
  function openGame(game) {
    lastFocus = document.activeElement;
    homeY = scrollY;
    history.pushState({fromShelf:true,view},'', '#play/' + game.id);
    loadGame(game);
  }
  function route() {
    const destination = location.hash.slice(1);
    const game = destination.startsWith('play/') && gamesById(destination.slice(5));
    if (game) { loadGame(game); return; }
    const returning = Boolean(launch);
    unload();
    const page = Object.hasOwn(display,destination) ? destination : 'discover';
    if (!returning || view !== page) {
      search.value = filter = '';
      homeY = 0;
    }
    view = page;
    render();
    if (returning) boot();
    window.scrollTo(0,homeY);
    if (returning && lastFocus) {
      const id = lastFocus.closest('.tile')?.dataset.id;
      if (id) lastFocus = document.querySelector('.tile[data-id="' + id + '"] .tile-main');
      lastFocus?.focus({preventScroll:true});
    }
  }
  $('leave').onclick = () => {
    if (history.state?.fromShelf && history.length > 1) history.back();
    else { history.replaceState(null,'','#discover'); route(); }
  };
  history.scrollRestoration = 'manual';
  function canRefresh() {
    return !launch && !document.hidden && !document.querySelector('dialog[open]');
  }
  async function boot(manual=false) {
    if (checking || (all.length && !canRefresh())) return;
    checking = true;
    const initial = !all.length;
    if (initial && (manual || $('notice').hidden || $('retry').hidden)) {
      $('notice').hidden = false;
      $('notice').querySelector('.loader').hidden = false;
      $('notice').querySelector('h3').textContent = '正在打开游戏库';
      $('notice').querySelector('p').textContent = '';
      $('retry').hidden = true;
    }
    try {
      const base = new URL(document.querySelector('[name="game-catalog"]').content, document.baseURI);
      if (base.origin !== location.origin) throw new Error('游戏清单地址无效');
      const result = await readObject(base,{cache:'no-cache'});
      if (!result || (!initial && !canRefresh())) return;
      const tag = result.tag || JSON.stringify(result.data);
      if (!initial && revision === tag) return;
      const updated = parseCatalog(result.data,base);
      const added = updated.filter(g => !gamesById(g.id));
      all = updated;
      revision = tag;
      setCarousel();
      $('notice').hidden = true;
      window.onhashchange = route;
      if (initial) route();
      else {
        render();
        notify(added.length === 1 ? '新上架《' + added[0].title + '》' : '游戏库已更新');
      }
    } catch {
      if (!initial) return;
      $('notice').hidden = false;
      $('notice').querySelector('h3').textContent = '暂时无法打开游戏库';
      $('notice').querySelector('.loader').hidden = true;
      $('notice').querySelector('p').textContent = '请检查网络连接后重试。';
      $('retry').hidden = false;
    } finally {
      checking = false;
      clearTimeout(nextCheck);
      nextCheck = setTimeout(resume,60000);
    }
  }
  const resume = () => { if (canRefresh()) boot(); };
  document.addEventListener('visibilitychange',resume);
  document.querySelectorAll('dialog').forEach(el => el.addEventListener('close',resume));
  window.addEventListener('online',resume);
  $('retry').onclick = () => boot(true);
  boot();
})();
