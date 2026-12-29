'use strict';
(() => {
  const el=id=>document.getElementById(id);
  const input=el('search'), sheet=el('sheet'), results=el('results');
  const repo='https://github.com/jaguarliuu/flash-isle/tree/main/.agents/skills/';
  let items=[], group='全部', ready=false;
  function node(tag,text,cls) {
    const n=document.createElement(tag);
    n.textContent=text;
    if(cls) n.className=cls;
    return n;
  }
  function size(n) {
    return n>=1e6 ? (n/1e6).toFixed(1)+' MB' : Math.ceil(n/1000)+' KB';
  }
  function download(link,item) {
    link.href=item.url;
    link.download=item.url.split('/').pop();
  }
  function card(item,i) {
    const article=el('card').content.firstElementChild.cloneNode(true);
    const find=s=>article.querySelector(s);
    article.style.setProperty('--delay', Math.min(i,7)*36+'ms');
    article.dataset.skill=item.id;
    find('.open').href=find('.install').href='#'+item.id;
    find('h2').textContent=item.title;
    find('small').textContent=item.tools;
    find('p').textContent=item.summary;
    find('.illustration use').setAttribute('href','kits.svg#'+item.icon);
    find('.install').setAttribute('aria-label','安装'+item.title);
    const get=find('.get');
    download(get,item);
    get.title='下载 '+item.title+' ZIP';
    get.setAttribute('aria-label',get.title);
    get.querySelector('span').textContent=size(item.bytes);
    return article;
  }
  function render() {
    if(!ready) return;
    const terms=input.value.toLowerCase().trim().split(/\s+/);
    const visible=items.filter(item=>{
      const content=[item.title,item.tools,item.group,item.summary,item.id,item.example,item.license,item.author].join(' ').toLowerCase();
      return (group==='全部'||group===item.group)&&terms.every(word=>content.includes(word));
    });
    for(const b of el('groups').children)b.setAttribute('aria-pressed',String(b.textContent===group));
    el('total').textContent=visible.length+' 个技能';
    results.replaceChildren(...visible.map(card));
    el('message').hidden=visible.length>0;
    el('reset').hidden=false;
    el('message').querySelector('p').textContent='没有找到匹配的技能，试试“音效”或“Unity”。';
    el('erase').hidden=!input.value;
    document.querySelector('.search kbd').hidden=!!input.value;
  }
  function reset(){
    input.value='';
    group='全部';
    render();
    input.focus();
  }
  input.oninput=render;
  el('erase').onclick=()=>{input.value='';render();input.focus();};
  el('magnify').onclick=()=>input.focus();
  document.addEventListener('keydown',e=>{
    if(e.key==='/'&&!sheet.open&&document.activeElement!==input&&!e.metaKey&&!e.ctrlKey&&!e.altKey){
      e.preventDefault();
      input.focus();
    }
  });
  function copyRow(value,label) {
    const block=node('div','','copy-row');
    const field=node('textarea','');
    field.value=value;
    field.readOnly=true;
    field.rows=label==='复制安装指令'?4:3;
    field.setAttribute('aria-label',label);
    const b=node('button',label,'copy');
    b.onclick=async()=>{
      try {
        await navigator.clipboard.writeText(value);
        el('feedback').textContent=label==='复制安装指令'?'已复制，粘贴到 Codex 中发送即可。':'已复制示例，可在安装后使用。';
      } catch {
        field.focus();
        field.select();
        el('feedback').textContent='已选中文字，请手动复制。';
      }
    };
    block.append(field,b);
    return block;
  }
  function external(text,url){
    const a=node('a',text+' ↗');
    a.href=url;
    a.target='_blank';
    a.rel='noopener noreferrer';
    return a;
  }
  function present(item) {
    const info=el('info');
    info.replaceChildren();
    el('feedback').textContent='';
    el('dialog-title').textContent=item?item.title:'安装指南';
    if(item){
      const name=item.id;
      info.append(node('p',name+'  /  '+item.tools,'slug'),node('p',item.summary),
        node('h3','让 Codex 安装'),
        copyRow('请用 $skill-installer 安装 '+repo+name+' ，保留已有同名技能。','复制安装指令'),
        node('p','把指令粘贴到 Codex，确认来源后安装。若未出现新技能，重启 Codex。','note'),
        node('h3','试用示例'),copyRow('$'+name+' '+item.example,'复制示例'));
      const a=node('a','下载 ZIP · '+size(item.bytes),'primary');
      download(a,item);
      const alternative=node('a','手动安装指南');
      alternative.href='#install';
      const links=node('div','','actions');
      links.append(a,alternative);
      const source=node('div','','byline');
      source.append(node('p',item.author+'  /  '+item.license+'  /  '+item.files+' 个文件'),external('查看文件',repo+name),external('来源与说明',item.source));
      info.append(links,source);
    } else {
      info.append(node('h3','已经克隆了闪游岛？'),
        node('p','直接用 Codex 打开仓库根目录，输入 $ 并选择技能。仓库自带全部开发技能，另含项目专用的 $flash-isle-dev。'),
        node('h3','安装到自己的项目'),
        node('p','1. 下载单个 ZIP 或整包。先检查技能说明和脚本，再把需要的技能文件夹解压到项目的 .agents/skills/ 下。'),
        node('code','你的项目/.agents/skills/game-audio/SKILL.md'),
        node('p','2. 保留技能文件夹里的脚本、参考文件和许可。遇到同名目录，先备份并比较版本，避免覆盖自己的修改。'),
        node('p','3. 用 Codex 打开项目。若技能未出现，重启 Codex。试着发送下面这句话。'),
        copyRow('$game-audio 为捡金币找三个轻快的音效候选，先不修改文件。','复制示例'),
        node('h3','想在多个项目中使用？'),
        node('p','打开单项详情，复制安装指令发给 Codex。安装依赖 GitHub 连接，网络不稳定时可改用 ZIP。技能提供工作流程和工具，Unity、Blender、Python 等运行环境需另外安装。'),
        external('查看 Codex 技能文档','https://developers.openai.com/codex/skills/'));
    }
    if (!sheet.open) sheet.showModal();
    sheet.scrollTop=0;
  }
  function route(){
    if(!ready)return;
    const id=location.hash.slice(1);
    const item=items.find(i=>i.id===id);
    if(id==='install'||item)present(item);
    else if(sheet.open)sheet.close();
  }
  el('dismiss').onclick=()=>sheet.close();
  sheet.addEventListener('click',e=>{
    if(e.target!==sheet)return;
    const box=sheet.getBoundingClientRect();
    if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)sheet.close();
  });
  sheet.addEventListener('close',()=>{
    if(!sheet.open && location.hash)history.replaceState(null,'',location.pathname+location.search);
  });
  window.addEventListener('hashchange',route);
  async function boot(){
    try{
      const r=await fetch('skills/catalog.json',{cache:'no-cache'});
      if(!r.ok)throw Error('catalog');
      const data=await r.json();
      items=data.items;
      for(const asset of [data.bundle,...items]){
        if(!/^skills\/[a-z0-9-]+\.zip$/.test(asset.url))throw Error('archive');
      }
      for(const t of ['全部',...new Set(items.map(x=>x.group))]){
        const b=node('button',t);
        b.onclick=()=>{group=t;render();};
        el('groups').append(b);
      }
      download(el('bundle'),data.bundle);
      el('bundle').querySelector('span').textContent=size(data.bundle.bytes);
      el('bundle').hidden=false;
      el('reset').onclick=reset;
      ready=true;
      render();
      route();
    }catch{
      el('message').querySelector('p').textContent='技能目录暂时无法加载。';
      el('reset').textContent='重新加载';
      el('reset').hidden=false;
      el('reset').onclick=()=>location.reload();
    }
  }
  boot();
})();
