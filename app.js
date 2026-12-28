// app.js: the screens. listen.js finds the tune, band.js plays it.
'use strict';
{
const $=i=>document.getElementById(i),B=document.body;
const own=!window.claude&&window.top===window,SITE='https://pablomartinezpancorbo.github.io/flash-songs/';
const fresh=()=>({style:'lofi',bpm:89,key:0,seed:0,voice:true,voxVol:100,vx:{},vpre:'Pro singer',mel:'polished',mamt:55,layers:bandFor('lofi')});
// Songs saved before the band editor existed get their genre's standard band.
const wake=o=>{const s=Object.assign(fresh(),o);if(!SHAPES[o.mel])s.mel='mine';if(s.vpre==='Polished')s.vpre='Pro singer';if(!STYLES[s.style])s.style='lofi';if(!o.layers){s.layers=bandFor(s.style);if(o.lead==='none')s.layers=s.layers.filter(l=>l.r!=='melody');else if(I[o.lead])s.layers.find(l=>l.r==='melody').i=o.lead}s.layers=s.layers.filter(l=>I[l.i]).map(l=>({...mkLayer(l.i,l.r),...l}));delete s.mix;delete s.lead;return s};
const glyph=k=>{const b=STYLES[k].beat&&BEATS[STYLES[k].beat][1],p=b?null:PERC[STYLES[k].L.find(l=>l[1]==='perc')?.[0]]?.[1],h=q=>b?((b.k?.[q]||'.')!=='.'?9:0)+(((b.s||b.p||b.r)?.[q]||'.')!=='.'?7:0)+5:p?(p[q]==='.'?4:p[q]===p[0]?19:12):q%4===0?19:q%2?4:10;return Array.from({length:16},(_,q)=>`<rect x="${q*2.7}" y="${22-h(q)}" width="1.7" height="${h(q)}" rx=".8"/>`).join('')};
let fromTake=false,S=fresh(),A=null,memo=null,msr=44100,id=null,isDemo=false,song=null,P0=null,peaks=null,mpeaks=null,sel=-1,undo=[],job=0,busy=false,again=false,want=false,mode='song',timer=0;
const au=new Audio(),mu=new Audio(),cur=()=>mode==='song'?au:mu;
const mmss=t=>{t=Math.max(0,t||0);return Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')};
const dur=a=>isFinite(a.duration)?a.duration:0;
const url=(a,b)=>{const o=a._u;a._u=URL.createObjectURL(b);a.src=a._u;if(o)setTimeout(()=>URL.revokeObjectURL(o),2000)};
const view=v=>{B.dataset.view=v;scrollTo(0,0);if(v==='home')tint('#ff6f52');requestAnimationFrame(paint)};
const tint=c=>B.style.setProperty('--c',c);
const say=t=>$('say').textContent=t,note=t=>$('note').textContent=t;
const shifted=c=>({root:(c.root+S.key+120)%12,q:c.q}),nn=m=>NAMES[((m%12)+12)%12];
const press=(e,on)=>e.setAttribute('aria-pressed',!!on);

/* ---- pictures ---- */
function fit(cv){const r=cv.getBoundingClientRect(),d=Math.min(3,devicePixelRatio||1),w=cv.clientWidth,h=cv.clientHeight;if(!w||!h)return null;const W=Math.round(w*d),H=Math.round(h*d);if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}const g=cv.getContext('2d');g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h);return{g,w,h}}
const rr=(g,x,y,w,h,r)=>{g.beginPath();g.roundRect?g.roundRect(x,y,w,h,Math.min(r,w/2,h/2)):g.rect(x,y,w,h);g.fill()};
let geo=null;
function melody(cv,o){
  const f=A&&fit(cv);if(!f)return;const{g,w,h}=f,N=A.notes,T=A.bars*16,ms=[...N,...(o.edit&&A.src||[])].map(k=>k.midi),lo=Math.min(...ms)-1,hi=Math.max(...ms)+1,top=o.top,L=o.side,bh=(h-top-o.bot)/(hi-lo+1),X=p=>L+p/T*(w-2*L),Y=m=>top+(hi-m)*bh,p=here();
  if(o.edit){geo={T,hi,top,bh,L,w};g.font="800 15px 'Rethink Sans',sans-serif";for(let b=0;b<A.bars;b++){if(b%2===0){g.fillStyle='#ffffff0b';g.fillRect(X(b*16),0,X(16)-L,h)}if(A.bars<=8||b%2===0){g.fillStyle='#b9a6a6';g.fillText(chordName(shifted(A.chords[b])),X(b*16)+6,22)}}}
  if(!o.edit){ // the artwork: your tune as one ribbon, with a light running along it
    const wd=Math.max(12,Math.min(26,h*.062)),P=N.map((k,i)=>{const n=N[i+1],gap=Math.min(k.len*.3,1.6);return[X(k.pos),X(k.pos+k.len-(n?gap:0)),Y(k.midi)+bh/2]}),trace=()=>{g.beginPath();P.forEach(([a,b,y],i)=>{if(!i)g.moveTo(a,y);else{const q=P[i-1],m=(q[1]+a)/2;g.bezierCurveTo(m,q[2],m,y,a,y)}g.lineTo(Math.max(a+.1,b),y)})};
    g.lineJoin=g.lineCap='round';g.strokeStyle='#14090b18';g.lineWidth=wd;for(const d of[2,1]){g.save();g.translate(0,d*wd*1.25);trace();g.stroke();g.restore()}
    g.strokeStyle='#14090b';trace();g.stroke();
    if(p!==null){const x=X(p);let y=P[0][2],on=0;P.forEach(([a,b,v],i)=>{if(x>=a){y=v;const n=P[i+1];if(n&&x>b){const t=Math.min(1,(x-b)/(n[0]-b||1)),e=t*t*(3-2*t);y=v+(n[2]-v)*e}}});N.forEach((k,i)=>{if(p>=k.pos&&p<k.pos+k.len)on=i});
      const[a,b,v]=P[on];g.strokeStyle='#fff';g.lineWidth=wd*.34;g.beginPath();g.moveTo(a,v);g.lineTo(Math.max(a+.1,Math.min(x,b)),v);g.stroke();g.fillStyle='#fff';g.beginPath();g.arc(Math.min(x,P[P.length-1][1]),y,wd*.82,0,7);g.fill()}
    return}
  const thick=o.edit?Math.max(8,bh-2):Math.max(13,Math.min(34,bh*.92));
  N.forEach((k,i)=>{const live=p!==null&&p>=k.pos&&p<k.pos+k.len,x=X(k.pos)+1.5,ww=Math.max(7,X(k.len)-L-3),t=thick*(live&&!o.edit?1.28:1),y=Y(k.midi)+bh/2-t/2;g.fillStyle=o.edit?(i===sel?'#fff':B.style.getPropertyValue('--c')):live?'#fff':'#14090b';rr(g,x,y,ww,t,o.edit?5:t/2)});
  if(o.edit&&A.src){g.strokeStyle='#ffffff70';g.lineWidth=1.5;g.setLineDash([4,3]);A.src.forEach((k,i)=>{if(N[i]&&(k.midi!==N[i].midi||k.pos!==N[i].pos)){g.beginPath();g.rect(X(k.pos)+2,Y(k.midi)+bh/2-thick/2,Math.max(6,X(k.len)-L-4),thick);g.stroke()}});g.setLineDash([])}
  g.lineJoin=g.lineCap='round';g.lineWidth=o.edit?2:2.6;const F=A.F;
  for(const k of N){if(k.on===undefined)continue;const live=p!==null&&p>=k.pos&&p<k.pos+k.len;g.strokeStyle=o.edit?(N[sel]===k?'#14090b':'#fff'):live?'#14090b':'#ffffffd0';g.beginPath();let on=false;
    for(let t=Math.floor(k.on/F.hop);t<k.off/F.hop;t++){const m=hz2m(F.pitch[t])-A.tune;if(F.conf[t]<.5||Math.abs(m-k.raw)>2){on=false;continue}const x=X(k.pos+(t*F.hop-k.on)/(k.off-k.on)*k.len*.95)+3,y=Y(m)+bh/2;on?g.lineTo(x,y):g.moveTo(x,y);on=true}g.stroke()}
  if(o.edit&&p!==null){g.fillStyle='#fff';g.fillRect(X(p)-1,0,2,h)}
}
function here(){
  const a=cur();if(!A||(!a.currentTime&&a.paused))return null;
  if(mode==='memo'){const t=a.currentTime;let k=null;for(const n of A.notes)if(n.on!==undefined&&n.on<=t)k=n;return k&&t<k.off+.1?Math.min(k.pos+k.len-.01,k.pos+(t-k.on)/(15/A.bpm)):null}
  if(!P0)return null;const s=part();return!s||s.lv<1?null:((a.currentTime/P0.bar-s.at)%A.bars)*16;
}
const part=()=>{if(!P0)return null;const b=au.currentTime/P0.bar;return P0.sec.find(q=>b>=q.at&&b<q.at+q.bars)};
const peakOf=(x,n=220)=>{const o=new Float32Array(n),s=x.length/n;let m=0;for(let i=0;i<n;i++){let e=0,c=0;for(let j=Math.floor(i*s);j<(i+1)*s;j+=7){e+=x[j]*x[j];c++}o[i]=Math.sqrt(e/(c||1));m=Math.max(m,o[i])}return o.map(v=>v/(m||1))};
function scrub(){
  const f=fit($('scrub'));if(!f)return;const{g,w,h}=f,a=cur(),pk=mode==='song'?peaks:mpeaks,n=Math.floor(w/5),at=dur(a)?a.currentTime/dur(a):0,c=B.style.getPropertyValue('--c');
  for(let i=0;i<n;i++){const v=pk?pk[Math.floor(i/n*pk.length)]:.08,H=Math.max(4,v*h*.96);g.fillStyle=(i+.5)/n<=at?c:'#4a3c3f';rr(g,i*5,(h-H)/2,3.2,H,2)}
  g.fillStyle='#fff';rr(g,Math.max(0,Math.min(w-3,at*w-1.5)),0,3,h,2);
  $('t0').textContent=mmss(a.currentTime);$('t1').textContent='-'+mmss(dur(a)-a.currentTime);const s=mode==='song'?part():null;$('part').textContent=mode==='memo'?'Your memo':s?s.name:'';
  const q=here();$('chord').textContent=mode==='song'&&s&&A?chordName(shifted(s.name==='Outro'&&au.currentTime/P0.bar-s.at>=1?{root:A.key.root,q:A.key.mode==='minor'?'m':'M'}:A.chords[s.name==='Outro'?A.bars-1:Math.floor(au.currentTime/P0.bar-s.at)%A.bars])):'';
  $('scrub').setAttribute('aria-valuenow',Math.round(at*100));
}
// The line behind the record button: calm when idle, your voice when recording.
const hist=new Float32Array(90);let lvl=0;
function wave(t){
  const f=fit($('wave'));if(!f)return;const{g,w,h}=f,live=B.dataset.view==='rec',n=45,mid=h/2;g.fillStyle='#ff6f52';
  for(let i=0;i<n*2+1;i++){const d=Math.abs(i-n),x=w/2+(i-n)*7,edge=Math.max(0,1-d/n);if(Math.abs(x-w/2)<112)continue;const v=live?hist[Math.min(89,Math.max(0,d-15)*2)]:.1+.09*Math.sin(d*.55-t/520)+.06*Math.sin(d*.21+t/900),H=Math.max(4,v*h*.62*edge**.6);g.globalAlpha=.25+.75*edge;rr(g,x-2,mid-H/2,4,H,2)}g.globalAlpha=1;
}
function paint(t=performance.now()){const v=B.dataset.view;if(v==='home'||v==='rec')wave(t);else if(v==='make')melody($('mart'),{top:50,bot:70,side:36});else{melody($('acv'),{top:58,bot:52,side:34});scrub();if($('dNotes').open)melody($('roll'),{top:34,bot:8,side:6,edit:true})}}
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;let lastT=0;
const loop=t=>{const v=B.dataset.view,on=v==='rec'||(v==='home'&&!calm&&t-lastT>40)||(v==='song'&&!cur().paused);if(on){lastT=t;paint(t)}requestAnimationFrame(loop)};

