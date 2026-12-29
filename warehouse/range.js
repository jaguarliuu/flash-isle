'use strict';
(()=>{
 const $=id=>document.getElementById(id),doc=document,body=doc.body,canvas=$('game');
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const stat=(id,value)=>{const e=$(id);if(e.textContent!==String(value))e.textContent=value};
 function readLocal(name,init){try{return JSON.parse(localStorage.getItem("stride07_"+name))??init}catch{return init}}
 function save(name,v){try{localStorage.setItem("stride07_"+name,JSON.stringify(v));return true}catch{return false}}
 const touch=matchMedia('(pointer:coarse)').matches, defaults={sensitivity:100,aimSpeed:100,fov:62,fireSide:0,volume:64,quality:1,gentle:matchMedia('(prefers-reduced-motion:reduce)').matches,dim:false,sound:true};
 let opt={...defaults,...readLocal("options",{})},best=readLocal("best",0),raidBest=readLocal("raidBest",0);
 // A stale or partially corrupted preference must never reach the native camera as NaN.
 for(const k of Object.keys(defaults))if(typeof opt[k]!==typeof defaults[k]||
   (typeof opt[k]==='number'&&!Number.isFinite(opt[k])))opt[k]=defaults[k];
 for(const [id,min,max] of [['sensitivity',20,220],['aimSpeed',25,180],['fov',54,82],['volume',0,100]])
   opt[id]=clamp(opt[id],min,max);
 if(![.68,1,1.3].includes(opt.quality))opt.quality=1;
 if(![0,1].includes(opt.fireSide))opt.fireSide=0;
 let selected="mission",damageYaw=0;
 let missionBest=readLocal("missionBest",0),missionTime=readLocal("missionTime",0),interact=false,emp=false;
 let game=null,launching=false,lockAction="",noLock=false,prevPhase=-1,mode="challenge",endHandled=false;
 const phase=['home','ready','playing','pause','result'];
 const st=new Float32Array(109), held=new Set();
 let mouseX=0,mouseY=0,lmb=false,rmb=false,edge=false,reload=false,inspect=false,change=false;
 let touchX=0,touchY=0,stickID=null,lookID=null,lookXY=null,aimTouch=false,duckTouch=false;
 let lastGap=-1,lastCount=-1,prevAction=-1,hidden=false;
 const commands=[
   ['forward','前进','KeyW'],['back','后退','KeyS'],['left','向左移动','KeyA'],['right','向右移动','KeyD'],
   ['run','冲刺','ShiftLeft'],['duck','蹲下','KeyC'],['jump','跳跃','Space'],['reload','换弹','KeyR'],
   ['leftLean','向左探头','KeyZ'],['rightLean','向右探头','KeyX'],['use','操作终端','KeyE'],['pulse','电磁脉冲','KeyQ'],
   ['cycle','切换射击','KeyB'],['inspect','检视枪械','KeyF'],['light','检视灯','KeyL'],['drag','拖动模式射击','KeyJ'],
   ['map','区域地图','KeyM'],['pause','暂停','KeyP']
 ];
 const standard=Object.fromEntries(commands.map(([id,label,code])=>[id,code]));
 const legend=Object.fromEntries(commands.map(([id,label])=>[id,label]));
 const names={Space:'空格',ShiftLeft:'Shift',ShiftRight:'右 Shift',ControlLeft:'Ctrl',ControlRight:'右 Ctrl',
    ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',Minus:'-',Equal:'=',BracketLeft:'[',BracketRight:']',
    Comma:',',Period:'.',Slash:'/',Semicolon:';',Quote:"'",Backslash:'\\'};
 const allowed=k=>typeof k==='string'&&(Object.hasOwn(names,k)||/^(Key[A-Z]|Digit[0-9]|Numpad[0-9])$/.test(k));
 const pretty=code=>names[code]||code.replace(/^Key|^Digit/,'').replace('Numpad','数字 ');
 let binds=readLocal('keys',standard),capture='',swapWith='',actionByKey=new Map(),saved=true;
 if(typeof binds!=='object'||Object.keys(binds).length!==commands.length||
    commands.some(([id])=>!allowed(binds[id]))||new Set(Object.values(binds)).size!==commands.length)binds=standard;
 binds={...binds};
 let jump=false,tiltTouch=0,touchRun=false;
 function key(id){
    if(id==='move')return ['forward','left','back','right'].map(key).join(' ');
    if(id==='lean')return key('leftLean')+' / '+key('rightLean');
    if(id==='fire'||id==='aim')return (id==='fire')!==!!opt.fireSide?'左键':'右键';
    return pretty(binds[id]);
 }
 function refreshBindings(){
    actionByKey=new Map(Object.entries(binds).map(([id,code])=>[code,id]));
    for(const [code,id] of Object.entries({ArrowLeft:'left',ArrowRight:'right',ArrowUp:'forward',ArrowDown:'back',ShiftRight:'run',ControlLeft:'duck'}))
        if(binds[id]===standard[id]&&!actionByKey.has(code))actionByKey.set(code,id);
    for(const el of doc.querySelectorAll('[data-bind]'))el.textContent=key(el.dataset.bind);
    for(const btn of $('bindingGrid').children){
        let id=btn.dataset.action;
        btn.lastChild.textContent=capture===id?'…':key(id);
        btn.setAttribute('aria-pressed',String(capture===id));
        btn.setAttribute('aria-label',legend[id]+' '+key(id));
        btn.classList.toggle('clash',swapWith===id);
    }
    $('swap').hidden=!swapWith;$('cancelKey').hidden=!capture;
    stat('keyStatus',swapWith?key(swapWith)+' 已用于'+legend[swapWith]+'，与'+legend[capture]+'交换？':
        capture?'请按新键来设置「'+legend[capture]+'」　Esc 取消':'选中动作后按新键，Esc 始终可以暂停。');
    if(st[0]===3)inputLegend();
    stat('saved',saved?'自动保存在本机':'本次有效，未能写入本机');
 }
 function finishKey(commit=false){
   if(commit)saved=save('keys',binds);
   capture=swapWith='';refreshBindings();
 }
 function switchPane(keys){
   finishKey();
   $('basicTab').setAttribute('aria-pressed',String(!keys));$('keyTab').setAttribute('aria-pressed',String(keys));
   $('preferences').hidden=keys;$('keyPanel').hidden=!keys;
   stat('defaults',keys?'重置按键':'恢复默认');
   $('config').scrollTop=0;
 }
 function assign(e){
   if(!capture||!$('config').open)return false;
   e.preventDefault();e.stopImmediatePropagation();
   if(e.repeat)return true;
   if(e.code==='Escape'){finishKey();return true}
   if(e.code==='Enter'&&swapWith){$('swap').click();return true}
   if(!allowed(e.code)||e.altKey||e.metaKey||e.ctrlKey&&!e.code.startsWith('Control')||e.shiftKey&&!e.code.startsWith('Shift')){
     swapWith='';refreshBindings();stat('keyStatus','请按一个字母、数字、方向键、空格、Shift 或 Ctrl');return true;
   }
   swapWith=Object.keys(binds).find(id=>id!==capture&&binds[id]===e.code)||'';
   if(swapWith)refreshBindings();
   else {binds[capture]=e.code;finishKey(true)}
   return true;
 }
 function configureKeys(){
   for(const [id,label] of commands){
     const btn=doc.createElement('button');btn.dataset.action=id;btn.id='bind-'+id;
     const name=doc.createElement('span');name.textContent=label;
     btn.append(name,doc.createElement('kbd'));
     btn.onclick=()=>{swapWith='';capture=capture===id?'':id;refreshBindings()};$('bindingGrid').append(btn);
   }
   $('swap').onclick=()=>{
     if(!capture||!swapWith)return;
     const previous=binds[capture];binds[capture]=binds[swapWith];binds[swapWith]=previous;finishKey(true);
   };
   $('cancelKey').onclick=()=>finishKey();
   $('basicTab').onclick=()=>switchPane(false);$('keyTab').onclick=()=>switchPane(true);
   $('applyConfig').onclick=()=>$('config').close();
   $('config').addEventListener('close',()=>finishKey());
   $('lockAgain').onclick=()=>{noLock=false;askLock('resume')};
   refreshBindings();
 }
 // Track physical codes so holding two equivalents survives either one's release.
 function heldAction(action){
   for(const code of held)if(actionByKey.get(code)===action)return true;
   return false;
 }
 const taskCount=flags=>(flags&1)+(flags>>1&1)+(flags>>2&1)+(flags>>3&1);
 let lastFlags=-2;
 function drillHUD(){
    const flags=st[105];
    if(lastFlags===flags)return;
    lastFlags=flags;
    const list=$('steps');
    list.hidden=flags<0||flags===15;
    $('play').classList.toggle('drilling',flags>=0);
    if(flags<0)return;
    let j=0;
    for(const li of list.children)li.classList.toggle('checked',!!(flags&(1<<j++)));
 }
 function movementHUD(){
    drillHUD();
    const lean=st[87],roof=st[88],blocked=st[89];
    const caption=roof?'头顶受限':blocked?'侧面受阻':Math.abs(lean)>.13?(lean<0?'左探头':'右探头'):
       st[85]===0&&st[0]===2?(st[86]>0?'跃起':'下落'):st[51]>.6?'蹲姿':st[95]>.68?'冲刺':'';
    const panel=$('posture');
    panel.hidden=!caption||st[0]!==2;
    if(!panel.hidden){
       panel.classList.toggle('limit',!!(roof||blocked));panel.lastChild.textContent===caption||(panel.lastChild.textContent=caption);
       panel.firstChild.style.transform='rotate('+Math.round(-lean*26)+'deg)';
    }
 }
 const fmt=t=>String(Math.floor(t/60)).padStart(2,0)+':'+String(Math.floor(t%60)).padStart(2,0);
 const num=n=>Math.round(n).toLocaleString('en-US');
 const sortie=()=>st[1]===3,rushing=()=>sortie()&&st[74]===1,defending=()=>st[1]>=2;
 const accuracy=()=>st[5]?Math.round((defending()?st[27]:st[6])/st[5]*100)+'%':'—';
 const isPlaying=()=>st[0]===1||st[0]===2;
 function hudAnim(id,from,to,duration,offset=-12){
   const el=$(id);for(const a of el.getAnimations())a.cancel();
   el.animate([{opacity:0,translate:'0 4px'},{opacity:1,offset:from,translate:'0 0'},{opacity:1,offset:to},{opacity:0,translate:'0 '+offset+'px'}],{duration,easing:'ease-out'});
 }
 function show(id,message,duration=1450){
   stat(id,message);hudAnim(id,.04,.67,duration);
 }
 function hudCue(id,a,b,c){
   sound07.fx(id,a,b,c);
   if(id===6||id===18||id===19){
     const crit=b>0;
     $('hitmark').classList.toggle("crit",crit);
     $('hitmark').classList.toggle("down",id===19);$('floatHit').classList.toggle("down",id===19);
     $('floatHit').classList.toggle("crit",crit);
     $('floatHit').innerHTML='+'+Math.round(a)+(id===19?'<small>击落</small>':crit?(id===18?'<small>核心</small>':'<small>靶心</small>'):'');
     hudAnim('hitmark',.02,.55,204,0);hudAnim('floatHit',.06,.43,620,-18);
   }
   if(id===36){
     if(b===15)show('round','四项完成　/　可以继续练习',2250);
     else show('notice',({1:'跳栏',2:'蹲行',4:'探头命中',8:'冲刺射击'})[a]+'　·　完成',1050);
   }
   if(id===4)show('round',mode==='drill'?'左侧跳栏　/　右侧蹲行':sortie()?['配电厅　/　清除守卫','进入七号仓库','前往北码头'][st[61]]:mode==='defend'?'第一波  /  侦察机':mode==='practice'?'自由练习  ·  不限时':'第一轮  /  固定靶',1700);
   if(id===12)show('round',a===1?'第二轮  /  移动靶':'第三轮  /  限时移动靶',1870);
   if(id===13)show('notice',a?'全自动':'单发');
   if(id===15)show('notice','漏靶  ·  连击中断',800);
   if(id===22){
     stat('hurt','护盾 −'+a);
     $('edgeBurn').style.setProperty('--side',b>.2?'36%':b<-.2?'64%':'50%');
     hudAnim('edgeBurn',.03,.13,opt.gentle?175:330,0);hudAnim('hurt',.02,.53,690,-8);
   }
   if(id===23)show('round',a===1?'第二波  /  快攻机':'第三波  /  重装编队',1500);
   if(id===24&&a===2&&!sortie())show('round','重装机接近',1370);
   if(id===25)show('round','区域安全'+(b?'  ·  护盾 +'+b:''),1850);
   if(id===30){
     damageYaw=a;showDirection();hudAnim('direction',.01,.72,850,0);
   }
   if(id===26)missionCue(a,b);
   if(id===28)show('notice','记录器 '+c+'/3　·　+'+b+' 分'+(a?'　·　护盾 +'+a:'')+(rushing()?'　·　+'+st[75]+' 秒':''),1960);
   if(id===29){
     show('notice',a===1?'脉冲释放　·　机群停机':a<0?'脉冲充能中':'附近没有威胁',1050);
     if(a===1&&!opt.gentle&&!opt.dim)hudAnim('ping',.16,.3,410,0);
   }
   if(id===2)reset();
 }
 function resolution(){
    const q=clamp(Number(opt.quality)||1,.6,1.35);
    const scale=Math.min(1.2,1920/Math.max(innerWidth,innerHeight),devicePixelRatio)*q;
    const w=Math.max(2,Math.round(canvas.clientWidth*scale/2)*2);
    const h=Math.max(2,Math.round(canvas.clientHeight*scale/2)*2);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 }
 function options(){
   for(const name of ['sensitivity','aimSpeed','fov','fireSide','volume','quality','gentle','dim']){
      const item=$(name);
      if(item.type==='checkbox')item.checked=opt[name];else item.value=opt[name];
   }
   stat('aimVal',opt.aimSpeed+'%');stat('fovVal',opt.fov+'°');
   stat('sensitivityVal',opt.sensitivity+'%');stat('volumeVal',opt.volume+'%');
   const on=opt.sound&&opt.volume>0;
   $('sound').querySelector('use').setAttribute('href',on?'#audio':'#mute');
   $('sound').title=on?'静音':'开启声音';$('sound').setAttribute('aria-label',$('sound').title);
   sound07.set(on,opt.volume/100);
   saved=save('options',opt);refreshBindings();
   resolution();
 }
 function contract(timed){
   selected=timed?'rush':'mission';
   $('normal').setAttribute('aria-pressed',String(!timed));$('timed').setAttribute('aria-pressed',String(timed));
   $('briefNormal').hidden=timed;$('briefRush').hidden=!timed;
   $('mission').firstChild.textContent=timed?'开始突围 ':'开始行动 ';
   missionBest=readLocal(selected+'Best',0);missionTime=readLocal(selected+'Time',0);record();
 }
 function showDirection(){
   $('direction').style.transform='rotate('+(damageYaw-st[25])+'deg)';
 }
 function record(){
   stat('missionBest',missionBest?num(missionBest):'—');
   stat('missionTime',missionTime?fmt(missionTime):'—');
   stat('best',best?num(best):'—');
   stat('raidBest',raidBest?num(raidBest):'—');
 }
 function reset(){
   held.clear();mouseX=mouseY=0;touchX=touchY=0;jump=touchRun=false;tiltTouch=0;
   if(touch)for(const id of ['touchLeft','touchRight'])$(id).setAttribute('aria-pressed','false');
   interact=emp=edge=reload=inspect=change=lmb=rmb=aimTouch=duckTouch=false;
   if(touch){stat('touchCrouch','下蹲');$('touchCrouch').setAttribute('aria-pressed','false')}
   stickID=lookID=lookXY=null;
   $('stick').firstChild.style.transform='';
   for(const n of document.querySelectorAll('#touch .held'))n.classList.remove('held');
 }
 function read(heap,i){
    const right=heldAction('right'),left=heldAction('left'),fw=heldAction('forward'),back=heldAction('back');
    heap[i]=clamp(right-left+touchX,-1,1);heap[i+1]=clamp(fw-back+touchY,-1,1);
    heap[i+2]=mouseX;heap[i+3]=mouseY;
    heap[i+4]=+(lmb||noLock&&!touch&&heldAction('drag'));heap[i+5]=+(rmb||aimTouch);
    heap[i+6]=+(heldAction('run')||touchRun);heap[i+7]=+reload;
    heap[i+8]=+inspect;heap[i+9]=+edge;heap[i+10]=+change;heap[i+11]=+opt.gentle;heap[i+12]=+opt.dim;
    heap[i+13]=opt.sensitivity/100;heap[i+14]=+(heldAction('duck')||duckTouch);
    heap[i+15]=+(heldAction('use')||interact);heap[i+16]=+emp;emp=false;
    heap[i+17]=+jump;jump=false;
    heap[i+18]=clamp(heldAction('rightLean')-heldAction('leftLean')+tiltTouch,-1,1);
    heap[i+19]=opt.fov;heap[i+20]=opt.aimSpeed/100;
    mouseX=mouseY=0;edge=reload=inspect=change=false;
 }
 function command(cmd){
   if(!game)return;
   game.SendMessage("Range","Command",cmd);
 }
 function finish(){
   if(endHandled)return;
   endHandled=true;
   $('checkpoint').hidden=true;$('again').className='primary';$('again').firstChild.textContent='再来一局 ';
   if(sortie()){missionResult();return}
   const [,,,,,shots,hits,bulls,score,,combo]=st;
   const defense=defending(),ok=hits>=st[18],high=score>(defense?raidBest:best);
   stat("verdict",defense?(ok?'仓库守住了':'护盾耗尽'):(ok?'挑战成功':'时间到'));
   $('scoreResult').firstChild.textContent=num(score);
   stat('recordTag',high?'刷新本机最佳':'');
   if(high){if(defense){raidBest=score;save('raidBest',raidBest)}else{best=score;save('best',best)}record()}
   const data=[[defense?'击落':'击倒',hits+' / '+st[18]],['命中率',accuracy()],[defense?'命中核心':'靶心',bulls],['最高连击',combo],['用时',st[2].toFixed(1)+'s']];
   $('metrics').innerHTML=data.map(([n,v])=>'<div><span>'+n+'</span><b>'+v+'</b></div>').join('');
   if(defense){
      stat('recap',ok?'击退全部三波进攻，剩余护盾奖励 +'+st[26]*10+' 分。':('第 '+(1+st[11])+' 波防卫失败。'+(shots>0&&st[27]/shots<.26?'试试短点射，瞄准靶机中央发光的核心。':'红光锁定时，向左或向右横移避开来弹。')));
      return;
   }
   stat('recap',ok?'提前完成，时间奖励 +'+Math.ceil((st[17]-st[2])*50)+' 分。':'还差 '+Math.max(0,st[18]-hits)+' 个靶。'+(shots>hits*2?'试试按 '+key('cycle')+' 切到单发，稳住准星再开火。':st[20]?'优先打掉上方亮红灯的靶子。':'击中靶心可以获得更高分。'));
 }
 function inputLegend(){
   stat('currentInput',touch?'触控模式':noLock?'左键拖动　·　'+key('drag')+' 射击　·　'+key('jump')+' 跳跃':'锁定鼠标　·　'+key('fire')+'射击　·　'+key('jump')+' 跳跃');
 }
 function phaseChanged(n){
   body.dataset.phase=phase[n];prevPhase=n;
   if(n===4)finish();
   if(n===1){endHandled=false;lastCount=-1;for(const a of $('play').getAnimations({subtree:true}))a.cancel()}
   $('intel').hidden=true;$('play').classList.toggle('mission',sortie());$('ops').hidden=!sortie();
   if(!sortie())$('touchEMP').hidden=$('touchUse').hidden=true;
   sound07.scene?.(n,sortie()?st[52]:-1);
   $('play').classList.toggle('defending',defending());$('battle').hidden=!defending();
   if(n===3){
     inputLegend();
     $('lockAgain').hidden=touch||!noLock;
   }
   if(n===3)stat('pauseSummary',sortie()?brief():defending()?'仓库防卫　·　击落 '+st[6]+' / '+st[18]+'　·　护盾 '+st[26]:(mode==='drill'?'动作练习　'+taskCount(st[105])+' / 4':mode==='practice'?'自由练习':'挑战剩余 '+fmt(Math.ceil(st[17]-st[2])))+'　·　击倒 '+st[6]+'　·　命中率 '+accuracy());
   if(n===4)stat('time',fmt(defending()?st[2]:Math.ceil(st[17]-st[2])));
   if(n===0||n>=3){
     reset();
     if(doc.pointerLockElement===canvas)doc.exitPointerLock();
   }
   $('pauseMenu').hidden=n!==3;$('result').hidden=n!==4;
   $('atlas').hidden=n!==3||!defending();
   if(!$('atlas').hidden)drawPlan();
   $('ready').hidden=n!==1;$('tips').hidden=touch;$('dragMode').hidden=touch||!noLock;
   if(n===2 && noLock&&!touch)show('notice','左键拖动  ·  '+key('drag')+' 射击  ·  '+key('jump')+' 跳跃',3800);
   else if(n===2&&mode==='drill'&&st[2]<.15)show('notice',touch?'左摇杆推到底冲刺　·　点按切换蹲姿':'按住 '+key('run')+' 和 '+key('forward')+' 冲刺　·　压低枪口后开火',3700);
 }
 const footprints=[[-0.24,17.51,0.5,0.56,0,2],[-0.24,18.17,0.5,0.56,0,2],[-0.61,32.66,1.96,0.38,-9,1],[-1.24,24.71,1.96,0.38,-4,1],[-1.93,-8.11,1.96,0.38,-4,1],[-11.09,-27.13,1.79,0.38,19,1],[-11.09,17.84,8.49,0.65,0,2],[-11.38,-41.97,6.84,0.41,0,2],[-11.61,47.92,6.12,2.49,-90,2],[-11.93,-17.07,6.08,0.87,0,2],[-11.93,17.07,6.08,0.87,0,2],[-12.05,22.1,6.12,2.49,-90,2],[-13.16,35.01,6.12,2.49,-90,2],[-13.34,-21.36,1.69,1.79,0,2],[-13.34,-24.51,1.69,1.79,0,2],[-13.34,-30.06,1.69,1.79,0,2],[-13.34,-33.77,1.69,1.79,0,2],[-13.34,-39.06,1.69,1.79,0,2],[-13.41,-9.44,0.12,7.05,0,2],[-13.41,9.44,0.12,7.05,0,2],[-13.94,28.56,6.12,2.49,-90,2],[-13.94,41.47,6.12,2.49,-90,2],[-14.5,0,0.5,40,0,2],[-14.71,-30,0.35,24.35,0,2],[-15.66,18.05,1.13,0.86,0,2],[-16.26,36,0.49,36.75,0,2],[-2.06,-31.4,1.96,0.38,7,1],[-2.35,3.33,1.96,0.38,7,1],[-2.47,-29.39,1.29,2.29,0,2],[-3.36,-17.54,0.5,0.56,0,2],[-3.36,-18.2,0.5,0.56,0,2],[-3.6,53,29,0.57,0,2],[-3.77,-3.01,1.61,3.41,0,2],[-4.24,-34.2,1.86,1.13,11,1],[-4.31,-26.12,1.72,1.04,0,1],[-4.32,-36.47,1.93,0.32,8,1],[-4.53,-20.06,1.31,0.93,0,2],[-5.08,-6.8,1.82,1.1,9,1],[-5.17,7.78,2.1,1.9,0,1],[-5.29,1.05,1.79,1.09,9,1],[-5.86,23.73,1.96,0.38,4,1],[-5.94,-13.31,5.1,1.78,-180,2],[-5.94,4.56,2.6,1.9,12,2],[-6.06,-22.46,1.29,1.41,0,2],[-6.06,-36.64,1.29,1.41,0,2],[-6.38,32.15,1.96,0.38,12,1],[-6.75,-1,0.6,0.75,0,2],[-6.75,-10,0.6,0.75,0,2],[-6.75,8,0.6,0.75,0,2],[-6.79,11.39,1.73,1.05,-6,1],[-6.96,17.51,0.5,0.56,0,2],[-6.96,18.17,0.5,0.56,0,2],[-7.15,-18.18,0.6,0.59,0,2],[-7.15,-22.91,0.6,0.59,0,2],[-7.15,-27.64,0.6,0.59,0,2],[-7.15,-32.37,0.6,0.59,0,2],[-7.15,-37.1,0.6,0.59,0,2],[-7.15,-41.83,0.6,0.59,0,2],[-7.38,26.92,1.93,0.32,90,1],[-8,-18.24,0.34,1.48,0,2],[-8,-18.92,0.59,0.23,0,2],[-8,-22.34,0.59,0.23,0,2],[-8,-25.23,0.34,5.9,0,2],[-8,-28.12,0.59,0.23,0,2],[-8,-31.93,0.59,0.23,0,2],[-8,-34.83,0.34,5.91,0,2],[-8,-37.72,0.59,0.23,0,2],[-8,-41.17,0.59,0.23,0,2],[-8,-41.56,0.34,0.89,0,2],[-8.72,34.47,1.78,1.08,9,1],[-8.99,-34.74,1.4,1.59,0,2],[-9.01,-24.39,1.44,2.02,0,2],[-9.08,25.6,1.83,1.11,13,1],[-9.29,-17.87,12.09,0.65,0,2],[-9.33,-9.44,0.12,7.05,0,2],[-9.33,9.44,0.12,7.05,0,2],[0,-41.69,7,0.42,0,2],[0,-42,16,0.46,0,2],[0.32,-23.24,1.94,0.38,5,1],[0.57,7.81,1.85,0.38,-10,1],[1.42,14.47,1.77,1.07,-1,1],[1.87,-5.52,1.96,0.38,7,1],[1.96,34.81,1.82,1.1,-6,1],[11.17,-32.29,1.66,0.38,-19,1],[11.17,2.77,1.96,0.38,-7,1],[11.38,-41.97,6.84,0.41,0,2],[11.93,-17.07,6.08,0.87,0,2],[11.93,17.07,6.08,0.87,0,2],[13.47,-2.1,1.25,1.74,0,2],[13.47,-4.33,1.25,1.74,0,2],[13.47,-6.56,1.25,1.74,0,2],[13.47,2.1,1.25,1.74,0,2],[13.47,4.33,1.25,1.74,0,2],[13.47,6.56,1.25,1.74,0,2],[13.57,-21.77,1.25,1.74,0,2],[13.57,-24.62,1.25,1.74,0,2],[13.57,-27.47,1.25,1.74,0,2],[13.57,-30.32,1.25,1.74,0,2],[13.57,-33.18,1.25,1.74,0,2],[13.57,-36.03,1.25,1.74,0,2],[13.57,-38.88,1.25,1.74,0,2],[13.95,-9.52,1.04,0.26,0,2],[13.95,9.52,1.04,0.26,0,2],[14.5,0,0.5,40,0,2],[14.71,-30,0.35,24.35,0,2],[2.08,26.43,1.92,1.17,-8,1],[2.21,-32.16,1.96,0.38,-9,1],[2.35,10.58,1.31,0.93,0,2],[2.47,-29.39,1.29,2.29,0,2],[3.36,-17.54,0.5,0.56,0,2],[3.36,-18.2,0.5,0.56,0,2],[3.37,-36.85,0.2,1.09,-7,1],[3.77,-1.84,1.61,3.41,0,2],[4.32,1.41,1.78,1.08,-7,1],[4.41,47.92,6.12,2.49,90,2],[4.45,-34.08,1.74,1.05,-7,1],[4.68,-20.89,1.93,1.17,-11,1],[4.85,22.1,6.12,2.49,90,2],[4.94,-7.7,1.76,1.07,-9,1],[5.17,7.78,2.1,1.9,0,1],[5.23,-36.63,0.2,1.09,-7,1],[5.94,-13.31,5.1,1.78,-180,2],[5.94,4.56,2.6,1.9,-12,2],[5.96,35.01,6.12,2.49,90,2],[6.06,-22.46,1.29,1.41,0,2],[6.06,-36.64,1.29,1.41,0,2],[6.17,-2.94,1.93,0.32,90,1],[6.74,28.56,6.12,2.49,90,2],[6.74,41.47,6.12,2.49,90,2],[6.75,-1,0.6,0.75,0,2],[6.75,-10,0.6,0.75,0,2],[6.75,8,0.6,0.75,0,2],[7.15,-18.18,0.6,0.59,0,2],[7.15,-22.91,0.6,0.59,0,2],[7.15,-27.64,0.6,0.59,0,2],[7.15,-32.37,0.6,0.59,0,2],[7.15,-37.1,0.6,0.59,0,2],[7.15,-41.83,0.6,0.59,0,2],[7.49,17.84,15.69,0.65,0,2],[8,-18.24,0.34,1.48,0,2],[8,-18.92,0.59,0.23,0,2],[8,-22.34,0.59,0.23,0,2],[8,-25.23,0.34,5.9,0,2],[8,-28.12,0.59,0.23,0,2],[8,-31.93,0.59,0.23,0,2],[8,-34.83,0.34,5.91,0,2],[8,-37.72,0.59,0.23,0,2],[8,-41.17,0.59,0.23,0,2],[8,-41.56,0.34,0.89,0,2],[8.16,-3.09,0.33,2.13,0,2],[8.16,-8.68,0.33,1.69,0,2],[8.16,0,0.37,4.12,0,1],[8.16,3.09,0.33,2.13,0,2],[8.16,8.68,0.33,1.69,0,2],[8.82,0,0.94,3.97,0,1],[8.88,-9.52,1.81,0.26,0,2],[8.88,9.52,1.81,0.26,0,2],[9.03,-25.24,1.25,1.74,0,2],[9.03,-34.93,1.25,1.74,0,2],[9.06,36,0.49,36.75,0,2],[9.29,-17.87,12.09,0.65,0,2]];
 function drawPlan(){
   const x=st[23],z=st[24],yaw=st[25];
   const room=sortie()?(z<-17.87?0:z>17.84?2:1):1;
   const [left,top,width,height]=[[-16,-16,32,27],[-18,19.5,36,39],[-21.6,54,36,38]][room];
   const color='#ffb15d',mint='#74f1df',paper='#d6e5ee';
   stat('chartName','ABC'[room]+'   /   '+zoneName(room));
   const gate=room===0?st[65]:st[66];
   stat('gateKey',!sortie()?'防卫区域':room===2?(st[52]===10?'进入接应区':'接应区'):(gate>.8?'北闸已开启':'北闸未开启'));
   function box(cx,cz,w,d,a,fill,opacity=1){
     return '<rect transform="translate('+cx+' '+(-cz)+') rotate('+a+')" x="'+(-w/2)+'" y="'+(-d/2)+'" width="'+w+'" height="'+d+'" fill="'+fill+'" opacity="'+opacity+'"/>';
   }
   function label(tx,tz,name,c=paper){
     return '<text x="'+tx+'" y="'+(-tz)+'" font-size="'+(room===0?1.22:1.36)+'" fill="'+c+'">'+name+'</text>';
   }
   function gateMark(cx,cz,raised){
     return '<path stroke="'+(raised?mint:color)+'" stroke-width=".34" d="M'+(cx-3.18)+' '+(-cz)+'h6.36"'+(raised?' stroke-dasharray=".5 .48"':'')+'/>';
   }
   let shapes='';
   if(room===0){
     shapes+=box(-11.34,-30,6.44,24,0,color,.11)+box(11.34,-30,6.44,24,0,'#31cef4',.12);
   }
   if(room===1){
     shapes+=box(11.17,0,6.3,18.89,0,'#31cef4',.14)+box(-11.37,0,4.17,25.58,0,color,.18);
     for(const j of [-1,1])for(let n=0;n<3;n++){
       const v=j*(11-1.54*n);
       shapes+='<path d="M-12.75 '+v+'l1.38 '+(-j*.74)+' 1.38 '+(j*.74)+'" stroke="'+color+'" stroke-width=".22" />';
     }
   }
   for(const [px,pz,w,d,a,k] of footprints){
     if(pz+Math.max(w,d)/2<top-height||pz-Math.max(w,d)/2>top)continue;
     shapes+=box(px,pz,w,d,a,k>1?'#517080':'#939fa5');
   }
   if(room===0){
     shapes+=gateMark(0,-17.87,gate>.8)+label(-11.3,-34,'泵房',color)+label(11.3,-34,'变电间','#86ddf5')+
       label(-4.54,-21.33,'电源',color)+label(0,-29.34,'配电厅');
   }else if(room===1){
     shapes+=gateMark(0,-17.87,st[65]>.8)+gateMark(-3.6,17.84,gate>.8)+label(-11.37,.69,'检修平台',color)+
       label(-11.37,-1.27,'↔ 下穿')+label(11.33,-3.15,'调度室','#86ddf5')+label(0,-10.46,'主通道');
     if(sortie())shapes+=label(2.5,11.55,'数据站',color);
   }else{
     shapes+=gateMark(-3.6,17.84,st[66]>.8)+'<circle cx="-3.6" cy="-45" r="3.28" stroke="'+color+'" stroke-width=".22" fill="#ffae5314"/>';
     shapes+=label(-3.6,44.52,'接应区',color)+label(-3.6,28.18,'北码头');
   }
   const player='<g transform="translate('+x+' '+(-z)+') rotate('+yaw+')">'+
     '<path d="M0 0L-2.8 -4Q0 -5.6 2.8 -4Z" fill="'+mint+'" opacity=".24"/>'+
     '<path d="M0 -1.28L.84 .82L0 .48L-.84 .82Z" stroke="#062328" stroke-width=".18" fill="'+mint+'"/></g>';
   $('chart').innerHTML='<svg viewBox="'+[left,-top,width,height].join(' ')+'" role="img" aria-label="青色箭头标记当前位置和朝向">'+shapes+player+'</svg>';
 }
 const marks=Array.from($('airMarks').children);
 const tactics=['','巡逻','查探','追击','包抄','压制','搜索','重装'];
 function zoneName(stage){
   const x=st[23],z=st[24];
   if(z<-18&&x<-8)return '冷却泵房';
   if(z<-18&&x>8)return '变电间';
   if(z>-14&&z<14&&x<-9)return st[79]>.33?'检修平台':Math.abs(z)<3?'平台下方':'西侧通道';
   if(Math.abs(z)<9.5&&x>8)return '调度室';
   return route[stage];
 }
 function raidHUD(){
   const hp=st[26],max=st[29];
   stat('hp',hp);$('hpBar').style.width=(hp/max*100)+'%';
   $('battle').classList.toggle('low',hp<=max*.30);
   let urgent=false,salvo=false,flanker=false,blocked=0,live=0;
   for(let j=0;j<marks.length;j++){
      const el=marks[j],q=32+6*j,x=st[q],y=st[q+1],ratio=st[q+2],charge=st[q+3],kind=st[q+4],off=st[q+5];
      if(ratio>0)live++;
      if(off===9&&ratio>0)blocked++;
      el.hidden=ratio<=0||off===9;
      if(el.hidden)continue;
      const locked=charge>.48,order=st[76+j];
      flanker||=order===4;
      el.className=[kind===2?'boss':'',off?'off':'',locked?'attack':charge>0?'firing':charge<0?'jammed':''].join(' ');
      el.style.left=(Math.abs(off)===1?(off<0?2:98):clamp(x*100,3,97))+'%';
      el.style.top=(Math.abs(off)===1?43+6*j:off===2?11:off===-2?95:clamp(y*100,Math.abs(x-.5)<.072?15:9,97))+'%';
      el.lastChild.style.transform='scaleX('+ratio+')';
      const label=off?(off===-1?'‹':off===1?'›':off===2?'⌃':'⌄'):charge<0?'停机':kind===2&&sortie()&&charge>0?(locked?'齐射锁定':'三发蓄力'):locked?'锁定':charge>0?'蓄力':kind===2?(sortie()?'重装机  /  H-07':'重装机'):tactics[order]||'';
      if(el.firstChild.textContent!==label)el.firstChild.textContent=label;
      urgent||=locked;
      salvo||=sortie()&&kind===2&&charge>0;
   }
   const gap=st[28];
   const safe=blocked>0&&blocked===live&&st[51]>.9;
   const sector=st[84]===2?'身后':st[84]===1?'右侧':st[84]===-1?'左侧':'';
   const intel=$('intel');intel.hidden=!live||st[0]!==2||st[50]>0;
   if(!intel.hidden){
      const contact=st[83]===3?(flanker?'遭遇包抄':'已被发现'):st[83]===2?'敌机失去目标':st[83]===1?'正在搜索':'机群巡逻';
      stat('contact',contact+(st[51]>.8?'　·　静步':''));
      const tone=st[83]===3?'hot':st[83]?'warn':'';
      if(intel.className!==tone)intel.className=tone;
   }
   $('danger').classList.toggle('calm',gap>0||safe);
   stat('danger',st[50]>0?'':safe?(st[83]?'已隐蔽　·　注意侧翼':'已隐蔽　·　观察通道'):gap?'准备下一波  ·  '+Math.ceil(gap)+' 秒':salvo?'三发齐射　·　躲进掩体':sector?sector+(urgent?'锁定　·　立即躲避':'有敌机　·　注意包抄'):urgent?sortie()&&st[59]<=0?(touch?'已锁定　·　脉冲解围':'已锁定　·　横移或按 '+key('pulse')):'已被锁定  ·  横移躲避':'');
 }
 const route=['配电厅','七号仓库','北码头'];
 const task=['清除守卫','恢复供电','进入仓库','清除守卫','提取数据','守住数据站','前往北码头','清理码头','接近停机坪','击退重装编队','进入接应区','撤离完成'];
 const sector=p=>p<2?0:p<6?1:2;
 function missionCue(step,recovery){
   const txt=['','区域安全　·　恢复供电','供电恢复','七号仓库　/　清除守卫','区域安全　·　前往数据站',
       '转身防守　·　留意两翼','数据已到手','北码头　/　清理空域','前往接应区','警告　·　重装编队','接应机进场','撤离完成'][step];
   if(txt)show('round',txt,step===5?2700:1860);
   if(step===2||step===6)show('notice',(rushing()?'通道已开启':'已保存检查点')+(recovery?'　·　护盾 +'+recovery:''),2600);
 }
 function missionResult(){
   const ok=st[52]===11,cp=!ok&&st[61]>0,score=st[8],elapsed=st[2];
   const assisted=st[62]>0;
   const timeout=rushing()&&!ok&&elapsed>=st[17];
   stat('verdict',ok?(rushing()?'突围成功':'撤离成功'):timeout?'错过接应':'护盾耗尽');
   $('scoreResult').firstChild.textContent=num(score);
   const eligible=ok&&!assisted;
   const high=eligible&&score>missionBest,fast=eligible&&(!missionTime||elapsed<missionTime);
   if(high){missionBest=score;save(selected+'Best',score)}
   if(fast){missionTime=elapsed;save(selected+'Time',elapsed)}
   stat('recordTag',assisted?'检查点重试 ×'+st[62]:high?'刷新本机最佳':fast?'最快撤离':'');
   record();
   const metrics=[['击落',st[6]+' / '+st[18]],['命中率',accuracy()],['记录器',st[63]+' / 3'],['剩余护盾',st[26]],['用时',fmt(elapsed)]];
   $('metrics').innerHTML=metrics.map(([n,v])=>'<div><span>'+n+'</span><b>'+v+'</b></div>').join('');
   stat('recap',ok?'护盾奖励 +'+num(st[26]*10)+'　·　速度奖励 +'+num(st[70])+(assisted?'　·　重试局不计纪录':st[63]===3?'　·　记录器全部回收':''):
      timeout?'倒计时已结束。靠近橙色记录器，每个可争取 '+st[75]+' 秒。':route[sector(st[52])]+'行动中断。'+(st[52]===5?'启动数据站后立即转身，防备回袭。':st[52]===9?'重装机会三发齐射。等侧翼出现再用脉冲，换弹时躲在挡板后。':'瞄准发光核心，'+(touch?'点脉冲':'按 '+key('pulse'))+' 暂时瘫痪机群。'));
   if(cp){$('checkpoint').hidden=false;stat('checkpoint','从'+route[st[61]]+'重试');$('again').className='secondary'}
   $('again').firstChild.textContent=cp?'重新开始 ':'再来一局 ';
 }
 function brief(){
   const step=st[52];
   const d=sector(step);
   return (rushing()?'剩余 '+fmt(Math.ceil(st[17]-st[2]))+'　·　':'')+route[d]+'　·　'+task[step]+'　·　击落 '+st[6]+' / '+st[18]+'　·　护盾 '+st[26];
 }
 function missionHud(){
   const step=st[52],stage=sector(step),sync=step===5,landing=step===10,consoleStep=step===1||step===4;
   const active=[0,3,5,7,9].includes(step);
   const left=Math.max(0,st[31]-st[30]),within=st[54]===1,reached=landing&&st[67]>=1;
   const prompt=consoleStep&&st[54]>0;
   stat('waveName',zoneName(stage));stat('wave','0'+(stage+1)+' / 03');
   stat('hits',landing&&within?(reached?'保持位置':'等待接应机'):sync&&st[68]<1?'数据传输':task[step]);
   stat('quota',sync&&st[68]<1?Math.floor(st[68]*100)+'%':active?st[30]+' / '+st[31]:st[64]&&st[57]>2?Math.round(st[57])+' m':'');
   if(sync&&st[68]>=1&&left>0)stat('hits','清理残余机群');
   $('track').hidden=!active&&!landing;
   $('track').firstChild.style.width=100*(sync&&st[68]<1?st[68]:landing?reached?st[53]:st[67]:st[31]?st[30]/st[31]:0)+'%';
   const dot=$('bearing'),off=st[58],locate=st[64]===2;
   dot.hidden=!st[64]||prompt||landing&&within||st[0]!==2||locate&&st[51]>.9;
   if(!dot.hidden){
      dot.className=(off?'edge ':'')+(locate?'seek':landing?'extract':'');
      dot.style.left=(Math.abs(off)===1?(off<0?9:91):clamp(100*st[55],10,90))+'%';
      dot.style.top=(Math.abs(off)===1?60:off===2?28:off===-2?73:clamp(100*st[56]-7,27,73))+'%';
      const glyph=off===-1?'‹':off===1?'›':off===2?'⌃':off===-2?'⌄':locate?'!':landing?'H':consoleStep?(touch?'!':key('use')):'';
      dot.firstChild.textContent=glyph;
      dot.lastChild.textContent=(locate?'搜索通道':consoleStep?(step===1?'电源':'数据站'):landing||step===8?'接应区':'闸门')+'  '+Math.max(1,Math.round(st[57]))+' m';
   }
   const kit=$('salvage');kit.hidden=!st[71]||prompt||st[0]!==2;
   if(!kit.hidden){
     kit.style.left=100*st[72]+'%';kit.style.top=(100*st[73]-4)+'%';
     kit.lastChild.textContent='记录器  '+Math.ceil(st[71])+' m';
   }
   const use=$('use');
   use.hidden=st[0]!==2||(!prompt&&!(landing&&within));
   if(!use.hidden){
      use.firstChild.textContent=landing?(reached?'正在撤离，留在圈内':'等待接应机抵达'):st[54]===2?'转向控制台':st[12]===2?'换弹后操作':(touch?'按住「操作」':'按住 '+key('use'))+'　'+task[step];
      use.lastChild.firstChild.style.width=100*(landing&&!reached?st[67]:st[53])+'%';
      use.lastChild.hidden=st[54]===2;
   }
   $('touchUse').hidden=!prompt||!within;
   $('touchEMP').hidden=!active;
   const wait=Math.ceil(st[59]),cool=st[59]>0;
   $('pulse').classList.toggle('charging',cool);
   $('pulse').querySelector('b').textContent=cool?wait+'s':'就绪';
   $('pulse').lastChild.firstChild.style.width=100*(1-st[59]/st[60])+'%';
   stat('touchEMP',cool?wait+'s':'脉冲');
   $('touchEMP').classList.toggle('cool',cool);
   $('bonus').lastChild.textContent=st[63]+' / 3';
 }

 function publish(heap,i){
    for(let x=0;x<st.length;x++)st[x]=heap[i+x];
    if(prevPhase!==st[0])phaseChanged(st[0]);
    if(!isPlaying())return;
    movementHUD();
    const free=st[1]===1,defense=defending(),a=st[12],remaining=Math.max(0,Math.ceil(st[17]-st[2]));
    if(st[0]===1){
       let n=st[16]>1.15?2:st[16]>.22?1:0;
       if(lastCount!==n){stat('countdown',n||'开始');stat('readyTxt',sortie()?rushing()?'限时突围　/　90 秒':'夜航行动　/　'+route[st[61]]:defense?'守住仓库  /  15 架靶机':mode==='drill'?'动作练习  /  完成四项动作':free?'自由练习':'60 秒  /  36 个靶');lastCount=n;sound07.fx(17)}
    }
    if(defense){raidHUD();showDirection()}
    stat('time',(defense||free)&&!rushing()?fmt(st[2]):fmt(remaining));
    $('timer').classList.toggle("urgent",rushing()?remaining<=18:!free&&!defense&&remaining<=10);
    if(sortie()){missionHud();sound07.scene?.(st[0],st[52],st[67])}else{
    stat('waveName',st[105]>=0?(st[105]===15?'动作完成':'动作练习'):defense?(zoneName(1)==='七号仓库'?'仓库防卫':zoneName(1)):free?'自由练习':['固定靶','移动靶','限时移动靶'][st[11]]);
    stat('wave',st[105]>=0?taskCount(st[105])+' / 4':free?'∞':'0'+(st[11]+1)+' / 03');
    stat('hits',st[6]);stat('quota',free?'击倒':'/ '+st[18]+(defense?' 击落':''));
    $('track').hidden=free;$('track').firstChild.style.width=st[6]/st[18]*100+'%';
    }
    stat('score',num(st[8]));stat('accuracy',accuracy());
    $('combo').hidden=st[9]<2;
    stat('comboNum','×'+st[9]);
    $('combo').lastChild.style.transform='scaleX('+Math.max(0,st[21]/2.75)+')';
    stat('selectMode',st[15]?'全自动':'单发');stat('rounds',String(st[3]).padStart(2,'0'));
    stat('cap','/ '+st[4]);$('ammo').classList.toggle('low',st[3]<=6);
    $('ammoBar').firstChild.style.width=100*st[3]/st[4]+'%';
    $('action').hidden=a<2;
    if(a!==prevAction){$('action').firstChild.textContent=a===2?'更换弹匣':'检视武器';prevAction=a}
    if(a>=2)$('action').lastChild.firstChild.style.width=st[13]*100+'%';
    stat('cue',sortie()&&st[54]>0||a>=2||st[50]>0||st[51]>.9&&defense&&st[22]>.58?'':st[22]>.58?'前方有遮挡':st[3]<=6?(touch?'轻触换弹':key('reload')+'  换弹'):'');
    $('reticle').hidden=a>=1;
    const gap=Math.round(6+st[19]*2.6-st[14]*3-st[51]*1.4);
    if(gap!==lastGap){lastGap=gap;$('reticle').style.setProperty('--d',gap+'px')}
    $('reticle').classList.toggle('aim',st[14]>.87);
 }
 window.range07={read,publish,fx:hudCue};
 function begin(cmd){
    if(!game)return;
    if(cmd!=='resume')mode=cmd==='retrySector'?'mission':cmd;
    if(doc.activeElement?.blur)doc.activeElement.blur();
    reset();canvas.focus({preventScroll:true});command(cmd);
 }
 function askLock(cmd){
   sound07.wake();
   if(touch||noLock||doc.pointerLockElement===canvas){begin(cmd);return}
   if(lockAction)return;
   lockAction=cmd;
   function denied(){
     if(!lockAction)return;
     lockAction='';
     if(!$('lockError').open)$('lockError').showModal();
   }
   $('lockError').dataset.next=cmd;
   if(!canvas.requestPointerLock){denied();return}
   try{
     const p=canvas.requestPointerLock();if(p?.catch)p.catch(denied);
   }catch{denied()}
   setTimeout(()=>{if(lockAction===cmd&&!doc.pointerLockElement)denied()},1750);
 }
 function pause(){
   if(!isPlaying())return;
   reset();command("pause");
 }
 doc.addEventListener("pointerlockchange",()=>{
   if(doc.pointerLockElement===canvas){
      const next=lockAction;lockAction='';
      if(next)begin(next);
      else if(!isPlaying())doc.exitPointerLock();
   }else if(!touch&&!noLock)pause();
 });
 window.addEventListener('blur',pause);
 doc.addEventListener('visibilitychange',()=>{
   if(doc.hidden){pause();hidden=true;sound07.set(false,0)}
   else if(hidden){hidden=false;options()}
 });
 function down(e){
   if(!isPlaying()||touch||e.pointerType==='touch')return;
   if(noLock){
     if(e.button===0)lookXY=[e.clientX,e.clientY];
     if(e.button===2)rmb=true;
   }else if(doc.pointerLockElement===canvas){
     if(e.button===(opt.fireSide?2:0)){lmb=true;edge=true}
     else if(e.button===(opt.fireSide?0:2))rmb=true;
   }
   e.preventDefault();
 }
 function up(e){
   if(e.pointerType==='touch')return;
   if(e.button===0)lookXY=null;
   if(e.button===(!noLock&&opt.fireSide?2:0))lmb=false;
   if(e.button===(!noLock&&opt.fireSide?0:2))rmb=false;
 }
 function move(e){
   if(!isPlaying() || touch)return;
   if(doc.pointerLockElement===canvas){
     mouseX+=clamp(e.movementX,-450,450);mouseY+=clamp(e.movementY,-450,450);
   }else if(noLock && lookXY){
     mouseX+=e.clientX-lookXY[0];mouseY+=e.clientY-lookXY[1];lookXY=[e.clientX,e.clientY];
   }
 }
 window.addEventListener('mousedown',down,true);window.addEventListener('mouseup',up,true);
 window.addEventListener('mousemove',move,true);
 window.addEventListener('contextmenu',e=>{if(isPlaying())e.preventDefault()},true);
 window.addEventListener('keydown',e=>{
   if(assign(e)||doc.querySelector('dialog[open]'))return;
   if(!isPlaying()){
     if(e.code==='Enter'&&game&&!e.repeat&&doc.activeElement?.tagName!=='BUTTON')
       askLock(st[0]===3?'resume':st[0]===4?($('checkpoint').hidden?mode:'retrySector'):selected);
     return;
   }
   const action=actionByKey.get(e.code);
   if(e.code==='Escape'||action==='pause'||action==='map'&&defending()){
     if(!e.repeat)pause();e.preventDefault();return;
   }
   if(e.altKey||e.metaKey||e.ctrlKey&&['KeyR','KeyW','KeyT'].includes(e.code))return;
   if(action||e.code==='Space'||e.code==='Tab'||e.code.startsWith('Arrow'))e.preventDefault();
   if(e.repeat||!action)return;
   if(action==='drag'&&(!noLock||touch||doc.pointerLockElement))return;
   held.add(e.code);
   switch(action){
     case 'jump':jump=true;break;
     case 'drag':edge=true;break;
     case 'reload':reload=true;break;
     case 'inspect':inspect=true;break;
     case 'cycle':change=true;break;
     case 'pulse':emp=true;break;
     case 'light':command('inspectLight');break;
   }
 },true);
 window.addEventListener('keyup',e=>held.delete(e.code),true);
 function touchControls(){
   if(!touch)return;
   body.classList.add('touch');
   // A single Pointer Events path owns gameplay. Don't forward the same raw
   // touch again to Unity's legacy Wasm event handler.
   for(const kind of ['touchstart','touchmove','touchend','touchcancel']){
     window.addEventListener(kind,e=>{
       if(e.target===canvas||$('touch').contains(e.target))e.stopImmediatePropagation();
     },{capture:true,passive:true});
   }
   const stick=$('stick');
   function steer(e){
     const r=stick.getBoundingClientRect(),dx=e.clientX-r.x-r.width/2,dy=e.clientY-r.y-r.height/2;
     const scale=Math.max(37,Math.hypot(dx,dy));touchX=dx/scale;touchY=-dy/scale;
     touchRun=dy<-49&&-dy>Math.abs(dx)*.92;
     stick.firstChild.style.transform='translate('+touchX*35+'px,'+(-touchY*35)+'px)';
   }
   stick.onpointerdown=e=>{stickID=e.pointerId;stick.setPointerCapture(stickID);steer(e)};
   stick.onpointermove=e=>{if(e.pointerId===stickID)steer(e)};
   stick.onlostpointercapture=()=>{stickID=null;touchX=touchY=0;touchRun=false;stick.firstChild.style.transform=''};
   function lookStart(e){
     lookID=e.pointerId;e.target.setPointerCapture(lookID);lookXY=[e.clientX,e.clientY];
   }
   canvas.onpointerdown=lookStart;
   window.addEventListener('pointermove',e=>{
     if(lookID!==e.pointerId||!lookXY)return;
     mouseX+=(e.clientX-lookXY[0])*2.35;mouseY+=(e.clientY-lookXY[1])*2.35;
     lookXY=[e.clientX,e.clientY];
   });
   $('touchFire').onpointerdown=e=>{lookStart(e);edge=lmb=true;e.currentTarget.classList.add('held')};
   $('touchFire').onlostpointercapture=e=>{lmb=false;e.currentTarget.classList.remove('held')};
   window.addEventListener('lostpointercapture',e=>{if(lookID===e.pointerId){lookID=lookXY=null}});
   // Click events can be suppressed by a just-ended drag. Act on the
   // captured pointer edge so reload/aim work during multi-touch gestures.
   function immediate(id,act){
     const button=$(id);
     button.onpointerdown=e=>{e.preventDefault();act()};
     button.onclick=e=>{if(e.detail===0)act()};
   }
   immediate('touchAim',()=>{aimTouch=!aimTouch;$('touchAim').classList.toggle('held',aimTouch)});
   immediate('touchCrouch',()=>{
     duckTouch=!duckTouch;
     $('touchCrouch').classList.toggle('held',duckTouch);
     $('touchCrouch').setAttribute('aria-pressed',String(duckTouch));stat('touchCrouch',duckTouch?'起身':'下蹲');
   });
   immediate('touchJump',()=>jump=true);
   for(const [btn,direction] of [['touchLeft',-1],['touchRight',1]]){
      immediate(btn,()=>{
        tiltTouch=tiltTouch===direction?0:direction;
        for(const [id,d] of [['touchLeft',-1],['touchRight',1]]){
           $(id).classList.toggle('held',tiltTouch===d);$(id).setAttribute('aria-pressed',String(tiltTouch===d));
        }
      });
   }
   immediate('touchEMP',()=>emp=true);
   $('touchUse').onpointerdown=e=>{interact=true;e.target.setPointerCapture(e.pointerId);e.target.classList.add('held')};
   $('touchUse').onlostpointercapture=e=>{interact=false;e.target.classList.remove('held')};
   immediate('touchReload',()=>reload=true);$('touchPause').onclick=pause;
 }
 function setBindings(){
   configureKeys();
   for(const id of ['sensitivity','aimSpeed','fov','fireSide','volume','quality','gentle','dim']){
     $(id).oninput=()=>{opt[id]=$(id).type==='checkbox'?$(id).checked:Number($(id).value);if(id==='volume')opt.sound=true;options()};
   }
   $('defaults').onclick=()=>{
     if(!$('keyPanel').hidden){binds={...standard};finishKey(true)}
     else{opt={...defaults};options()}
   };
   $('sound').onclick=()=>{if(opt.volume===0){opt.volume=64;opt.sound=true}else opt.sound=!opt.sound;options();sound07.wake();sound07.fx(17)};
   $('settingsBtn').onclick=$('pauseSettings').onclick=()=>{switchPane(false);$('config').showModal()};
   $('about').onclick=$('pauseHelp').onclick=()=>{ $('notes').showModal();$('notes').scrollTop=0 };
   for(const el of doc.querySelectorAll('.close'))el.onclick=()=>el.closest('dialog').close();
   $('fullscreen').onclick=async()=>{
      try{if(doc.fullscreenElement)await doc.exitFullscreen();else await doc.documentElement.requestFullscreen()}catch(e){$('fullscreen').title='当前浏览器不支持全屏'}
   };
   if(!doc.fullscreenEnabled)$('fullscreen').hidden=true;
   $('normal').onclick=()=>contract(false);
   $('timed').onclick=()=>contract(true);
   $('mission').onclick=()=>askLock(selected);
   $('checkpoint').onclick=()=>askLock('retrySector');
   $('training').onclick=()=>$('modes').showModal();
   for(const id of ['drill','defend','start','practice'])$(id).onclick=()=>{$('modes').close();askLock(id==='start'?'challenge':id)};
   $('resume').onclick=()=>askLock('resume');
   $('restart').onclick=$('again').onclick=()=>askLock(mode);
   $('back').onclick=$('exit').onclick=()=>{noLock=false;command('menu')};
   $('retry').onclick=()=>location.reload();
   $('tryLock').onclick=()=>{$('lockError').close();askLock($('lockError').dataset.next)};
   $('fallback').onclick=()=>{noLock=true;$('lockError').close();begin($('lockError').dataset.next)};
   window.addEventListener('resize',()=>{resolution();if(touch && innerHeight>innerWidth)pause()});
   touchControls();options();record();
 }
 function failed(err){
    console.error(err);stat('loadTxt',window.extractRange?'解包未完成，请使用支持 WebGL 2 的新版 Chrome 或 Edge':location.protocol==='file:'?'请打开 Stride07-Offline.html 或从本地服务进入':'启动未完成，请检查 WebGL 和网络');$('loadBar').hidden=$('loadNum').hidden=true;$('retry').hidden=false;
 }
 function loading(p){
   $('loadBar').value=p;stat('loadNum',Math.floor(p*100)+'%');
   if(p>.94)stat('loadTxt','正在点亮仓库');
 }
 async function downloadGame(){
   // Pages serves binary files as-is. Fetch the gzip stream in retryable chunks.
   const res=await fetch('build.json');
   if(!res.ok)throw Error('游戏资源索引不可用');
   const manifest=await res.json();
   const names=['wasm','data'];
   const tasks=names.flatMap(k=>manifest[k].chunks);
   const total=tasks.reduce((n,t)=>n+t.size,0);
   let loaded=0, cursor=0;
   async function worker(){
     while(cursor<tasks.length){
       const t=tasks[cursor++];
       for(let attempt=0;attempt<3;attempt++){
         const timer=new AbortController();
         const stop=setTimeout(()=>timer.abort(),50000);
         try {
           const r=await fetch(t.key,{signal:timer.signal,cache:attempt?'reload':'default'});
           if(!r.ok)throw Error('下载失败 '+t.key);
           const part=await r.arrayBuffer();
           if(part.byteLength!==t.size)throw Error('分段不完整');
           t.part=part;
           loading(.65*(loaded+=part.byteLength)/total);
           break;
         } catch(e){
           if(attempt>=2)throw e;
           await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));
         } finally { clearTimeout(stop); }
       }
     }
   }
   await Promise.all(Array.from({length:5},worker));
   const objects={};
   for(const name of names){
     const f=manifest[name];
     const chunks=new Blob(f.chunks.map(c=>c.part));
     f.chunks.length=0;
     const body=await new Response(chunks.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
     if(body.byteLength!==f.length)throw Error('游戏资源不完整');
     objects[name]=URL.createObjectURL(new Blob([body],{type:name==='wasm'?'application/wasm':'application/octet-stream'}));
   }
   return objects;
 }
 async function boot(){
    let assets={};
    if(!window.extractRange&&location.protocol==='file:'){failed('请打开离线单文件版本');return}
    try{
      assets=await (window.extractRange?window.extractRange():downloadGame());
      loading(.70);
    }catch(e){failed(e);return}
    const asset=k=>assets[k]||'Build/Stride07.'+k;
    const loader=doc.createElement('script');
    loader.src=asset('loader.js');
    loader.onerror=()=>failed('Unable to load Unity');
    loader.onload=()=>createUnityInstance(canvas,{dataUrl:asset('data'),frameworkUrl:asset('framework.js'),codeUrl:asset('wasm'),
      companyName:'ML Works',productName:'Stride07',productVersion:'3.1',matchWebGLToCanvasSize:false,
      showBanner:(msg,kind)=>{if(kind==='error')failed(msg);else console.log(msg)}
    },p=>loading(.70+p*.30)).then(instance=>{
      game=instance;
      for(const url of Object.values(assets))URL.revokeObjectURL(url);
      resolution();$('loading').hidden=true;$('choices').hidden=false;
    }).catch(failed);
    doc.body.appendChild(loader);
 }
 setBindings();boot();
})();
