'use strict';
// Original real-time layers, a small local CC0 sample bank and one dynamics bus.
 // The procedural layer remains playable during asynchronous decoding or with disabled media APIs.
const sound07=(()=>{
 let dock,engines,gate,jammer,lastRoom='';
 let ac,bus,master,enabled=true,volume=.68,bed,shots=[],tap,shut,foot,empty,ring,slap;
 function buffer(sec,generate) {
   const b=ac.createBuffer(1,Math.ceil(ac.sampleRate*sec),ac.sampleRate);
   const v=b.getChannelData(0);
   let slow=0,prev=0;
   for(let i=0;i<v.length;i++){
     const n=Math.random()*2-1;
     slow+=(n-slow)*.12;
     v[i]=generate(i/ac.sampleRate,n,slow,n-prev);
     prev=n;
   }
   return b;
 }
 const bank={},indices={};
 function load(){
   for(const [name,takes] of Object.entries(window.rangeClips||{})){
     Promise.all(takes.map(async (b64)=>{
       const src=atob(b64),bytes=Uint8Array.from(src,c=>c.charCodeAt(0));
       return ac.decodeAudioData(bytes.buffer);
     })).then(buffers=>bank[name]=buffers).catch(()=>console.warn('音效回退',name));
   }
 }
 function sample(name,gain=1,rate=1,delay=0,pan=0,limit=0){
    const list=bank[name];if(!list)return false;
    const i=indices[name]||0;indices[name]=(i+1)%list.length;
    const s=play(list[i],gain,rate,delay,pan);
    if(limit)s.stop(ac.currentTime+delay+limit);
    return true
 }
 const sin=(f,t)=>Math.sin(Math.PI*2*f*t),dec=(k,t)=>Math.exp(-k*t);
 function play(b,gain=1,rate=1,delay=0,pan=0,loop=false){
   if(!ac||!b)return;
   const s=ac.createBufferSource(),g=ac.createGain();
   s.buffer=b;s.playbackRate.value=rate;s.loop=loop;g.gain.value=gain;
   s.connect(g);
   if(pan && ac.createStereoPanner){const p=ac.createStereoPanner();p.pan.value=pan;g.connect(p);p.connect(bus)}
   else g.connect(bus);
   s.start(ac.currentTime+delay);
   return s;
 }
 function make(){
   if(ac)return;
   const ctor=window.AudioContext||window.webkitAudioContext;
   if(!ctor)return;
   ac=new ctor({latencyHint:'interactive'});load();
   bus=ac.createGain();master=ac.createGain();
   const limit=ac.createDynamicsCompressor();
   limit.threshold.value=-10;limit.knee.value=9;limit.ratio.value=4;limit.attack.value=.002;limit.release.value=.125;
   bus.connect(limit);limit.connect(master);master.connect(ac.destination);
   master.gain.value=enabled?volume:0;
   const room=ac.createConvolver(),send=ac.createGain();
   room.buffer=buffer(.93,(t,n,l)=>t<.018?0:(.32*n+2*l)*dec(6.4,t));
   send.gain.value=.195;bus.connect(room);room.connect(send);send.connect(limit);
   for(let i=0;i<4;i++){
     let h=0;
     shots.push(buffer(.59,(t,n,l,d)=>{
        const crack=n*dec(79,t)*1.18+d*dec(233,t)*.7;
        const thump=sin(74+i*3+130*dec(75,t),t)*dec(25,t)*.84;
        h+=.042*(l-h);
        const fire=(l*1.94+h*2.6)*dec(18,t);
        const echo=t>.064?(l*.52+n*.11)*dec(10,t-.064):0;
        return Math.tanh((crack+thump+fire+echo)*1.39);
     }));
   }
   tap=buffer(.14,(t,n,l,d)=>(d*.35+sin(1304,t)*.27+sin(3179,t)*.19)*dec(94,t)+l*.46*dec(42,t));
   shut=buffer(.29,(t,n,l,d)=>(l*1.6+n*.37+sin(520,t)*.21+sin(1788,t)*.067)*dec(43,t));
   slap=buffer(.24,(t,n,l)=>(l*1.86+n*.25)*Math.sin(Math.PI*t/.24)*dec(6,t));
   foot=buffer(.25,(t,n,l)=>(l*1.8+n*.085+sin(86,t)*.36)*dec(26,t));
   ring=buffer(.38,(t,n,l)=>(sin(1332,t)*.32+sin(1832,t)*.27+sin(3706,t)*.19+sin(2311,t)*.24)*dec(15,t)+n*.56*dec(84,t));
   empty=buffer(.12,(t,n,l)=>(n*.33+sin(1007,t)*.51+sin(261,t)*.51)*dec(66,t));
   const air=buffer(3,(t,n,l)=>.13*l+.024*n+.024*sin(57,t)+.009*sin(126,t));
   bed=play(air,.23,1,0,0,true);
   gate=buffer(1.78,(t,n,l,d)=>{
     const movement=Math.min(1,t*9,(1.78-t)*6);
     const ratchet=Math.pow(.5+.5*sin(17,t),5);
     return movement*(.076*sin(102,t)+l*(.27+.26*ratchet)+d*.035*ratchet+.141*sin(51,t));
   });
   jammer=buffer(1.06,(t,n,l)=>.31*Math.sin(Math.PI*2*(38*t+4.58*(1-dec(27,t))))*dec(3.8,t)
       +(.67*l+.069*n)*dec(4.75,t)+.13*sin(621*dec(11,t)+144,t)*dec(5.5,t));
   function base(b){
      const node=ac.createBufferSource(),gain=ac.createGain();
      node.buffer=b;node.loop=true;gain.gain.value=0;
      node.connect(gain);gain.connect(bus);node.start();
      return gain.gain;
   }
   dock=base(buffer(3,(t,n,l,d)=>l*.099+n*.014+d*(Math.random()>.997?.145:0)));
   engines=base(buffer(2,(t,n,l)=>{
     const flutter=.48+.52*sin(14,t);
     return flutter*(l*.29+n*.024+.076*sin(54,t))+.034*sin(107,t)+.02*sin(358,t);
   }));
 }
 function scene(mode,task,arrived=0){
   if(!ac||!dock||!engines)return;
   const zone=mode===2&&task>=6?1:0,spin=zone&&task===10?Math.round((.1+.74*arrived)*25):0;
   const state=zone*100+spin;
   if(state===lastRoom)return;
   lastRoom=state;
   dock.setTargetAtTime(zone*.45,ac.currentTime,.19);
   engines.setTargetAtTime(spin/25,ac.currentTime,.14);
 }
 function wake(){
   try{make();if(ac?.state==='suspended')ac.resume().catch(()=>{});}catch(e){console.warn('音效不可用',e)}
 }
 function set(e,v){enabled=e;volume=v;if(master)master.gain.setTargetAtTime(enabled?volume:0,ac.currentTime,.013)}
 function fx(id,a=0,b=0,c=0){
  if(!ac||!enabled)return;
  const r=.93+Math.random()*.12;
  switch(id){
   case 1:sample('ui',.37);play(slap,.36);play(shut,.52,.75,.19);play(tap,.36,1.4,.37);break;
   case 2:case 3:sample('ui',.32);play(tap,.16,.78);break;
   case 4:play(shut,.46);play(tap,.5,1.47,.05);break;
   case 5:sample('report',.76,.974+Math.random()*.065,0,b*.16);play(shots[(Math.random()*4)|0],bank.report?.45:.89,.963+Math.random()*.068,0,b*.15);
          play(tap,.37,r*.9,.048,.25);break;
   case 6:sample("plate",.6,r,.028);play(ring,b?.41:.29,b?1.21:r*.8,.035);if(b)play(tap,.41,1.82,.066);break;
   case 7:sample("dry",.28);play(empty,.37);break;
   case 8:sample("step",.53*a,r*.86);play(foot,.12*a,.87*r);play(slap,.08*a,r,.045);break;
   case 9:{
      const gain=Math.min(1,6/(4+a*.42)),delay=Math.min(.128,.014+a*.0024);
      if(b===1){sample('metal',.21*gain,r*1.24,delay,c);play(ring,.078*gain,r*1.11,delay+.012,c)}
      else if(b===3){play(slap,.29*gain,r*.62,delay,c);play(tap,.13*gain,r*.92,delay+.021,c)}
      else{play(shut,.21*gain,r*.84,delay,c);play(foot,.13*gain,r*1.36,delay+.034,c)}
      break;
   }
   case 33:sample('step',.18,1.07*r);play(slap,.16,r*1.23,.022);break;
   case 34:sample('step',.28+.34*a,.78*r);play(foot,.32*a,r*.64);play(slap,.16*a,.91*r,.069);break;
   case 36:sample('ui',.34,1.16);play(tap,.22,1.6,.07);if(b===15)sample('success',.42,1.02,.14);break;
    case 35:play(ring,.083*a,1.4*r,0,b);play(tap,.055*a,1.55*r,.115,b);break;
   case 10:case 14:play(slap,.27,r);break;
   case 11:if(a===0||a===1)sample('magazine',.82,a?.94:1.23,.02);play(shut,.46,[.94,.81,.85,.91][a]);play(tap,.48,[1.3,1,1.55,1.1][a],.043);if(a==2)play(shut,.5,1.28,.11);break;
   case 12:play(shut,.5,.69,.2);play(tap,.52,1.48,.25);break;
   case 13:sample("dry",.29,r);play(empty,.21,a?1.4:.8);break;
   case 15:play(foot,.32,.71);break;
   case 16:if(a)sample("success",.39,1.04,.19);play(slap,.36,.79);play(shut,.56,a?1.31:.67,.12);if(a)play(ring,.52,1.03,.2);break;
   case 17:sample("count",.32,1.04);play(tap,.16,r*1.41);break;
   case 18:case 19:sample('metal',.42,r,.02);play(ring,b?.4:.19,b?1.3:.78,.04);
      if(id===19){sample("collapse",.57,r,.09);play(shut,.47,.53,.047)}
      break;
   case 20:sample("charge",.67,1.52,0,a);sample("charge",.63,1.52,.124,a);break;
   case 21:sample("pulse",1.22,1.07*r,0,a);play(shut,.26,1.39,.012,a);break;
   case 22:sample("shield",.41,.92,0,b);play(foot,.72,.54,.01,b);break;
   case 23:sample("ui",.4);play(shut,.56,.75,.05);break;
   case 24:sample("rotor",a===2?.39:.23,a===2?.64:1.18,0,b);play(slap,.26,.63,.1,b);break;
   case 26:
      if(a===2||a===6){
        sample('magazine',.56,.75);play(shut,.67,.44);
        play(gate,.78,1,.015);play(shut,.8,.52,1.67);play(foot,.68,.62,1.68);
      }else if(a===5||a===9){
        sample('charge',.45,.63);play(shut,.47,.64,.27);play(tap,.27,1.2,.15);
      }else if(a===10)sample('rotor',.23,.69);
      else sample('ui',.33,r);
      break;
   case 27:play(shut,.35,.71);play(tap,.25,.87,.085);break;
   case 28:sample('ui',.36,1.22);play(tap,.25,1.4,.11);play(shut,.24,.83,.09);break;
   case 29:
      if(a>0){play(jammer,.83);sample('pulse',.61,.55);play(foot,.47,.56)}
      else play(empty,.14,.8);break;
   case 31:
      if(a===1){sample('ui',.28,.84,0,b);play(tap,.24,.97,.112,b)}
      else if(a===2){sample('rotor',.15,1.28,0,b);play(slap,.19,.76,.06,b)}
      else play(tap,.13,.58,.024,b);
      break;
   case 32:sample('rotor',.165*b,.76+.055*c,0,a);break;
   case 25:sample("success",.47,.96,.37);break;
  }
 }
 return {wake,set,fx,scene};
})();