/* ---- player ---- */
const PL='<path d="M7 4l13 8-13 8z"/>',PZ='<rect x="5" y="4" width="5" height="16" rx="1.5"/><rect x="14" y="4" width="5" height="16" rx="1.5"/>';
const icon=()=>{const p=!cur().paused||want;$('play').firstElementChild.innerHTML=p?PZ:PL;$('play').setAttribute('aria-label',p?'Pause':'Play');$('ring').hidden=!busy};
for(const a of[au,mu]){for(const e of['play','pause','loadedmetadata','seeked'])a.addEventListener(e,()=>{icon();paint()});a.addEventListener('ended',()=>{a.currentTime=0;icon();paint()})}
async function start(){try{await cur().play();session()}catch(e){if(e.name!=='AbortError')note('Tap play to listen')}icon()}
const stop=()=>{want=false;au.pause();mu.pause()};
const jump=d=>{const a=cur();if(dur(a)){a.currentTime=Math.max(0,Math.min(dur(a)-.1,a.currentTime+d));paint()}};
function session(){try{const m=navigator.mediaSession;if(!m)return;m.metadata=new MediaMetadata({title:$('title').value||'My song',artist:'Flash Songs',artwork:[{src:'icon-512.png',sizes:'512x512',type:'image/png'}]});m.setActionHandler('play',()=>start());m.setActionHandler('pause',()=>cur().pause());m.setActionHandler('seekbackward',()=>jump(-10));m.setActionHandler('seekforward',()=>jump(10))}catch{}}
// Phones only allow sound after a tap, so a silent blip on the Stop tap lets the song start by itself later.
const hush=()=>{au.src=URL.createObjectURL(wav([new Float32Array(800)],8000));au.play().catch(()=>{})};
$('play').onclick=()=>{if(want){want=false;icon();return}const a=cur();if(!a.src||(a===au&&!peaks)){want=true;icon();if(!busy)make();return}a.paused?start():a.pause()};
$('back').onclick=()=>jump(-10);$('fwd').onclick=()=>jump(10);
function setMode(m){if(m===mode)return;const p=!cur().paused;cur().pause();mode=m;press($('abm'),m==='memo');press($('abs'),m==='song');icon();paint();if(p)start()}
$('abm').onclick=()=>setMode('memo');$('abs').onclick=()=>setMode('song');
const seek=e=>{const r=$('scrub').getBoundingClientRect(),a=cur();if(dur(a)){a.currentTime=Math.max(0,Math.min(.995,(e.clientX-r.left)/r.width))*dur(a);paint()}};
$('scrub').onpointerdown=e=>{$('scrub').setPointerCapture(e.pointerId);seek(e)};$('scrub').onpointermove=e=>{if(e.buttons)seek(e)};
$('scrub').onkeydown=e=>{const d={ArrowLeft:-5,ArrowRight:5}[e.key];if(d){e.preventDefault();jump(d)}};
addEventListener('keydown',e=>{if(e.code==='Space'&&B.dataset.view==='song'&&!/INPUT|BUTTON|SUMMARY/.test(e.target.tagName)){e.preventDefault();$('play').click()}});

