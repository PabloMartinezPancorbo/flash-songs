// band.js: retunes the voice, plays the band, mixes and masters. Everything is rendered offline, faster than real time.
'use strict';
const KIT={"piano":{"slot":5.3,"len":5,"notes":[36,40,44,48,52,56,60,64,68,72,76,80,84]},"bass":{"slot":3.8,"len":3.5,"notes":[28,31,34,37,40,43,46,49]},"acoustic":{"slot":4.3,"len":4,"notes":[40,44,48,52,56,60,64,68,72]},"electric":{"slot":4.3,"len":4,"notes":[40,45,48,51,54,57,60,63,66,69,72,75]},"violin":{"slot":6.3,"len":6,"notes":[55,60,64,67,72,76,79,84]},"lowstr":{"slot":6.3,"len":6,"notes":[36,40,44,49,52,56,59]},"sax":{"slot":5.3,"len":5,"notes":[49,52,55,59,61,64,67,71,85,76,81]},"flute":{"slot":5.3,"len":5,"notes":[60,64,69,72,76,81,84]},"horn":{"slot":5.3,"len":5,"notes":[36,39,43,50,53,57,60,74,77]},"drums":{"slot":2.2,"len":2,"notes":["bd10","bd12","bd14","bd17","sd11","sd13","sd14","cp10","hh12","hh13","hh11","oh12","rim10","cr11","lt10","ht10","rd10"]}};

const Rate=44100,cacheBuf={};
let decoder=null;
const dec=()=>decoder||(decoder=new OfflineAudioContext(1,1,Rate));
const decode=ab=>new Promise((ok,no)=>{const p=dec().decodeAudioData(ab,ok,no);if(p&&p.catch)p.catch(no)});
async function loadKit(names){
  await Promise.all(names.map(async n=>{
    if(cacheBuf[n])return cacheBuf[n];
    const r=await fetch('sounds/'+n+'.mp3');if(!r.ok)throw Error('sound '+n);
    const b=await decode(await r.arrayBuffer()),x=b.getChannelData(0),k=KIT[n];
    // Each note sits in a fixed slot; find where it really starts, since decoders add different padding.
    k.at=k.notes.map((_,i)=>{const s=Math.floor(i*k.slot*Rate),e=Math.min(x.length,s+Math.floor(.4*Rate));let p=0;for(let j=s+2000;j<e;j++)p=Math.max(p,Math.abs(x[j]));let j=s+2000;while(j<e&&Math.abs(x[j])<p*.04)j++;return Math.max(0,j/Rate-.004)});
    cacheBuf[n]=b;
  }));
}

/* ---------- Your voice, in tune and in time (TD-PSOLA: keeps the character of the voice while moving its pitch) ---------- */
function voicePlan(x,sr,A,u,shift){
  const N=A.notes,F=A.F,hop=F.hop,pre=.3;
  const an=[[Math.max(0,N[0].on-.12),N[0].pos*u-.12]];
  N.forEach((k,i)=>{
    const o=k.pos*u,e=(k.pos+k.len)*u,nx=N[i+1];
    an.push([k.on,o]);
    let so=k.off,eo=Math.max(o+.06,e-.02);if(nx){so=Math.min(so,nx.on-.005);eo=Math.min(eo,nx.pos*u-.005)}
    if(so>k.on+.02&&eo>o+.02)an.push([so,eo]);
  });
  const l=an[an.length-1];an.push([l[0]+.15,l[1]+.15]);
  const pts=[an[0]];for(const p of an.slice(1)){const q=pts[pts.length-1];if(p[0]>q[0]+.001&&p[1]>q[1]+.001)pts.push(p)}
  // Smoothed copy, to put pitch marks on the same point of every cycle.
  const m=new Float32Array(x.length),a=1-Math.exp(-2*Math.PI*600/sr);let z=0,z2=0;for(let i=0;i<x.length;i++){z+=a*(x[i]-z);z2+=a*(z-z2);m[i]=z2}
  const nf=F.pitch.length,top=Math.max(...F.loud),ok=t=>t>=0&&t<nf&&F.conf[t]>.4&&F.loud[t]>top-38;
  const marks=[],per=[],vo=[];let p=0;
  while(p<x.length){
    const t=Math.round(p/sr/hop);
    if(ok(t)){
      const T=sr/F.pitch[t],fresh=!marks.length||!vo[vo.length-1];
      let c=p,lo=Math.floor(p-(fresh?0:T*.18)),hi=Math.ceil(p+(fresh?T:T*.18)),b=-1e9;
      for(let i=Math.max(0,lo);i<Math.min(x.length,hi);i++)if(m[i]>b){b=m[i];c=i}
      if(marks.length&&c<=marks[marks.length-1])c=marks[marks.length-1]+Math.max(8,Math.floor(T*.8));
      marks.push(c);per.push(T);vo.push(true);p=c+T;
    }else{marks.push(Math.floor(p));per.push(sr*.006);vo.push(false);p+=sr*.006}
  }
  const med=N.map(k=>k.raw+A.tune);
  return{pts,marks,per,vo,F,N,med,pre,len:Math.ceil((pre+pts[pts.length-1][1]+.05)*sr),x,sr,u,shift,top};
}
// toNote maps a note to the pitch to sing; keep is how much of the natural wobble stays.
function sing(P,toNote,keep=.4,cents=0){
  const {pts,marks,per,vo,F,N,med,pre,x,sr,u}=P,y=new Float32Array(P.len),hop=F.hop;
  const tg=N.map((k,i)=>toNote(k,i)+P.shift+cents/100);
  let s=0,k=0,mi=0,cur=null,t=pts[0][1];const end=pts[pts.length-1][1];
  while(t<end){
    while(s<pts.length-2&&t>=pts[s+1][1])s++;
    const a=pts[s],b=pts[s+1],src=a[0]+(t-a[1])*(b[0]-a[0])/(b[1]-a[1]),q=src*sr;
    while(mi<marks.length-1&&Math.abs(marks[mi+1]-q)<=Math.abs(marks[mi]-q))mi++;
    while(k<N.length-1&&t>=N[k+1].pos*u-.02)k++;
    const T=per[mi];let O=T,g=1;
    if(vo[mi]){
      const f=Math.min(F.pitch.length-1,Math.round(src/hop)),dev=F.conf[f]>.5?Math.max(-1.2,Math.min(1.2,hz2m(F.pitch[f])-med[k])):0;
      const want=tg[k]+dev*keep;cur=cur===null?want:cur+(want-cur)*Math.min(1,T/sr/.018);
      O=sr/m2hz(cur);g=Math.min(1.5,Math.max(.6,Math.sqrt(O/T)));
    }else{const f=Math.min(F.pitch.length-1,Math.round(src/hop));g=F.loud[f]<P.top-30?.0:.5}
    if(g>0){const h=Math.ceil(T),c=Math.round((t+pre)*sr),m=marks[mi];
      for(let i=-h;i<=h;i++){const o=c+i,j=m+i;if(o>=0&&o<y.length&&j>=0&&j<x.length)y[o]+=x[j]*g*(.5+.5*Math.cos(Math.PI*i/h))}}
    t+=O/sr;
  }
  let e=0,n=0;for(let i=0;i<y.length;i+=4)if(Math.abs(y[i])>.005){e+=y[i]*y[i];n++}
  const gg=.13/Math.sqrt(e/(n||1)+1e-9);for(let i=0;i<y.length;i++)y[i]*=gg;
  return y;
}