/* ---- making the song ---- */
const STEP=[[.12,'Tuning the instruments'],[.48,'Playing the band'],[.6,'Tuning your voice'],[.87,'Mixing'],[9,'Mastering']];
const bar=(v,t)=>{$('pg').firstElementChild.style.transform=`scaleX(${v})`;if(t&&$('stepT').textContent!==t)$('stepT').textContent=t};
const change=(d=450)=>{setMode('song');clearTimeout(timer);timer=setTimeout(make,d);ui();paint()};
async function make(){
  if(!A)return;if(busy){again=true;return}
  busy=true;again=false;icon();const mine=job,first=B.dataset.view==='make';if(!first)note('Updating your song…');
  try{
    const a={...A,notes:A.notes.map(k=>({...k})),chords:A.chords},s=JSON.parse(JSON.stringify(S));await new Promise(r=>setTimeout(r,30));
    const o=await renderSong(a,s,memo,msr,v=>{if(B.dataset.view==='make')bar(.4+.6*v,STEP.find(q=>v<q[0])[1])});
    if(mine===job&&!again){
      const frac=!first&&peaks&&dur(au)?au.currentTime/dur(au):0;if(!au.paused&&peaks)want=true;
      const l=o.buf.getChannelData(0),w=wav([l,o.buf.getChannelData(1)],o.buf.sampleRate);song={buf:o.buf,ev:o.ev,bpm:s.bpm,wav:w};P0=o.P;peaks=peakOf(l);
      au.pause();au.addEventListener('loadedmetadata',()=>{if(frac)au.currentTime=frac*dur(au);if(want&&mode==='song'&&B.dataset.view==='song'){want=false;start()}paint()},{once:true});if(first){bar(1);view('song')}url(au,w);note('');keepSong();if(first&&fromTake){fromTake=false;if(!Tour.seen)setTimeout(()=>{if(B.dataset.view==='song'&&!Tour.on&&!document.querySelector('dialog[open]'))tour()},1400)}
    }
  }catch(e){console.error(e);if(mine===job){want=false;if(B.dataset.view==='make')view('song');note(/^sound/.test(e.message)?'The instruments could not load. Check your connection, then press play.':'This device could not finish the song. Try a shorter hum or another style.')}}
  busy=false;icon();if(again)make();
}
// A.src is what was sung (plus any fixes by hand); A.notes is the tune after shaping, which is what gets played.
const rechord=()=>{A.src=A.src||A.notes.map(k=>({...k}));A.chords=findChords(A.src,A.key,A.bars,S.seed,STYLES[S.style][A.key.mode==='major'?'prog':'prom']);A.notes=shapeTune(A.src,A.key,A.chords,A.bars,S.mel,S.mamt)};
const find=(x,sr,tick)=>new Promise((ok,no)=>{let w;const local=()=>listen(x,sr,tick).then(ok,no);try{w=new Worker('worker.js')}catch{return local()}
  w.onmessage=e=>{const d=e.data;if(d.p!==undefined)return tick(d.p);w.terminate();d.err?no(Error(d.err)):ok(d.ok)};w.onerror=()=>{w.terminate();local()};w.postMessage({x,sr})});
function reset(){job++;song=null;peaks=null;P0=null;sel=-1;undo=[];if(busy)again=true;mode='song';press($('abm'),false);press($('abs'),true)}
async function take(x,sr){
  if(x.length>40*sr)x=x.slice(0,40*sr);
  const me=++job;A=null;fit($('mart'));bar(.02,'Finding your melody');view('make');
  try{
    const a=await find(x,sr,v=>me===job&&bar(v*.4));if(me!==job)return;
    const st=S.style;reset();S=fresh();S.style=st;S.layers=bandFor(st);A=a;memo=x;msr=sr;isDemo=false;id='s'+Date.now();S.bpm=fitTempo(A.bpm,st);rechord();mpeaks=peakOf(x);url(mu,wav([x],sr));
    $('title').value='My song '+(count+1);want=true;fromTake=true;ui();paint();make();
  }catch(e){if(me!==job)return;stop();view('home');if(!/silent|few/.test(e.message))console.error(e);say({silent:'That was silent. Try again, closer to the phone.',few:'I could not hear a clear tune. Hum one note at a time, somewhere quiet.'}[e.message]||'Something went wrong. Please try again.')}
}
async function fromBlob(b){
  let d;try{d=await decode(await b.arrayBuffer())}catch{stop();view('home');say('That file would not open. Try an M4A, MP3 or WAV.');return}
  const n=d.length,x=new Float32Array(n);for(let c=0;c<d.numberOfChannels;c++){const y=d.getChannelData(c);for(let i=0;i<n;i++)x[i]+=y[i]/d.numberOfChannels}
  let p=0;for(const v of x)p=Math.max(p,Math.abs(v));let s=0;while(s<n&&Math.abs(x[s])<p*.06)s++;await take(x.slice(Math.max(0,s-Math.floor(d.sampleRate*.25))),d.sampleRate);
}
$('file').onchange=$('cap').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f){$('dMic').close();stop();hush();fromBlob(f)}};
addEventListener('dragover',e=>e.preventDefault());addEventListener('drop',e=>{e.preventDefault();const f=e.dataTransfer.files[0];if(f){stop();fromBlob(f)}});

/* ---- recording ---- */
let mr=null,rt=0;
const HOME=[$('hh').textContent,$('hp').textContent];
const blocked=t=>{$('micT').textContent=t||(own?'Tap the icon beside the web address, allow the microphone for this site, then press Record again.':'The Claude app blocks the microphone. Copy this link and open it in Chrome or Safari, where recording works.');$('link').hidden=own;$('dMic').showModal()};
$('link').onclick=async()=>{try{await navigator.clipboard.writeText(SITE);$('link').textContent='Copied'}catch{$('micT').textContent='Open this in Chrome or Safari: '+SITE}};
$('rec').onclick=async()=>{
  if(mr){if(mr.state!=='inactive'){hush();mr.stop()}return}
  stop();if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){blocked();return}
  $('rec').disabled=true;say('Allow the microphone if asked');let st;
  try{st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:true,autoGainControl:true}})}
  catch(e){$('rec').disabled=false;say('5 to 30 seconds is perfect');blocked(e.name==='NotFoundError'?'No microphone was found on this device.':'');return}
  $('rec').disabled=false;const ch=[];let ac=null,an=null,heard=0;
  try{mr=new MediaRecorder(st)}catch{st.getTracks().forEach(t=>t.stop());blocked('This browser cannot record. Use your phone’s recorder instead.');return}
  try{ac=new(window.AudioContext||webkitAudioContext)();an=ac.createAnalyser();an.fftSize=1024;ac.createMediaStreamSource(st).connect(an)}catch{}
  mr.ondataavailable=e=>{if(e.data.size)ch.push(e.data)};
  mr.onstop=()=>{clearInterval(rt);st.getTracks().forEach(t=>t.stop());ac?.close();const ty=mr.mimeType,s=(Date.now()-t0)/1000;mr=null;$('clock').textContent='Record';$('rec').setAttribute('aria-label','Record');$('rec').style.setProperty('--lv',0);[$('hh').textContent,$('hp').textContent]=HOME;
    if(s<1.5){view('home');say('That was very short. Hum for at least 5 seconds.');return}say('5 to 30 seconds is perfect');A=null;fit($('mart'));bar(.01,'Finding your melody');view('make');fromBlob(new Blob(ch,{type:ty}))};
  mr.start();const t0=Date.now(),buf=new Float32Array(1024);hist.fill(0);B.dataset.view='rec';$('hh').textContent='I’m listening';$('hp').textContent='Hum your tune. Tap the button when you’re done.';$('rec').setAttribute('aria-label','Stop and make the song');say('');
  const tk=()=>{const s=(Date.now()-t0)/1000;$('clock').textContent=mmss(s);if(an){an.getFloatTimeDomainData(buf);let e=0;for(const v of buf)e+=v*v;const l=Math.min(1,Math.sqrt(e/1024)*6);lvl+=(l-lvl)*.5;heard=Math.max(heard,l);hist.copyWithin(1,0);hist[0]=lvl;$('rec').style.setProperty('--lv',lvl.toFixed(2));if(s>4)say(heard<.02?'I can barely hear you. Move closer.':s>25?'Wrapping up at 30 seconds':'')}if(s>30&&mr?.state==='recording')mr.stop()};tk();rt=setInterval(tk,40);
};