/* ---------- Styles ---------- */
const STYLES={
  lofi:{name:'Lo-fi',lo:66,hi:96,swing:.17,kit:['drums','bass','piano'],lead:'piano',cap:'lo-fi hip hop, dusty drums, warm Rhodes, mellow bass, vinyl crackle, relaxed'},
  pop:{name:'Pop',lo:84,hi:128,swing:0,kit:['drums','bass','piano','acoustic'],lead:'electric',cap:'modern pop, tight punchy drums, bright piano, acoustic guitar, wide synth pads, big chorus'},
  dance:{name:'Dance',lo:112,hi:128,swing:0,kit:['drums','piano'],lead:'synth',cap:'melodic house, four on the floor kick, sidechained supersaw chords, deep sub bass, bright pluck'},
  acoustic:{name:'Acoustic',lo:70,hi:116,swing:.06,kit:['drums','bass','acoustic','violin'],lead:'violin',cap:'intimate acoustic folk pop, fingerpicked and strummed guitar, soft percussion, warm strings'},
  film:{name:'Cinematic',lo:60,hi:96,swing:0,kit:['drums','piano','violin','lowstr','horn'],lead:'violin',cap:'cinematic orchestral, soaring strings, french horns, felt piano, deep toms, emotional build'}
};
// Starting balance in dB, set by measuring each part on its own.
const BAL={lofi:{drums:-5,bass:-6,chords:-2,lead:-2.5,voice:-6.5},pop:{drums:-4,bass:-7,chords:-1,lead:2,voice:-6.5},dance:{drums:-2.5,bass:-11,chords:5,lead:3.5,voice:-6.5},acoustic:{drums:-7,bass:-6,chords:2.5,lead:1.5,voice:-6},film:{drums:-8.5,bass:-5,chords:5,lead:2.5,voice:-7}};
const LEADS={piano:'Piano',electric:'Electric guitar',violin:'Violin',sax:'Sax',flute:'Flute',synth:'Synth'};
const RANGE={piano:[64,79],electric:[60,74],violin:[64,81],sax:[56,72],flute:[67,82],synth:[64,79]};
function fitTempo(bpm,st){const s=STYLES[st];let b=bpm;while(b<s.lo*.94)b*=2;while(b>s.hi*1.06)b/=2;if(b<s.lo*.94)b=Math.abs(b-s.lo)<Math.abs(b*2-s.hi)?s.lo:s.hi;return Math.round(b)}

function plan(A,S){
  const st=S.style,L=A.bars,bar=240/S.bpm,min=L<=4?4:L,rep=min/L,sec=[],add=(name,lv,bars,from=0)=>sec.push({name,lv,bars,from});
  const phr=min*bar,intro=bar>3?2:4;
  add('Intro',0,Math.min(intro,min));add('Verse',1,min);add('Chorus',2,min);
  if(phr*4+intro*bar*2<80){add('Break',1.5,min/2>=2?min/2:2);add('Finale',3,min)}else if(phr*3<80)add('Finale',3,min);
  add('Outro',0,2);let b=0;for(const s of sec){s.at=b;b+=s.bars}
  return{sec,bars:b,bar,u:bar/16,secs:b*bar+3.2,rep};
}