/* ---- panels ---- */
for(const d of document.querySelectorAll('dialog')){const b=document.createElement('button');b.type='button';b.setAttribute('aria-label','Close');b.innerHTML='<svg class="i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';b.onclick=()=>d.close();d.querySelector('.dh').append(b);d.addEventListener('click',e=>{if(e.target===d)d.close()})}
for(const b of document.querySelectorAll('[data-open]'))b.onclick=()=>{$(b.dataset.open).showModal();if(b.dataset.open==='dMix')bandUI();edits();paint()};
$('art').onclick=()=>{$('dNotes').showModal();edits();paint()};
const tile=(k,p)=>`<button type="button" data-st="${k}" id="${p}-${k}" style="--k:${STYLES[k].c}"><svg viewBox="0 0 43 22" aria-hidden="true">${glyph(k)}</svg>${STYLES[k].name}</button>`,GR=[...new Set(Object.values(STYLES).map(s=>s.g))];
$('styles').innerHTML='<button type="button" id="allSt" data-open="dStyles"><svg class="i" viewBox="0 0 24 24"><rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/></svg>All '+Object.keys(STYLES).length+'</button>'+Object.keys(STYLES).map(k=>tile(k,'st')).join('');
$('grid').innerHTML=GR.map(g=>`<h3>${g}</h3><div class="tiles">${Object.keys(STYLES).filter(k=>STYLES[k].g===g).map(k=>tile(k,'sg')).join('')}</div>`).join('');
$('allSt').onclick=()=>{$('dStyles').showModal()};
for(const b of document.querySelectorAll('[data-st]'))b.onclick=()=>{$('dStyles').close();const k=b.dataset.st;if(S.style===k)return;const mine=S.layers.filter(l=>l.mine);S.style=k;S.layers=[...bandFor(k),...mine];S.seed=0;S.bpm=fitTempo(A.bpm,k);openL=-1;rechord();change(50);$('st-'+k).scrollIntoView({behavior:calm?'auto':'smooth',inline:'center',block:'nearest'})};

/* voice */
const VS={tune:['Auto-Tune',0,100],vib:['Vibrato',0,100],steady:['Steady volume',0,100],thick:['Doubling',0,100],harm:['Harmonies',0,100],air:['Brightness',0,100],body:['Warmth',0,100],space:['Reverb',0,100],echo:['Echo',0,100],drive:['Grit',0,100],char:['Voice size',-6,6]};
$('vpre').innerHTML=Object.keys(VPRE).map((n,i)=>`<button type="button" id="vp-${i}">${n}</button>`).join('');
Object.keys(VPRE).forEach((n,i)=>$('vp-'+i).onclick=()=>{S.voice=true;S.vpre=n;S.vx={...VPRE[n]};change(50)});
const row=(id,n,a,b)=>`<label class="sl"><span>${n}</span><input type="range" id="${id}" min="${a}" max="${b}"><output id="${id}O"></output></label>`;
$('vsl').innerHTML=row('v-vol','Volume',0,150)+Object.entries(VS).map(([k,[n,a,b]])=>row('v-'+k,n,a,b)).join('');
$('v-vol').oninput=e=>{S.voxVol=+e.target.value;change()};for(const k in VS)$('v-'+k).oninput=e=>{S.vx[k]=+e.target.value;S.vpre='';change()};
$('vOn').onclick=()=>{S.voice=true;change(50)};$('vOff').onclick=()=>{S.voice=false;if(!S.layers.some(l=>l.r==='melody'&&l.on))S.layers.push(mkLayer(STYLES[S.style].lead,'melody',1));change(50)};

/* band */
let openL=-1,swap=-1;const FAM=[...new Set(Object.values(I).map(q=>q.f))];
const LS={tone:['Tone',-100,100],space:['Reverb',0,100],drive:['Grit',0,100],tight:['Precision',0,100],glide:['Slide',0,100],vib:['Vibrato',0,100],pan:['Left / right',-100,100]};
const canPlay=i=>['Drums','Percussion'].includes(I[i].f)?null:Object.keys(ROLES).filter(r=>r!=='power'||I[i].f==='Guitars');
const pats={chords:['half','quarters','eighths','strum','push','off','skank','stab','lazy','bossa','hold'],pick:['updown','roll','climb','high','trem'],power:['chug','gallop','djent','drive','ring'],bass:['root','two','rock','busy','fast','sync','pump','slide','walk','tumbao','octs']};
function bandUI(){
  const el=$('band');el.textContent='';
  S.layers.forEach((l,n)=>{const q=I[l.i],d=document.createElement('div');d.className='ly'+(l.on?'':' off')+(n===openL?' open':'');
    d.innerHTML=`<div class="lh"><button type="button" class="tg" role="switch" aria-checked="${l.on}" aria-label="${q.n} on or off"><i></i></button><button type="button" class="nm" aria-expanded="${n===openL}"><b>${q.n}</b><small>${ROLES[l.r]||(l.r==='beat'?'Beat':'Rhythm')}</small></button><input type="range" min="0" max="150" step="5" value="${l.vol}" aria-label="${q.n} volume" style="--p:${l.vol/1.5}%"></div>`;
    const[tg,nm]=d.querySelectorAll('button'),v=d.querySelector('input');tg.onclick=()=>{l.on=!l.on;bandUI();change(250)};nm.onclick=()=>{openL=openL===n?-1:n;bandUI()};v.oninput=()=>{l.vol=+v.value;v.style.setProperty('--p',l.vol/1.5+'%');change()};
    if(n===openL){const x=document.createElement('div'),pl=canPlay(l.i),ks=Object.keys(LS).filter(k=>(k!=='glide'||l.r==='melody'||l.r==='bass'||l.r==='answer')&&(k!=='vib'||pl&&l.r!=='bass'&&l.r!=='power')&&(k!=='pan'||l.r!=='power'));x.className='lx';
      x.innerHTML=(pl?`<div class="chips">${pl.map(r=>`<button type="button" data-r="${r}" aria-pressed="${l.r===r}">${ROLES[r]}</button>`).join('')}</div>`:'')+ks.map(k=>`<label class="sl"><span>${LS[k][0]}</span><input type="range" data-k="${k}" min="${LS[k][1]}" max="${LS[k][2]}" value="${l[k]}" style="--p:${(l[k]-LS[k][1])/(LS[k][2]-LS[k][1])*100}%"><output>${l[k]}</output></label>`).join('')+`<div class="lb"><button type="button" class="btn" data-a="swap">Swap</button>${pats[l.r]?'<button type="button" class="btn" data-a="pat">New rhythm</button>':''}${pl&&l.r!=='power'?'<button type="button" class="btn" data-a="down">Lower</button><button type="button" class="btn" data-a="up">Higher</button>':''}<button type="button" class="btn" data-a="del">Remove</button></div>`;
      x.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.r){l.r=b.dataset.r;l.p=null;l.mine=true}const a=b.dataset.a;
        if(a==='swap'){swap=n;$('dAdd').showModal();return}if(a==='pat'){const L=pats[l.r];l.p=L[(L.indexOf(l.p||defPat(l.r))+1)%L.length]}if(a==='up')l.oct=Math.min(2,l.oct+1);if(a==='down')l.oct=Math.max(-2,l.oct-1);if(a==='del'){S.layers.splice(n,1);openL=-1}bandUI();change(250)};
      x.oninput=e=>{const k=e.target.dataset.k;if(!k)return;l[k]=+e.target.value;e.target.style.setProperty('--p',(l[k]-LS[k][1])/(LS[k][2]-LS[k][1])*100+'%');e.target.nextElementSibling.textContent=l[k];change()};d.append(x)}
    el.append(d)});
  $('add').disabled=S.layers.length>=12;$('add').lastChild.textContent=S.layers.length>=12?'12 is the limit':'Add an instrument';
}
$('cat').innerHTML=FAM.map(f=>`<h3>${f}</h3><div class="chips">${Object.keys(I).filter(k=>I[k].f===f).map(k=>`<button type="button" data-i="${k}">${I[k].n}</button>`).join('')}</div>`).join('');
$('add').onclick=()=>{swap=-1;$('dAdd').showModal()};
$('find').oninput=e=>{const t=e.target.value.trim().toLowerCase();for(const h of $('cat').querySelectorAll('h3')){let any=0;for(const b of h.nextElementSibling.children){b.hidden=!(b.textContent+' '+h.textContent).toLowerCase().includes(t);any|=!b.hidden}h.hidden=!any}};
let pc=null;async function taste(i){try{pc=pc||new(window.AudioContext||webkitAudioContext)();pc.resume();const k=I[i].k;if(k==='synth')return;await loadKit([k]);const K=KIT[k],h=HITS[i]?HITS[i].s:PERC[i]?Object.values(PERC[i][0])[0]:null,n=h?K.notes.indexOf(h):K.notes.length>>1,s=pc.createBufferSource(),g=pc.createGain();s.buffer=cacheBuf[k];s.connect(g);g.connect(pc.destination);g.gain.value=.5;g.gain.setTargetAtTime(0,pc.currentTime+1,.12);s.start(0,K.at[n],1.6)}catch{}}
$('cat').onclick=e=>{const i=e.target.dataset.i;if(!i)return;taste(i);if(swap>=0){const l=S.layers[swap];l.i=i;if(!canPlay(i)||!canPlay(i).includes(l.r)||l.r==='beat'||l.r==='perc'){l.r=I[i].r;l.p=null}l.mine=true}else{S.layers.push({...mkLayer(i,null,1),mine:true});openL=S.layers.length-1}swap=-1;$('dAdd').close();bandUI();change(50);if(openL===S.layers.length-1)$('band').lastChild.scrollIntoView({block:'nearest'})};
$('flat').onclick=()=>{S.layers=bandFor(S.style);openL=-1;bandUI();change(50)};

/* melody */
$('shapes').innerHTML=Object.entries(SHAPES).map(([k,q])=>`<button type="button" id="sh-${k}">${q.n}</button>`).join('');
for(const k in SHAPES)$('sh-'+k).onclick=()=>{S.mel=k;sel=-1;rechord();change(50)};$('mamt').oninput=e=>{S.mamt=+e.target.value;rechord();change()};

$('chd').onclick=()=>{const was=A.chords.map(chordName).join();for(let i=0;i<12;i++){S.seed++;rechord();if(A.chords.map(chordName).join()!==was)break}change(50)};
$('bpm').oninput=e=>{S.bpm=+e.target.value;change()};$('key').oninput=e=>{S.key=+e.target.value;change()};
const sl=(i,v,t)=>{const e=$(i);e.value=v;e.style.setProperty('--p',(v-e.min)/(e.max-e.min)*100+'%');$(t[0]).textContent=t[1]};
function ui(){
  const D=STYLES[S.style];tint(D.c);$('tag').textContent=D.name;for(const b of document.querySelectorAll('[data-st]'))press(b,b.dataset.st===S.style);
  press($('vOn'),S.voice);press($('vOff'),!S.voice);Object.keys(VPRE).forEach((n,i)=>press($('vp-'+i),S.voice&&S.vpre===n));sl('v-vol',S.voxVol,['v-volO',S.voxVol+'%']);for(const k in VS){const v=S.vx[k]??VOX[k];sl('v-'+k,v,['v-'+k+'O',k==='tune'?v>92?'Hard':v<8?'Off':v+'%':k==='char'?v?v>0?'Smaller':'Bigger':'Mine':v+'%'])}$('vsl').classList.toggle('dim',!S.voice);
  for(const k in SHAPES)press($('sh-'+k),S.mel===k);sl('mamt',S.mamt,['mamtO',S.mamt<34?'A little':S.mamt<67?'Medium':'A lot']);$('mamtL').hidden=S.mel==='mine';{const n=A.notes.filter((k,i)=>k.midi!==A.src[i]?.midi).length,t=A.notes.filter((k,i)=>k.pos!==A.src[i]?.pos).length;$('shD').textContent=SHAPES[S.mel].d+(S.mel==='mine'?'':n||t?` Changed ${n} of ${A.notes.length} notes${t?' and the timing of '+t:''}.`:' Your tune already does this, so nothing changed.')}
  sl('bpm',S.bpm,['bpmO',S.bpm+' BPM']);sl('key',S.key,['keyO',nn(A.key.root+S.key)+(A.key.mode==='minor'?' min':' maj')]);$('chs').textContent=A.chords.map(c=>chordName(shifted(c))).join('  ');
  $('ace').textContent=`task_type="cover"\nsrc_audio="${fname()}.wav"\naudio_cover_strength=0.7\ncaption="${D.cap}, ${S.bpm} BPM, ${nn(A.key.root+S.key)} ${A.key.mode}"`;edits();
}
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('ace').textContent);$('copy').textContent='Copied'}catch{$('copy').textContent='Select the text to copy it'}setTimeout(()=>$('copy').textContent='Copy settings',2000)};