async function renderSong(A,S,x,sr,tick=()=>{}){
  const st=S.style,D=STYLES[st],P=plan(A,S),{bar,u}=P,r=rng(S.seed*31+7),L=A.bars,lead=S.lead,useV=S.voice&&x;
  await loadKit([...new Set([...D.kit,...(lead!=='none'&&lead!=='synth'?[lead]:[])])]);tick(.12);
  const C=new OfflineAudioContext(2,Math.ceil(P.secs*Rate),Rate),ev={melody:[],chords:[],bass:[]};
  const G=(v=1,to)=>{const g=C.createGain();g.gain.value=v;if(to)g.connect(to);return g};
  const Q=(type,f,q,g,to)=>{const b=C.createBiquadFilter();b.type=type;b.frequency.value=f;if(q)b.Q.value=q;if(g)b.gain.value=g;b.connect(to);return b};
  const comp=(th,ra,at,re,to)=>{const c=C.createDynamicsCompressor();c.threshold.value=th;c.ratio.value=ra;c.attack.value=at;c.release.value=re;c.knee.value=8;c.connect(to);return c};
  const curve=k=>{const a=new Float32Array(2049);for(let i=0;i<2049;i++){const v=i/1024-1;a[i]=Math.tanh(k*v)/Math.tanh(k)}return a};
  const pan=(p,to)=>to.b?{...to,p}:(()=>{if(!C.createStereoPanner)return to;const n=C.createStereoPanner();n.pan.value=p;n.connect(to);return n})();
  const dark=(f,to)=>({...to,fc:f});
  // Notes are mixed by hand into plain arrays; the browser then only runs the effects. Hundreds of audio nodes would take a phone far longer.
  const LEN=Math.ceil(P.secs*Rate),dry={};
  for(const[k,n]of[['drums',1],['bass',1],['chords',2],['lead',2]])dry[k]=Array.from({length:n},()=>new Float32Array(LEN));
  // Master chain
  const out=comp(-16,2,.02,.2,C.destination),sat=C.createWaveShaper();sat.curve=curve(1.15);sat.connect(out);
  const air=Q('highshelf',9000,0,st==='lofi'?-7:1.5,sat),mst=Q('highpass',28,.7,0,air);
  const duck=G(1,mst); // everything the kick pushes down
  const bal=BAL[st],bus={};for(const[k,to]of[['drums',mst],['bass',duck],['chords',duck],['lead',duck],['voice',mst]])bus[k]=G(S.mix[k]*10**(((bal[k]||0)+(k==='lead'&&!useV?4:0))/20),to);
  // Reverb: a made-up room, one second to three
  const rs=st==='film'?3.1:st==='dance'?2.2:st==='lofi'?1.3:1.8,ir=C.createBuffer(2,Math.floor(rs*Rate),Rate);
  for(let c=0;c<2;c++){const d=ir.getChannelData(c);let z=0;for(let i=0;i<d.length;i++){const q=i/d.length,k=.75-.6*q;z+=k*((r()*2-1)-z);d[i]=z*Math.exp(-6.2*q)*Math.min(1,i/500)}}
  const rv=C.createConvolver();rv.buffer=ir;const rin=Q('highpass',260,.7,0,rv),rout=G(.95,duck);rv.connect(rout);
  const dl=C.createDelay(2);dl.delayTime.value=u*6;const fb=G(.32),dlp=Q('lowpass',3200,.7,0,fb);dl.connect(dlp);fb.connect(dl);const dout=G(.55,pan(.35,duck));dl.connect(dout);dout.connect(rin);
  const send=(n,v,to=rin)=>{const g=G(v,to);n.connect(g)};
  const chB={b:'chords'},ldB={b:'lead'},drB={b:'drums'},bsB={b:'bass'};
  const into={chords:bus.chords,lead:bus.lead,drums:comp(-14,3,.006,.12,bus.drums),bass:comp(-18,4,.01,.15,bus.bass)};
  send(bus.chords,st==='film'?.4:.2);send(bus.lead,.26);send(bus.lead,.16,dl);send(bus.drums,st==='film'?.3:.07);
  // Players
  // Writes n samples of f(i) from time t into a bus, with pan and an optional low-pass.
  function put(to,t,n,f,fc0=0,fc1=0,ftau=.2){
    const d=dry[to.b],a=Math.round(Math.max(0,t)*Rate),e=Math.min(LEN-a,n),th=((to.p||0)+1)*Math.PI/4,st2=d.length===2,gl=st2?Math.cos(th)*1.414:1,gr=Math.sin(th)*1.414,L0=d[0],R0=d[1];
    const f0=fc0||to.fc||0,f1=fc1||f0;let k=0,z1=0,z2=0;
    for(let i=0;i<e;i++){
      let v=f(i);
      if(f0){if(!(i&63)){const q=f1+(f0-f1)*Math.exp(-i/Rate/ftau);k=1-Math.exp(-2*Math.PI*Math.min(q*1.5,20000)/Rate)}z1+=k*(v-z1);z2+=k*(z1-z2);v=z2}
      if(st2){L0[a+i]+=v*gl;R0[a+i]+=v*gr}else L0[a+i]+=v;
    }
  }
  function play(k,m,t,d,v,to,{atk=.003,rel=.12,off=0,cut=0,det=0}={}){
    const K=KIT[k];let i=0;K.notes.forEach((q,j)=>{if(Math.abs(q-m)<Math.abs(K.notes[i]-m))i=j});
    const x=cacheBuf[k].getChannelData(0),r0=2**((m-K.notes[i]+det/100)/12),rt=r0*cacheBuf[k].sampleRate/Rate,p0=(K.at[i]+off)*cacheBuf[k].sampleRate;
    d=Math.max(atk,Math.min(d,(K.len-off-.1)/r0-rel));const A1=atk*Rate,D1=d*Rate,R1=rel*Rate;
    put(cut?{...to,fc:cut}:to,t,Math.floor(D1+R1),n=>{const p=p0+n*rt,j=p|0,q=p-j,a=x[j-1]||0,b=x[j]||0,c=x[j+1]||0,e=x[j+2]||0; // cubic interpolation
      const s=b+.5*q*(c-a+q*(2*a-5*b+4*c-e+q*(3*(b-c)+e-a)));return s*v*(n<A1?n/A1:n<D1?1:1-(n-D1)/R1)});
  }
  function hit(n,t,v,to=drB,rate=1){const K=KIT.drums,B=cacheBuf.drums,x=B.getChannelData(0),rt=rate*B.sampleRate/Rate,p0=K.at[K.notes.indexOf(n)]*B.sampleRate;
    put(to,t,Math.floor(1.95*Rate/rate),i=>{const p=p0+i*rt,j=p|0;return((x[j]||0)+(p-j)*((x[j+1]||0)-(x[j]||0)))*v})}
  function osc(type,m,t,d,v,to,{atk=.005,rel=.1,det=0,dec=0,from=0,f0=0,f1=0}={}){
    const A1=atk*Rate,D1=Math.floor(d*Rate),kd=dec?Math.exp(-1/(dec*Rate)):1,kr=Math.exp(-3/(rel*Rate)),base=m2hz(m+det/100)/Rate;let ph=type==='sine'||type==='triangle'?0:r(),e=1,z=1;
    put(to,t,D1+Math.floor(rel*2*Rate),i=>{
      const dt=from&&i<1544?base*2**(from*(1-i/1544)/12):base;ph+=dt;if(ph>=1)ph-=1;
      if(i>A1&&dec)e*=kd;if(i>D1)z*=kr;let y;
      if(type==='sine')y=Math.sin(2*Math.PI*ph);else if(type==='triangle')y=1-4*Math.abs(ph-.5);
      else{y=2*ph-1;if(ph<dt){const q=ph/dt;y-=q+q-q*q-1}else if(ph>1-dt){const q=(ph-1)/dt;y-=q*q+q+q+1}} // saw with the harsh edge rounded off
      return y*v*Math.min(1,i/A1)*(dec?.25+.75*e:1)*z},f0,f1,.18);
  }
  // Electric piano: one sine shaking another
  function rhodes(m,t,d,v,to){
    const f=m2hz(m)*2*Math.PI/Rate,D1=d*Rate,k1=Math.exp(-1/(.28*Rate)),k2=Math.exp(-1/(.7*Rate)),k3=Math.exp(-1/(.07*Rate)),k4=Math.exp(-1/(.04*Rate));let a=1,b=1,c=1,e=1;
    put(to,t,Math.floor(D1+.4*Rate),i=>{a*=k1;b*=k2;e*=k4;if(i>D1)c*=k3;return v*(Math.sin(f*i+(.12+(3.3*v-.12)*a)*Math.sin(f*i))*(.3+.7*b)+.12*e*Math.sin(4*f*i))*c*Math.min(1,i/180)});
  }
  const hum=a=>(r()-.5)*2*a,sw=s=>(s%4===2?D.swing*2:s%2?D.swing:0)*u;
  const T=(b,s)=>b*bar+s*u+sw(s);
  const chAt=b=>A.chords[((b%L)+L)%L];
  // Voicing: keep every chord near the last one
  let last=null;const voic=A.chords.map(c=>{
    const base=[c.root+S.key,c.root+S.key+(c.q==='m'?3:4),c.root+S.key+7],opt=[];
    for(let i=0;i<3;i++)for(let o=3;o<6;o++){const v=base.map((x,j)=>x+12*o+(j<i?12:0)).sort((a,b)=>a-b);opt.push(v)}
    const sc=v=>{const mid=(v[0]+v[1]+v[2])/3;return Math.abs(mid-60)*.5+(last?v.reduce((a,x,j)=>a+Math.abs(x-last[j]),0):0)};
    return last=opt.sort((a,b)=>sc(a)-sc(b))[0];
  });
  const bassOf=c=>{let m=(c.root+S.key+120)%12+24;if(m<28)m+=12;return m}; // E1 to E♭2
  const seven=c=>c.q==='m'?10:(A.key.root===c.root&&A.key.mode==='major')||(A.key.mode==='major'&&(A.key.root+5)%12===c.root)||(A.key.mode==='minor'&&((A.key.root+3)%12===c.root||(A.key.root+8)%12===c.root))?11:10;
  const kicks=[];
  const K=(t,v,n)=>{hit(n,t,v);kicks.push([t,v])};

  /* ----- the band ----- */
  for(const s of P.sec)for(let i=0;i<s.bars;i++){
    await new Promise(q=>setTimeout(q)); // let the screen breathe between bars
    const b=s.at+i,ci=(s.name==='Outro'?(i?0:L-1):i%L),c=s.name==='Outro'&&i?{root:A.key.root,q:A.key.mode==='minor'?'m':'M'}:A.chords[ci],lv=s.lv;
    let v=voic[ci];if(s.name==='Outro'&&i){v=[c.root+S.key,c.root+S.key+(c.q==='m'?3:4),c.root+S.key+7].map(q=>{q=q%12+48;return q<55?q+12:q}).sort((a,z)=>a-z)}
    const end=s.name==='Outro'&&i===s.bars-1,lb=i===s.bars-1&&!end,bs=bassOf(c),t0=b*bar,ext=v[0]-((v[0]-(c.root+S.key+seven(c)))%12+12)%12+12;
    ev.chords.push(...v.map(m=>[m,t0,bar*.96,70]));
    if(lv>=1||end)ev.bass.push([bs,t0,bar*.9,90]);
    if(st==='lofi'){
      const vv=[...v,ext];
      for(const[sx,d,g]of end?[[0,20,.1]]:i%2?[[0,7,.1],[7,3,.06],[10,6,.08]]:[[0,10,.1],[11,5,.075]])vv.forEach((m,j)=>rhodes(m,T(b,sx)+j*.012+hum(.006),d*u,g*(.9+hum(.12)),chB));
      if(lv>=1){for(const[sx,d,o]of end?[[0,16,0]]:[[0,6,0],[7,2,0],[8,5,7],[14,2,0]])play('bass',bs+(o&&bs+o>40?o-12:o),T(b,sx),d*u*.9,.5,bsB,{cut:700});
        if(!end)for(let q=0;q<16;q++){
          if(q===0||q===7&&i%2||q===10)K(T(b,q)+.008,.62,'bd12');
          if(q===4||q===12){hit('sd14',T(b,q)+.018,.42);hit('rim10',T(b,q)+.014,.22)}
          if(q%2===0)hit('hh13',T(b,q)+hum(.006),(q%4===0?.2:.13)+hum(.03));if(lv>=2&&q===15&&i%2)hit('oh12',T(b,q),.12)}}
      if(lv>=2)v.forEach((m,j)=>play('piano',m+12,T(b,4+j*2),u*4,.08,chB,{cut:2600}));
    }
    if(st==='pop'){
      if(lv<2||end)v.concat(v[0]-12).forEach((m,j)=>play('piano',m,t0+j*.01+hum(.004),end?4.5:bar*.98,lv?.26:.32,chB,{rel:.3}));
      else for(let q=0;q<4;q++)v.concat(q===0?[v[0]-12]:[]).forEach((m,j)=>play('piano',m,t0+q*4*u+hum(.005),u*4,(q?.22:.3)+hum(.02),chB,{rel:.15}));
      if(lv>=1&&!end){const pat=lv>=2?[[0,1],[4,.7],[6,.5],[10,.6],[12,.8],[14,.5]]:[[0,.8],[6,.5],[8,.65],[14,.45]];
        for(const[q,g]of pat)[v[0]-12,...v,v[0]+12].forEach((m,j)=>play('acoustic',m,T(b,q)+(q%4===2?4-j:j)*.011,u*3.6,.13*g*(lv>=2?1.2:1),pan(-.45,chB),{off:.002}))}
      if(lv>=2||lv===1.5){const f=dark(lv>=3?4200:2400,chB);v.forEach((m,j)=>{osc('sawtooth',m,t0,bar,.022,pan(-.7,f),{atk:.2,rel:.3,det:-7});osc('sawtooth',m,t0,bar,.022,pan(.7,f),{atk:.2,rel:.3,det:7})})}
      if(lv>=1||end){const pat=end?[[0,16]]:lv>=2?[[0,3],[3,3],[6,2],[8,3],[11,3],[14,2]]:[[0,7],[8,7]];for(const[q,d]of pat)play('bass',bs,T(b,q),d*u*.95,.55,bsB)}
      if(lv>=1&&!end)for(let q=0;q<16;q++){
        if(lv>=2?(q===0||q===6||q===8||q===11&&i%2):(q===0||q===8||q===10&&i%2))K(T(b,q),lv>=2?.8:.62,'bd14');
        if((q===4||q===12)&&lv!==1.5){hit(lv>=2?'sd11':'rim10',T(b,q),lv>=2?.6:.42);if(lv>=2)hit('cp10',T(b,q)+.004,.26)}
        if(lv>=2?q%2===0:q%4===2||q%4===0)hit('hh12',T(b,q)+hum(.003),(q%4===0?.2:.14)+hum(.02));if(lv>=3&&q%2)hit('hh13',T(b,q),.08)}
    }
    if(st==='dance'){
      const f=dark(lv>=2?5200:lv?2200:900+i*350,chB),hits=lv>=2?[[0,3],[3,3],[6,2],[8,3],[11,3],[14,2]]:[[0,16]];
      for(const[q,d]of end?[[0,16]]:hits)for(const m of [...v,v[0]+12])for(const[dt,p]of[[-11,-.75],[11,.75]])osc('sawtooth',m,T(b,q),d*u*.86,lv>=2?.03:.019,pan(p,f),{atk:lv>=2?.004:.12,rel:.12,det:dt});
      if(lv>=1)play('piano',v[2]+12,t0,bar,.12,chB,{rel:.4});
      if(lv>=1&&!end){for(let q=2;q<16;q+=4){osc('sine',bs+12,T(b,q-(lv>=2?0:0)),u*(lv>=2?2:5),.34,bsB,{atk:.008,rel:.06});osc('sawtooth',bs+12,T(b,q),u*1.8,.09,dark(480,bsB),{rel:.05})}
        for(let q=0;q<16;q++){if(q%4===0&&lv!==1.5)K(T(b,q),.88,'bd10');if((q===4||q===12)&&lv>=2)hit('cp10',T(b,q),.5);if(q%4===2)hit('oh12',T(b,q),lv>=2?.26:.14);if(q%2===1||lv>=2)hit('hh13',T(b,q),.1+hum(.02))}}
      if(end)osc('sine',bs+12,t0,bar*.6,.3,bsB,{rel:.8});
    }
    if(st==='acoustic'){
      const w=[v[0]-12,...v,v[0]+12];
      if(lv<2&&!end){const o=[0,2,3,1,4,3,2,1];for(let q=0;q<8;q++)play('acoustic',q===0?bs+(bs<40?12:0):w[o[q]],T(b,q*2)+hum(.007),u*5,(q%4===0?.4:.27)+hum(.03),pan(-.18,chB),{rel:.3})}
      else for(const[q,g]of end?[[0,1]]:[[0,1],[4,.75],[6,.5],[8,.8],[11,.5],[12,.75],[14,.5]])w.forEach((m,j)=>{const up=q%4===2||q===11,o=(up?4-j:j)*.012;play('acoustic',m,T(b,q)+o+hum(.004),end?3.5:u*3.6,.19*g,pan(-.4,chB),{rel:end?.6:.15});if(lv>=3)play('acoustic',m,T(b,q)+o+.014+hum(.006),u*3.5,.13*g,pan(.5,chB),{det:6,off:.004})});
      if(lv>=1||end)for(const[q,d]of end?[[0,16]]:[[0,7],[8,6],[14,2]])play('bass',bs,T(b,q),d*u*.92,.42,bsB,{cut:900});
      if(lv>=1.5)v.forEach((m,j)=>play('violin',m+(m<55?12:0),t0,bar*.97,.05,pan(.3-j*.3,chB),{atk:.35,rel:.5}));
      if(lv>=1&&!end)for(let q=0;q<16;q++){if(q===0||q===8||lv>=2&&q===10)K(T(b,q),.4,'bd12');if((q===4||q===12))hit(lv>=2?'sd14':'rim10',T(b,q),lv>=2?.3:.2);if(lv>=2&&q%2===0)hit('hh11',T(b,q)+hum(.004),(q%4?.18:.11)+hum(.03))}
    }
    if(st==='film'){
      const arp=[0,1,2,1,3,2,1,2],w=[...v,v[0]+12];
      if(!end)for(let q=0;q<8;q++)play('piano',w[arp[q]]+(lv>=2?12:0),T(b,q*2)+hum(.006),u*6,(lv>=2?.13:.2)+hum(.03),chB,{rel:.6,cut:lv>=2?5000:2200});else w.forEach((m,j)=>play('piano',m,t0+j*.03,4,.25,chB,{rel:.6}));
      const sg=lv>=2?.12:lv?.05:.03;v.forEach((m,j)=>{for(const[d,p]of[[-5,-.5],[6,.4]])play('violin',m+(m<55?12:0)+(lv>=2&&j===2?12:0),t0+hum(.02),bar*1.02,sg,pan(p,chB),{atk:lv>=2?.18:.5,rel:.6,det:d,off:.03})});
      const lw=bs+(bs<36?12:0);play('lowstr',lw,t0,bar*1.02,lv>=2?.3:.17,bsB,{atk:.2,rel:.5});if(lv>=2)play('lowstr',lw+7,t0,bar,.12,bsB,{atk:.25,rel:.5});
      if(lv>=2)[v[0],v[2]].forEach((m,j)=>play('horn',m-(m>60?12:0),t0,bar*.98,.13,pan(j?.25:-.25,chB),{atk:.15,rel:.5}));
      if(lv>=2&&!end){for(const[q,g]of[[0,1],[6,.5],[8,.8],[14,.55]]){hit('lt10',T(b,q),.55*g,drB,.72);hit('bd17',T(b,q),.42*g)}if(lv>=3)for(let q=0;q<16;q+=2)hit('ht10',T(b,q),.1+hum(.02),drB,.9)}
      if(lv===1&&i%2===0)hit('bd17',t0,.3);
    }
    if(st==='lofi'&&lv===0&&!end&&i===0)hit('cr11',t0,.03);
    if(i===0&&lv>=2)hit('cr11',t0,st==='lofi'?.09:.3);
    if(lb&&lv>=1&&P.sec[P.sec.indexOf(s)+1]?.lv>=2){ // fill and riser into the next part
      if(st!=='film'&&st!=='lofi')for(const[q,g]of[[12,.35],[13,.3],[14,.42],[15,.5]])hit(st==='acoustic'?'sd14':'sd11',T(b,q),g*(st==='acoustic'?.6:1));
      const n=C.createBufferSource(),nb=C.createBuffer(1,Math.ceil(bar*Rate),Rate),nd=nb.getChannelData(0);for(let q=0;q<nd.length;q++)nd[q]=(r()*2-1)*(q/nd.length)**2.5;n.buffer=nb;const f=Q('bandpass',900,.8,0,G(st==='lofi'||st==='acoustic'?.03:.13,duck));f.frequency.setValueAtTime(500,t0);f.frequency.exponentialRampToValueAtTime(7000,t0+bar);n.connect(f);n.start(t0);
    }
  }
  if(st==='dance'||st==='pop'||st==='lofi'){const dp=st==='dance'?.72:st==='pop'?.22:.25;for(const[t,v]of kicks.sort((a,b)=>a[0]-b[0])){t<0||duck.gain.setTargetAtTime(1-dp,t,.006);duck.gain.setTargetAtTime(1,t+.05,st==='dance'?.085:.07)}}
  if(st==='lofi'){const n=C.createBuffer(1,Rate*4,Rate),d=n.getChannelData(0);let z=0;for(let i=0;i<d.length;i++){z+=.08*((r()*2-1)-z);d[i]=z*.05+(r()<.00012?(r()-.5)*.6:0)}const s=C.createBufferSource();s.buffer=n;s.loop=true;s.connect(G(.1,mst));s.start(0)}
  tick(.25);

  /* ----- the tune ----- */
  const N=A.notes,avg=N.reduce((a,k)=>a+k.midi*k.len,0)/N.reduce((a,k)=>a+k.len,0)+S.key;
  function tune(t0,g,oct,echo){
    const rg=RANGE[lead];let o=0;while(avg+o<rg[0])o+=12;while(avg+o>rg[1])o-=12;
    N.forEach((k,i)=>{
      const nx=N[i+1],m=k.midi+S.key+o+oct,t=t0+k.pos*u+sw(k.pos%16)+hum(.005),d=k.len*u*(nx&&nx.pos===k.pos+k.len?1.0:.94),v=g*(.7+.3*k.vel);
      if(!echo)ev.melody.push([m,t,d,Math.round(60+50*k.vel)]);
      if(lead==='synth'){const gl=i&&N[i-1].pos+N[i-1].len===k.pos?N[i-1].midi-k.midi:0;for(const[q,p]of[[-8,-.4],[0,0],[8,.4]])osc('sawtooth',m,t,d,v*.1,pan(p,ldB),{atk:.006,rel:.16,det:q,dec:.5,from:gl,f0:5200,f1:1800});osc('sine',m-12,t,d,v*.1,ldB,{rel:.14,dec:.6})}
      else{const sus=lead==='violin'||lead==='sax'||lead==='flute';play(lead,m,t,d,v*(sus?.42:lead==='piano'?.62:.5),lead==='piano'&&st==='lofi'?dark(3000,ldB):ldB,{atk:sus?.045:.003,rel:sus?.14:.28,off:sus?.03:0});if(lead==='violin')play(lead,m,t+.012,d,v*.22,pan(.4,ldB),{atk:.06,rel:.18,det:9,off:.05})}
    });
  }
  let vb=null;
  if(useV){
    const V=voicePlan(x,sr,A,u,S.key),mk=y=>{const b=C.createBuffer(1,y.length,sr);b.getChannelData(0).set(y);return b};
    const deg=new Set(SCALE[A.key.mode].map(d=>(d+A.key.root)%12)),third=k=>{let m=k.midi,c=0;while(c<2){m++;if(deg.has(((m%12)+12)%12))c++}const ch=chAt(Math.floor(k.pos/16)),tn=[ch.root,ch.root+(ch.q==='m'?3:4),ch.root+7].map(q=>q%12);if(k.len>=4&&!tn.includes(m%12)){for(const d of[-1,1,-2,2])if(tn.includes(((m+d)%12+12)%12)&&m+d-k.midi>=3)return m+d}return m};
    vb={pre:V.pre};for(const[n,f,w,c]of[['main',k=>k.midi,.35,0],['dl',k=>k.midi,.55,-9],['dr',k=>k.midi,.2,10],['hi',third,.3,0]]){vb[n]=mk(sing(V,f,w,c));await new Promise(q=>setTimeout(q))}
    await new Promise(q=>setTimeout(q));
  }
  tick(.45);
  const vIn=G(1),vc=comp(-24,4,.004,.12,bus.voice),pr=Q('highshelf',8000,0,4,vc),pk=Q('peaking',2800,.9,3.5,pr),mud=Q('peaking',320,1,-3,pk);
  const hp=Q('highpass',100,.7,0,mud);vIn.connect(hp);
  const ex=C.createWaveShaper();ex.curve=curve(6);const exh=Q('highpass',2200,.7,0,G(.10,vc));ex.connect(exh);const exi=Q('highpass',500,.7,0,ex);vIn.connect(exi); // adds brightness that a closed-mouth hum lacks
  send(bus.voice,.3);send(bus.voice,.2,dl);
  const vox=(b,t,g,p,to=vIn)=>{const s=C.createBufferSource();s.buffer=b;const a=t-vb.pre,o=Math.max(0,-a);s.connect(G(g,p?pan(p,to):to));s.start(Math.max(0,a),o)};
  const vBG=Q('highpass',220,.7,0,Q('highshelf',6000,0,3,bus.voice));
  for(const s of P.sec){
    if(s.lv<1)continue;
    if(s.lv===1.5)continue;
    for(let q=0;q<s.bars/L;q++){
      const t0=(s.at+q*L)*bar;
      if(useV){vox(vb.main,t0,s.lv>=2?1:.78);if(s.lv>=2){vox(vb.dl,t0+.013,.34,-.75,vBG);vox(vb.dr,t0+.021,.34,.75,vBG);vox(vb.hi,t0+.008,s.lv>=3?.42:.26,s.lv>=3?.35:.5,vBG)}}
      if(lead!=='none'){if(!useV)tune(t0,1,0);else if(s.lv>=2)tune(t0,.5,0)}
      if(lead!=='none'&&!useV&&s.lv>=3)tune(t0,.35,12,true);
      if(useV&&lead==='none'&&s.lv>=1)N.forEach(k=>ev.melody.push([k.midi+S.key,t0+k.pos*u,k.len*u,90]));
    }
  }
  const last2=P.sec.find(s=>s.lv===1.5);
  if(last2&&lead!=='none'){const lim=last2.bars*16,sv=A.notes;const part=sv.filter(k=>k.pos+k.len<=lim);if(part.length)part.forEach(k=>{const m=k.midi+S.key;let o=0;const rg=RANGE[lead];while(avg+o<rg[0])o+=12;while(avg+o>rg[1])o-=12;const t=last2.at*bar+k.pos*u+sw(k.pos%16);if(lead==='synth')osc('triangle',m+o,t,k.len*u,.09,ldB,{rel:.2,dec:.4});else play(lead,m+o,t,k.len*u,.24,ldB,{atk:.02,rel:.25});ev.melody.push([m+o,t,k.len*u,80])})}
  tick(.5);
  for(const k in dry){const b=C.createBuffer(dry[k].length,LEN,Rate);dry[k].forEach((d,c)=>b.getChannelData(c).set(d));dry[k]=0;const n=C.createBufferSource();n.buffer=b;n.connect(into[k]);n.start(0)}
  await new Promise(q=>setTimeout(q));const buf=await C.startRendering();tick(.85);
  if(S.raw)return{buf,P};
  const info=master(buf,st==='film'?-15:st==='lofi'?-14.5:-12.5,(P.bars*bar-bar*.4)*Rate);tick(1);
  return{buf,P,ev,info};
}

/* ---------- Mastering: loudness to a streaming-style target (ITU-R BS.1770), then a look-ahead limiter at -1 dB ---------- */
function loudness(chs){
  const w=chs.map(x=>{ // K-weighting at 44.1 kHz
    const y=new Float32Array(x.length);let a=0,b=0,c=0,d=0,e=0,f=0,g=0,h=0;
    for(let i=0;i<x.length;i++){const v=x[i],p=1.5308412*v-2.6509799*a+1.1690790*b+1.6636551*c-.7125954*d;b=a;a=v;d=c;c=p;const q=p-2*e+f+1.9891697*g-.9891990*h;f=e;e=p;h=g;g=q;y[i]=q}return y});
  const B=17640,H=4410,z=[];for(let s=0;s+B<=w[0].length;s+=H){let e=0;for(const y of w){let q=0;for(let i=s;i<s+B;i++)q+=y[i]*y[i];e+=q/B}z.push(e)}
  const db=e=>-.691+10*Math.log10(e+1e-12),mean=a=>a.reduce((p,q)=>p+q,0)/(a.length||1);
  let k=z.filter(e=>db(e)>-70);const g=db(mean(k))-10;k=k.filter(e=>db(e)>g);return db(mean(k));
}
function master(buf,target,fadeAt){
  const c=[buf.getChannelData(0),buf.getChannelData(1)],n=c[0].length,W=220;let l=loudness(c);
  for(let pass=0;pass<2;pass++){
    const g=10**((target-l)/20),lim=.87;let env=1;const need=new Float32Array(n+W).fill(1);
    for(let i=0;i<n;i++){const p=Math.max(Math.abs(c[0][i]),Math.abs(c[1][i]))*g;if(p>lim)need[i]=lim/p}
    // the smallest gain coming up in the next 5 ms, reached smoothly before the peak arrives
    const dq=[];let h=0;const mn=new Float32Array(n);for(let i=0;i<n+W;i++){while(dq.length>h&&need[dq[dq.length-1]]>=need[i])dq.pop();dq.push(i);if(dq[h]<i-W)h++;if(i>=W)mn[i-W]=need[dq[h]];if(h>5000){dq.splice(0,h);h=0}}
    let acc=W;const ring=new Float32Array(W).fill(1);let ri=0;
    for(let i=0;i<n;i++){env=mn[i]<env?mn[i]:env+(mn[i]-env)*.0004;acc+=env-ring[ri];ring[ri]=env;ri=(ri+1)%W;const e=Math.min(1,acc/W),f=i>fadeAt?Math.max(0,1-(i-fadeAt)/(n-fadeAt))**1.5:1;for(const x of c)x[i]=Math.max(-.89,Math.min(.89,x[i]*g*e*(pass?1:f)))}
    l=loudness(c);
  }
  let pk=0;for(const x of c)for(const v of x)pk=Math.max(pk,Math.abs(v));
  return{lufs:l,peak:20*Math.log10(pk)};
}
function wav(chs,sr){
  const n=chs[0].length,k=chs.length,b=new ArrayBuffer(44+n*k*2),d=new DataView(b),s=(o,t)=>{for(let i=0;i<t.length;i++)d.setUint8(o+i,t.charCodeAt(i))};
  s(0,'RIFF');d.setUint32(4,36+n*k*2,true);s(8,'WAVEfmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,k,true);d.setUint32(24,sr,true);d.setUint32(28,sr*k*2,true);d.setUint16(32,k*2,true);d.setUint16(34,16,true);s(36,'data');d.setUint32(40,n*k*2,true);
  const o=new Int16Array(b,44);for(let i=0;i<n;i++)for(let c=0;c<k;c++)o[i*k+c]=Math.max(-1,Math.min(1,chs[c][i]))*32767;
  return new Blob([b],{type:'audio/wav'});
}
function midiFile(ev,bpm){
  const vl=n=>{const o=[n&127];while(n>>=7)o.unshift(n&127|128);return o},str=t=>[...t].map(c=>c.charCodeAt(0)),be=(n,k)=>Array.from({length:k},(_,i)=>n>>>8*(k-1-i)&255);
  const trk=e=>[...str('MTrk'),...be(e.length+4,4),...e,0,255,47,0],tick=s=>Math.max(0,Math.round(s*bpm/60*480)),us=Math.round(6e7/bpm);
  const T=[trk([0,255,81,3,...be(us,3)])];
  Object.entries(ev).forEach(([name,ns],c)=>{const a=[];for(const[m,t,d,v]of ns)if(m>=0&&m<128)a.push([tick(t+d)-1,0x80|c,m,0],[tick(t),0x90|c,m,v]);a.sort((p,q)=>p[0]-q[0]||p[1]-q[1]);let p=0;const e=[0,255,3,name.length,...str(name),0,192|c,[80,0,33][c]];for(const[t,...m]of a){const q=Math.max(0,t);e.push(...vl(Math.max(0,q-p)),...m);p=Math.max(p,q)}T.push(trk(e))});
  return new Blob([new Uint8Array([...str('MThd'),...be(6,4),...be(1,2),...be(T.length,2),...be(480,2),...T.flat()])],{type:'audio/midi'});
}