/* ---- fixing notes ---- */
function edits(){for(const b of['up','down','del'])$(b).disabled=sel<0;$('undo').disabled=!undo.length;$('ename').textContent=sel<0?'The white line is what you sang. Dashed boxes show notes that moved. Tap a block to change it.':'Selected: '+nn(A.notes[sel].midi+S.key);$('roll').setAttribute('aria-label','Notes: '+(A?A.notes.map(k=>nn(k.midi+S.key)).join(', '):''))}
$('roll').onclick=e=>{const r=$('roll').getBoundingClientRect(),p=(e.clientX-r.left-geo.L)/(geo.w-2*geo.L)*geo.T,m=geo.hi-(e.clientY-r.top-geo.top)/geo.bh+.5;let b=-1,bd=1e9;A.notes.forEach((k,i)=>{const dx=Math.max(0,k.pos-p,p-k.pos-k.len),d=dx*4+Math.abs(m-k.midi);if(dx<1.5&&d<bd){bd=d;b=i}});sel=b===sel?-1:b;edits();paint()};
const keep=()=>undo.push(A.src.map(k=>({...k}))),after=()=>{rechord();edits();change(900)},move=d=>{keep();const k=A.src[sel];k.midi=A.notes[sel].midi+d;k.edited=true;after()};
$('up').onclick=()=>move(1);$('down').onclick=()=>move(-1);$('del').onclick=()=>{if(A.notes.length<4)return;keep();A.src.splice(sel,1);sel=-1;after()};$('undo').onclick=()=>{A.src=undo.pop();sel=-1;after()};

/* ---- your songs, kept in this browser ---- */
let count=0;const db=new Promise(ok=>{try{const r=indexedDB.open('flash-songs',1);r.onupgradeneeded=()=>r.result.createObjectStore('songs',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>ok(null)}catch{ok(null)}});
const store=async(m,f)=>{const d=await db;if(!d)return null;return new Promise(ok=>{try{const q=f(d.transaction('songs',m).objectStore('songs'));q.onsuccess=()=>ok(q.result??true);q.onerror=()=>ok(null)}catch{ok(null)}})};
async function keepSong(){if(isDemo||!A||!id)return;const pcm=Int16Array.from(memo,v=>Math.max(-1,Math.min(1,v))*32767);await store('readwrite',s=>s.put({id,title:$('title').value||'My song',at:+id.slice(1),sr:msr,pcm,A,S}));library()}
$('title').onchange=()=>{keepSong();ui()};$('title').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
const mini=(A,c)=>{const N=A.notes,T=A.bars*16,m=N.map(k=>k.midi),lo=Math.min(...m),r=Math.max(4,Math.max(...m)-lo);return`<svg viewBox="0 0 56 56" aria-hidden="true"><rect width="56" height="56" fill="${c}"/>${N.map(k=>`<rect x="${(6+k.pos/T*44).toFixed(1)}" y="${(42-(k.midi-lo)/r*30).toFixed(1)}" width="${Math.max(2,k.len/T*44-1).toFixed(1)}" height="4.5" rx="2" fill="#14090b"/>`).join('')}</svg>`};
async function library(){
  const L=await store('readonly',s=>s.getAll());const all=Array.isArray(L)?L.sort((a,b)=>b.at-a.at):[];count=all.length;$('lib').hidden=!count;$('list').textContent='';
  for(const s of all){const li=document.createElement('li'),g=document.createElement('button'),x=document.createElement('button'),t=document.createElement('span'),b=document.createElement('b'),m=document.createElement('small');g.type=x.type='button';g.className='go';x.className='x';g.innerHTML=mini(s.A,(STYLES[s.S.style]||STYLES.lofi).c);b.textContent=s.title;m.textContent=(STYLES[s.S.style]?.name||'')+', '+new Date(s.at).toLocaleDateString(undefined,{day:'numeric',month:'short'});t.append(b,m);g.append(t);x.textContent='Delete';x.setAttribute('aria-label','Delete '+s.title);
    g.onclick=()=>open(s);x.onclick=async()=>{if(x.dataset.sure){await store('readwrite',q=>q.delete(s.id));library()}else{x.dataset.sure=1;x.textContent='Sure?';x.style.color='#fff';setTimeout(()=>{delete x.dataset.sure;x.textContent='Delete';x.style.color=''},3000)}};li.append(g,x);$('list').append(li)}
}
function open(s){stop();hush();reset();S=wake(s.S);A=s.A;id=s.id;isDemo=false;msr=s.sr;memo=Float32Array.from(s.pcm,v=>v/32767);mpeaks=peakOf(memo);url(mu,wav([memo],msr));$('title').value=s.title;want=true;bar(.4,'Tuning the instruments');ui();view('make');make()}
async function sample(){
  stop();reset();isDemo=true;id=null;S=fresh();
  try{A=await(await fetch('demo.json')).json()}catch{say('The sample could not load. Check your connection.');return}
  memo=demoHum();msr=44100;S.bpm=fitTempo(A.bpm,'lofi');rechord();P0=plan(A,S);mpeaks=peakOf(memo);url(mu,wav([memo],msr));$('title').value='Sample song';peaks=new Float32Array(220).fill(.3);au.src='sounds/demo.mp3';ui();view('song');start();note('A made-up, off-key hum. Tap Memo to hear where it started.');
  const me=job;try{const b=await decode(await(await fetch('sounds/demo.mp3')).arrayBuffer());if(me===job&&!song){peaks=peakOf(b.getChannelData(0));paint()}}catch{}
}
$('demo').onclick=sample;
const tour=()=>Tour.start(done=>note(done?'That’s everything. Tap ? to see it again.':'Tap ? whenever you want the tour.'));$('help').onclick=tour;
const home=()=>{if(mr)return;Tour.end();stop();job++;view('home');library();say('5 to 30 seconds is perfect')};$('logo').onclick=home;$('new').onclick=home;

/* ---- saving ---- */
const fname=()=>($('title').value||'my song').normalize('NFD').replace(/[^\w -]/g,'').trim().replace(/\s+/g,'-').toLowerCase()||'my-song';
const SB=['share','mp3','wav','mid','zip'],lock=v=>SB.forEach(i=>$(i).disabled=v);let dls=null;
if(own){dls={save:async({filename,data})=>{const a=document.createElement('a');a.href=URL.createObjectURL(data);a.download=filename;B.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}};$('wav').hidden=$('mid').hidden=false;
  try{$('share').hidden=!navigator.canShare?.({files:[new File(['x'],'a.mp3',{type:'audio/mpeg'})]})}catch{}
  if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{})}
else{$('zip').hidden=false;lock(true);(async()=>{try{dls=await window.claude?.use?.('downloads')}catch{}if(dls)lock(false);else $('saveMsg').textContent='Saving isn’t available in this view.'})()}
async function ensure(){if(!song&&!busy)make();while(busy||again)await new Promise(r=>setTimeout(r,120));if(!song)throw Error('no song')}
async function save(ext,build){if(!dls)return;lock(true);const m=$('saveMsg');try{m.textContent='Preparing your file…';await ensure();await dls.save({filename:fname()+'.'+ext,data:await build()});m.textContent='Saved'}catch(e){m.textContent={declined:'Not saved',host_unavailable:'This app can’t save files. Open the page in a browser.',rate_limited:'Another save is still open.'}[e.code]||'That didn’t save. Try again.';if(!e.code)console.error(e)}lock(false)}
const script=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(Error('script'));B.append(s)});
async function mp3(){
  if(song.mp3)return song.mp3;if(!window.lamejs)await script('lame.min.js');
  const b=song.buf,e=new lamejs.Mp3Encoder(2,b.sampleRate,192),[l,r]=[0,1].map(c=>Int16Array.from(b.getChannelData(c),v=>Math.max(-1,Math.min(1,v))*32767)),o=[];
  for(let i=0,k=0;i<l.length;i+=1152,k++){const q=e.encodeBuffer(l.subarray(i,i+1152),r.subarray(i,i+1152));if(q.length)o.push(new Uint8Array(q));if(k%200===0){$('saveMsg').textContent='Making the MP3, '+Math.round(i/l.length*100)+'%';await new Promise(z=>setTimeout(z))}}
  const q=e.flush();if(q.length)o.push(new Uint8Array(q));return song.mp3=new Blob(o,{type:'audio/mpeg'});
}
async function zip(files){
  const tb=new Uint32Array(256).map((_,n)=>{for(let k=0;k<8;k++)n=n&1?0xEDB88320^n>>>1:n>>>1;return n}),crc=a=>{let c=-1;for(let i=0;i<a.length;i++)c=tb[(c^a[i])&255]^c>>>8;return(c^-1)>>>0},parts=[],cd=[];let off=0,sz=0;
  for(const[n,b]of files){const a=new Uint8Array(await b.arrayBuffer()),nm=new TextEncoder().encode(n),c=crc(a);
    const mk=(sig,x)=>{const h=new DataView(new ArrayBuffer(x?46:30));let p=0;const w2=v=>{h.setUint16(p,v,true);p+=2},w4=v=>{h.setUint32(p,v,true);p+=4};w4(sig);if(x)w2(20);w2(20);w2(0);w2(0);w2(0);w2(0x5A21);w4(c);w4(a.length);w4(a.length);w2(nm.length);w2(0);if(x){w2(0);w2(0);w2(0);w4(0);w4(off)}return h.buffer};
    parts.push(mk(0x04034b50),nm,a);cd.push(mk(0x02014b50,true),nm);off+=30+nm.length+a.length;sz+=46+nm.length}
  const e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,sz,true);e.setUint32(16,off,true);return new Blob([...parts,...cd,e.buffer],{type:'application/zip'});
}
const mid=()=>midiFile(song.ev,song.bpm);
$('mp3').onclick=()=>save('mp3',mp3);$('wav').onclick=()=>save('wav',()=>song.wav);$('mid').onclick=()=>save('mid',mid);$('zip').onclick=()=>save('zip',()=>zip([[fname()+'.wav',song.wav],[fname()+'.mid',mid()]]));
// Browsers want a fresh tap to share, so if making the MP3 took too long the button asks for one more.
$('share').onclick=async()=>{lock(true);const m=$('saveMsg');try{await ensure();const f=new File([await mp3()],fname()+'.mp3',{type:'audio/mpeg'});m.textContent='';await navigator.share({files:[f],title:$('title').value})}catch(e){m.textContent=e.name==='AbortError'?'':e.name==='NotAllowedError'?'Your song is ready. Tap Share again.':'Sharing didn’t work. Save the MP3 instead.'}lock(false)};

const ro=new ResizeObserver(()=>paint());for(const c of['wave','acv','scrub','roll','mart'])ro.observe($(c));document.fonts?.ready.then(()=>paint());
window._t={get A(){return A},get S(){return S},get busy(){return busy||again},get song(){return song}};
library();view('home');requestAnimationFrame(loop);
}
