// band.js: retunes the voice, plays every layer, mixes and masters. Everything is rendered offline, faster than real time.
'use strict';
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
// tune 0 leaves the singing as it was, 75 is polished, 100 snaps hard. char shifts the size of the voice, not its notes.
function sing(P,toNote,keep=.4,cents=0,tune=75,char=0){
  const mixT=Math.min(1,tune/75),hard=Math.max(0,(tune-75)/25),glide=.018*(1-hard)+.0008,kp=keep*(1-hard),cr=2**(char/12);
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
      const own=N[k].raw+tg[k]-N[k].midi+dev,want=own+(tg[k]+dev*kp-own)*mixT;cur=cur===null?want:cur+(want-cur)*Math.min(1,T/sr/glide);
      O=sr/m2hz(cur);g=Math.min(1.5,Math.max(.6,Math.sqrt(O/T)));
    }else{const f=Math.min(F.pitch.length-1,Math.round(src/hop));g=F.loud[f]<P.top-30?.0:.5}
    if(g>0){const h=Math.ceil(T),c=Math.round((t+pre)*sr),m=marks[mi];
      for(let i=-h;i<=h;i++){const o=c+i,j=m+Math.round(i*cr);if(o>=0&&o<y.length&&j>=0&&j<x.length)y[o]+=x[j]*g*(.5+.5*Math.cos(Math.PI*i/h))}}
    t+=O/sr;
  }
  let e=0,n=0;for(let i=0;i<y.length;i+=4)if(Math.abs(y[i])>.005){e+=y[i]*y[i];n++}
  const gg=.13/Math.sqrt(e/(n||1)+1e-9);for(let i=0;i<y.length;i++)y[i]*=gg;
  return y;
}

/* ---------- The shape of the song ---------- */
function plan(A,S){
  const L=A.bars,bar=240/S.bpm,min=L<=4?4:L,sec=[],add=(name,lv,bars)=>sec.push({name,lv,bars}),phr=min*bar,rep=phr<9?2:1,intro=bar>3?2:4; // fast genres repeat short tunes so the song still lasts about a minute
  add('Intro',0,Math.min(intro,min));add('Verse',1,min*rep);add('Chorus',2,min*rep);
  if(phr*rep*4+intro*bar*2<84){add('Break',1.5,min/2>=2?min/2:2);add('Finale',3,min*rep)}else if(phr*rep*3<84)add('Finale',3,min*rep);
  add('Outro',0,2);let b=0;for(const s of sec){s.at=b;b+=s.bars}
  return{sec,bars:b,bar,u:bar/16,secs:b*bar+3.2};
}

/* ---------- Shaping one instrument ---------- */
function biquad(x,type,f,q=.707,g=0){
  const w=2*Math.PI*Math.min(f,Rate*.47)/Rate,c=Math.cos(w),s=Math.sin(w),a=s/(2*q),Z=10**(g/40);let b0,b1,b2,a0,a1,a2;
  if(type==='lp'){b1=1-c;b0=b2=b1/2;a0=1+a;a1=-2*c;a2=1-a}else if(type==='hp'){b0=b2=(1+c)/2;b1=-(1+c);a0=1+a;a1=-2*c;a2=1-a}
  else if(type==='pk'){b0=1+a*Z;b1=-2*c;b2=1-a*Z;a0=1+a/Z;a1=-2*c;a2=1-a/Z}
  else{const h=2*Math.sqrt(Z)*a,k=type==='hs'?1:-1;b0=Z*(Z+1+k*(Z-1)*c+h);b1=-2*k*Z*(Z-1+k*(Z+1)*c);b2=Z*(Z+1+k*(Z-1)*c-h);a0=Z+1-k*(Z-1)*c+h;a1=2*k*(Z-1-k*(Z+1)*c);a2=Z+1-k*(Z-1)*c-h}
  b0/=a0;b1/=a0;b2/=a0;a1/=a0;a2/=a0;let z1=0,z2=0;for(let i=0;i<x.length;i++){const v=x[i],y=b0*v+z1;z1=b1*v-a1*y+z2;z2=b2*v-a2*y;x[i]=y}
}
const peakAbs=x=>{let p=1e-6;for(let i=0;i<x.length;i++){const v=x[i]<0?-x[i]:x[i];if(v>p)p=v}return p};
// A guitar amplifier: tighten the lows, push it hard, then a speaker cabinet. Runs at double speed inside to keep the fizz clean.
function amp(x,g){
  biquad(x,'hp',80+g*70);if(g>.5)biquad(x,'pk',850,.7,4);const k=(3+60*g*g)/peakAbs(x),o=g>.6?.12:.05;let p=0;
  for(let i=0;i<x.length;i++){const v=x[i]*k;x[i]=.5*(Math.tanh((v+p)*.5+o)+Math.tanh(v+o));p=v}
  biquad(x,'hp',75);biquad(x,'pk',115,1,g>.6?4:1.5);biquad(x,'pk',420,.9,g>.6?-4:-1);biquad(x,'pk',2300,.9,3);biquad(x,'lp',4900,.8);biquad(x,'lp',5600,.7);
}
function level(L,R){ // quick loudness of the parts where the instrument is actually playing
  const B=17640,z=[];let a=0,b=0,c=0,d=0,e=0,f=0,g=0,h=0,s=0,n=0;
  for(let i=0;i<L.length;i++){const v=(L[i]+R[i])*.7071,p=1.5308412*v-2.6509799*a+1.169079*b+1.6636551*c-.7125954*d;b=a;a=v;d=c;c=p;const q=p-2*e+f+1.9891697*g-.989199*h;f=e;e=p;h=g;g=q;s+=q*q;if(++n===B){z.push(s/B);s=n=0}}
  const db=v=>-.691+10*Math.log10(v+1e-12),m=a=>a.reduce((p,q)=>p+q,0)/(a.length||1);let k=z.filter(v=>db(v)>-65);if(!k.length)return null;const t=db(m(k))-10;k=k.filter(v=>db(v)>t);return db(m(k));
}
const GM={piano:0,rhodes:4,rockorgan:18,churchorgan:19,harpsichord:6,celesta:8,musicbox:10,vibes:11,acoustic:25,nylon:24,electric:27,crunch:29,metalgtr:30,leadgtr:29,banjo:105,bass:33,pickbass:34,slapbass:36,upright:32,sub:38,b808:38,reese:39,strings:48,violin:40,cello:42,lowstr:43,pizz:45,celticharp:46,choir:52,horn:60,flute:73,clarinet:71,sax:65,trumpet:56,trombone:57,brass:61,harmonica:22,ocarina:79,synth:81,chip:80,pluck:81,supersaw:81,warm:89,koto:107,shamisen:106,shakuhachi:77,sitar:104,shehnai:111,dantranh:107,kalimba:108,mbira:108,balafon:12,didgeridoo:109,steelpan:114,marimba:12,panflute:75,bandoneon:23,accordion:21,fiddle:110,bagpipe:109,santur:15};
const GMD={k:36,s:38,g:38,r:37,h:42,q:42,o:46,c:49,d:51,l:45,t:48,p:39};
// Where each kind of part sits in the mix, in loudness units
const AIM={beat:-15.5,perc:-23,bass:-17.5,chords:-18.5,pick:-20.5,pad:-22.5,power:-16.5,melody:-14,answer:-21,drone:-25};

async function renderSong(A,S,x,sr,tick=()=>{}){
  const D=STYLES[S.style],P=plan(A,S),{bar,u}=P,L=A.bars,X={...VOX,...S.vx},useV=S.voice&&x,LEN=Math.ceil(P.secs*Rate),on=S.layers.filter(l=>l.on&&l.vol>0&&I[l.i]);
  await loadKit([...new Set(on.map(l=>I[l.i].k).filter(k=>k!=='synth'))]);tick(.12);
  const ev=[],N=A.notes,avg=N.reduce((a,k)=>a+k.midi*k.len,0)/N.reduce((a,k)=>a+k.len,0)+S.key;
  const band=[new Float32Array(LEN),new Float32Array(LEN)],drums=[new Float32Array(LEN),new Float32Array(LEN)],wet=new Float32Array(LEN),dly=new Float32Array(LEN),tmp=[new Float32Array(LEN),new Float32Array(LEN)];
  let r=rng(1),Y=null,loose=0; // Y is the layer being played now

  /* ----- making sound ----- */
  function put(t,n,p,f,fc0=0,fc1=0,ftau=.2){ // n samples of f(i) from time t, panned p, through an optional closing filter
    const a=Math.round(Math.max(0,t)*Rate),e=Math.min(LEN-a,n),th=(p+1)*Math.PI/4,gl=Math.cos(th)*1.414,gr=Math.sin(th)*1.414,l=tmp[0],q=tmp[1],f1=fc1||fc0;let k=0,z1=0,z2=0;
    for(let i=0;i<e;i++){let v=f(i);if(fc0){if(!(i&63))k=1-Math.exp(-2*Math.PI*Math.min((f1+(fc0-f1)*Math.exp(-i/Rate/ftau))*1.5,20000)/Rate);z1+=k*(v-z1);z2+=k*(z1-z2);v=z2}l[a+i]+=v*gl;q[a+i]+=v*gr}
  }
  function play(k,m,t,d,v,{atk=.003,rel=.12,off=0,cut=0,det=0,p=0,from=0,gt=.09,vib=0}={}){
    const K=KIT[k];let i=0;K.notes.forEach((q,j)=>{if(Math.abs(q-m)<Math.abs(K.notes[i]-m))i=j});
    const x=cacheBuf[k].getChannelData(0),R0=cacheBuf[k].sampleRate/Rate,r0=2**((m-K.notes[i]+det/100)/12),p0=(K.at[i]+off)*cacheBuf[k].sampleRate;
    d=Math.max(atk,Math.min(d,(K.len-off-.1)/r0-rel));const A1=atk*Rate,D1=d*Rate,R1=rel*Rate,rt=r0*R0,G1=gt*Rate,bend=from||vib;let ps=p0;
    put(t,Math.floor(D1+R1),p,n=>{let q0;if(bend){q0=ps;let e=0;if(from&&n<G1)e=from*(1-n/G1);if(vib&&n>9000)e+=vib*.006*Math.min(1,(n-9000)/9000)*Math.sin(n*7.84e-4);ps+=e?rt*2**(e/12):rt}else q0=p0+n*rt;
      const j=q0|0,q=q0-j,a=x[j-1]||0,b=x[j]||0,c=x[j+1]||0,e=x[j+2]||0;return(b+.5*q*(c-a+q*(2*a-5*b+4*c-e+q*(3*(b-c)+e-a))))*v*(n<A1?n/A1:n<D1?1:1-(n-D1)/R1)},cut);
  }
  function hit(k,n,t,v,rate=1,p=0){const K=KIT[k],i=K.notes.indexOf(n);if(i<0)return;const B=cacheBuf[k],x=B.getChannelData(0),rt=rate*B.sampleRate/Rate,p0=K.at[i]*B.sampleRate;put(t,Math.floor((K.len-.05)*Rate/rate),p,q=>{const z=p0+q*rt,j=z|0;return((x[j]||0)+(z-j)*((x[j+1]||0)-(x[j]||0)))*v})}
  function osc(type,m,t,d,v,{atk=.005,rel=.1,det=0,dec=0,sus=.25,from=0,gt=.035,vib=0,p=0,f0=0,f1=0,ft=.18}={}){
    const A1=atk*Rate,D1=Math.floor(d*Rate),kd=dec?Math.exp(-1/(dec*Rate)):1,kr=Math.exp(-3/(rel*Rate)),base=m2hz(m+det/100)/Rate,G1=gt*Rate;let ph=type==='sine'||type==='triangle'?0:r(),e=1,z=1;
    const saw=(q,dt)=>{let y=2*q-1;if(q<dt){const w=q/dt;y-=w+w-w*w-1}else if(q>1-dt){const w=(q-1)/dt;y-=w*w+w+w+1}return y};
    put(t,D1+Math.floor(rel*2*Rate),p,i=>{let s=0;if(from&&i<G1)s=from*(1-i/G1);if(vib&&i>7000)s+=vib*.006*Math.sin(i*7.84e-4);const dt=s?base*2**(s/12):base;ph+=dt;if(ph>=1)ph-=1;if(i>A1&&dec)e*=kd;if(i>D1)z*=kr;
      const y=type==='sine'?Math.sin(2*Math.PI*ph):type==='triangle'?1-4*Math.abs(ph-.5):type==='square'?.6*(saw(ph,dt)-saw(ph>=.5?ph-.5:ph+.5,dt)):saw(ph,dt);return y*v*Math.min(1,i/A1)*(dec?sus+(1-sus)*e:1)*z},f0,f1,ft);
  }
  function rhodes(m,t,d,v,p=0){const f=m2hz(m)*2*Math.PI/Rate,D1=d*Rate,k1=Math.exp(-1/(.28*Rate)),k2=Math.exp(-1/(.7*Rate)),k3=Math.exp(-1/(.07*Rate)),k4=Math.exp(-1/(.04*Rate));let a=1,b=1,c=1,e=1;put(t,Math.floor(D1+.4*Rate),p,i=>{a*=k1;b*=k2;e*=k4;if(i>D1)c*=k3;return v*(Math.sin(f*i+(.12+(3.3*v*.3-.12)*a)*Math.sin(f*i))*(.3+.7*b)+.12*e*Math.sin(4*f*i))*c*Math.min(1,i/180)})}

  const hum=a=>(r()-.5)*2*a*loose,sw=s=>D.swing?(s%4===2?D.swing*2:s%2?D.swing:0)*u:0,T=(b,s)=>b*bar+s*u+sw(s);
  const deg=new Set(SCALE[A.key.mode].map(d=>(d+A.key.root)%12)),inKey=m=>deg.has((((m-S.key)%12)+12)%12);
  let last=null;const voic=A.chords.map(c=>{const base=[c.root+S.key,c.root+S.key+(c.q==='m'?3:4),c.root+S.key+7],opt=[];for(let i=0;i<3;i++)for(let o=3;o<6;o++)opt.push(base.map((x,j)=>x+12*o+(j<i?12:0)).sort((a,b)=>a-b));const sc=v=>Math.abs((v[0]+v[1]+v[2])/3-60)*.5+(last?v.reduce((a,x,j)=>a+Math.abs(x-last[j]),0):0);return last=opt.sort((a,b)=>sc(a)-sc(b))[0]});
  const seven=c=>{const d=((c.root-A.key.root)%12+12)%12;return c.q==='m'?10:A.key.mode==='major'?(d===7?10:11):(d===10||d===7?10:11)},low=(c,from)=>{let m=((c.root+S.key)%12+12)%12;while(m<from)m+=12;return m};
  const third=k=>{let m=k.midi,c=0;while(c<2){m++;if(deg.has(((m%12)+12)%12))c++}const ch=A.chords[Math.floor(k.pos/16)%L],tn=[ch.root,ch.root+(ch.q==='m'?3:4),ch.root+7].map(q=>q%12);if(k.len>=4&&!tn.includes(m%12))for(const d of[-1,1,-2,2])if(tn.includes(((m+d)%12+12)%12)&&m+d-k.midi>=3)return m+d;return m};
  const near=(m,g)=>{while(m<g[0])m+=12;while(m>g[1])m-=12;return m};

  /* ----- one note on one instrument ----- */
  const log=(m,t,d,v)=>ev[ev.length-1].notes.push([Math.round(m),t,d,v]);
  function note(l,m,t,d,v,o={}){
    const q=I[l.i],p=o.p||0,det=hum(14),lg=o.long;m+=l.oct*12;t+=hum(.012);v*=1+hum(.12);log(m,t,d,50+60*v);
    const gl=o.from?{from:o.from,gt:.02+l.glide*.0016}:{},vb=q.s||lg?l.vib/100*(o.tune?1:.4):0;
    if(l.i==='rhodes')return rhodes(m,t,d,.35*v,p);
    if(l.i==='synth'){for(const[z,w]of[[-8,-.4],[0,0],[8,.4]])osc('saw',m,t,d,v*.3,{p:w,atk:lg?.12:.006,rel:.16,det:z+det,dec:.5,sus:.4,f0:5600,f1:2000,vib:vb,...gl});return osc('sine',m-12,t,d,v*.25,{rel:.14,dec:.6})}
    if(l.i==='chip')return osc('square',m,t,d,v*.5,{rel:.05,det,vib:vb,...gl});
    if(l.i==='pluck'){osc('saw',m,t,d*.8,v*.5,{p:p-.2,det:-6+det,dec:.16,sus:.08,rel:.12,f0:6500,f1:700,ft:.09});return osc('square',m,t,d*.8,v*.3,{p:p+.2,det:6,dec:.14,sus:.06,rel:.12,f0:4800,f1:600,ft:.08})}
    if(l.i==='supersaw'){for(const[z,w]of[[-13,-.85],[-5,-.35],[6,.4],[14,.85]])osc('saw',m,t,d*.93,v*.25,{p:w,det:z,atk:lg?.15:.005,rel:.14,f0:lg?3600:6200,f1:lg?3600:3200});return}
    if(l.i==='warm'){for(const[z,w]of[[-7,-.7],[7,.7]])osc('saw',m,t,d,v*.35,{p:w,det:z,atk:Math.min(.35,d*.3),rel:.5,f0:900,f1:1900,ft:1});return osc('triangle',m,t,d,v*.25,{atk:.3,rel:.5})}
    if(l.i==='sub')return osc('sine',m,t,d,v*.8,{atk:.008,rel:.06}),osc('saw',m+12,t,d,v*.12,{rel:.05,f0:520});
    if(l.i==='b808')return osc('sine',m,t,d,v*.95,{atk:.003,rel:.12,dec:1.1,sus:.2,from:o.from||12,gt:o.from?.09:.028}),osc('triangle',m+12,t,d,v*.16,{dec:.5,sus:.1});
    if(l.i==='reese')return osc('sine',m,t,d,v*.6,{rel:.05}),osc('saw',m+12,t,d,v*.4,{p:-.3,det:-11,rel:.06,f0:1500,f1:620,ft:.15}),osc('saw',m+12,t,d,v*.4,{p:.3,det:11,rel:.06,f0:1500,f1:620,ft:.15});
    if(q.s&&!q.amp){play(q.k,m,t,d,v,{p,atk:lg?Math.min(.28,d*.2):.035,rel:lg?.5:.14,off:.03,det,vib:vb,...gl});if(q.k==='violin'&&!lg)play(q.k,m,t+.014,d,v*.5,{p:.4,atk:.06,rel:.18,det:9,off:.05,vib:vb,...gl});return}
    play(q.k,m,t,d,v,{p,rel:o.mute?.03:lg?.5:.22,det,cut:o.mute?1500:0,vib:vb,...gl});
  }
  const strokes=(p,b,lv)=>{const s=(PAT[p]||PAT.half)[lv>=2?1:0];return s};
  const spans=(s,f)=>{for(let q=0;q<16;q++)if(s[q]!=='.'){let e=q+1;while(e<16&&s[e]==='.')e++;f(s[q],q,e-q)}};

  /* ----- parts ----- */
  const PART={
    chords(l,b,c,v,lv,end){const q=I[l.i],g=q.st,W=g?(q.amp?[v[0]-12,v[0]-5,v[0],v[1]>v[0]?v[1]:v[0]+4,v[0]+12]:[v[0]-12,...v,v[0]+12]):D.sev?[...v,near(c.root+S.key+seven(c),[62,74])]:l.i==='piano'?[v[0]-12,...v]:v;
      const go=(t,d,a,up)=>W.forEach((m,j)=>note(l,m,t+(g?(up?W.length-1-j:j)*.011:j*.002),d,a*(j&&!g?.85:1),{long:d>1.6}));
      if(end)return go(b*bar,bar*.95,.9);if(q.amp){W.length=4;if(v[1]!==undefined)W[3]=v[1]+(v[1]<v[0]?12:0)}
      spans(strokes(l.p,b,lv),(ch,s,n)=>go(T(b,s),n*u*(l.p==='stab'||l.p==='off'||l.p==='skank'?Math.min(1,1.6/n):.96),s%8===0?1:.78,s%4===2))},
    pick(l,b,c,v,lv,end){const g=I[l.i].g,W=[v[0]-12,v[0],v[1],v[2],v[0]+12],sh=near(v[1],[g[0]+2,g[1]-3])-v[1];if(end){W.forEach((m,j)=>note(l,m+sh,b*bar+j*.05,bar*.9,.8));return}
      const s=strokes(l.p,b,lv),st=16/s.length>=2?2:1;for(let q=0;q<16;q+=st){const ch=s[(q/st)%s.length];if(ch!=='.')note(l,W[+ch]+sh,T(b,q),u*st*(st===1?2.2:2.6),q%4===0?.95:.7,{p:q%4<2?-.15:.15})}},
    pad(l,b,c,v,lv,end){const g=I[l.i].g,sh=near(v[1],g)-v[1];v.forEach((m,j)=>note(l,m+sh,b*bar,bar*(end?.95:1.02),lv>=2?1:.8,{long:1,p:(j-1)*.4}));if(lv>=2)note(l,v[0]+sh+12,b*bar,bar,.6,{long:1})},
    drone(l,b){const m=near(((A.key.root+S.key)%12+12)%12+36,[I[l.i].g[0],I[l.i].g[0]+11]);note(l,m,b*bar,bar*1.02,.9,{long:1});if(l.i!=='didgeridoo')note(l,m+7,b*bar,bar*1.02,.5,{long:1})},
    bass(l,b,c,v,lv,end){const m=low(c,l.i==='lowstr'?36:28);if(end)return note(l,m,b*bar,bar*.8,1);let pv=null;spans(strokes(l.p,b,lv),(ch,s,n)=>{const k=ch==='5'?(m+7>43?m-5:m+7):ch==='8'?m+12:m;note(l,k,T(b,s),n*u*.94,s%4===0?1:.86,{from:l.glide>0&&pv!==null&&pv!==k?pv-k:0});pv=k})},
    power(l,b,c,v,lv,end){const m=low(c,S.style==='metal'?35:39);for(const p of[-.95,.95]){const go=(t,d,a,mu)=>(mu?[m,m+7]:[m,m+7,m+12]).forEach((k,j)=>{const q=hum(.008),dt=p*4;log(k,t,d,90);play('electric',k,t+q+j*.002+(p>0?.006:0),d,a*(j?.8:1),{p,rel:mu?.025:.08,det:dt+hum(6),cut:mu?1100:0})});
      if(end)go(b*bar,3.6,1);else spans(strokes(l.p,b,lv),(ch,s,n)=>ch==='m'?go(T(b,s),u*.62,1.1,1):go(T(b,s),n*u*.97,1))}},
    tune(l,b0,gain,o3){const g=I[l.i].g;let o=0;while(avg+o<g[0])o+=12;while(avg+o>g[1])o-=12;N.forEach((k,i)=>{const pv=N[i-1],nx=N[i+1],tie=pv&&pv.pos+pv.len===k.pos,t=b0*bar+k.pos*u+sw(k.pos%16);note(l,(o3?third(k):k.midi)+S.key+o,t,k.len*u*(nx&&nx.pos===k.pos+k.len?1:.94),gain*(.7+.3*k.vel),{tune:1,from:tie&&(l.glide>0||l.i==='synth')?pv.midi-k.midi:0})})},
    answer(l,b0,lv){const g=I[l.i].g;let up=1;const run=(s,n)=>{const b=Math.floor(s/16)%L,v=voic[b],W=[v[0],v[1],v[2],v[0]+12].map(m=>m+near(v[1],[g[0]+2,g[1]-6])-v[1]);for(let i=0;i<n;i++){const m=W[up>0?i%4:3-i%4];note(l,m,b0*bar+(s+i*2)*u+sw((s+i*2)%16),u*(i===n-1?3.4:1.9),i?.8:1,{tune:1,p:.25})}up=-up};
      let any=0;N.forEach((k,i)=>{const e=N[i+1]?N[i+1].pos:L*16,s=k.pos+Math.max(4,k.len>7?4:k.len);const st=Math.ceil(s/2)*2,n=Math.min(4,Math.floor((e-st)/2));if(n>=2){run(st,n);any=1}});if(!any)run(L*16-8,4)},
    beat(l,b,s,i,lv,end){const H=HITS[l.i],k=I[l.i].k,G={x:1,o:.62,i:.34},V={k:.95,s:.8,g:.4,r:.55,h:.34,q:.22,o:.34,c:.5,d:.4,l:.7,t:.7,p:.6},lg=(h,t)=>log(GMD[h],t,.1,90),one=(h,t,v,p=0)=>{hit(k,H[h],t+hum(.006),v*V[h]*(1+hum(.1)),l.i==='dEpic'&&h==='k'?.8:1,p);lg(h,t)};
      if(end){one('k',b*bar,1);one('c',b*bar,1);return}
      const B=BEATS[D.beat||'pop'][lv>=2?1:0],lb=i===s.bars-1&&P.sec[P.sec.indexOf(s)+1]?.lv>=2;
      for(const h in B){if(lv===1.5&&'sp'.includes(h))continue;for(let q=0;q<16;q++){const c=B[h][q];if(c==='.'||lb&&q>=12&&h!=='k')continue;one(h,T(b,q),G[c]*(q%4===0||!'hq'.includes(h)?1:.8),h==='t'?-.35:h==='l'?.35:'hoq'.includes(h)?.18:h==='d'||h==='c'?-.25:0)}}
      if(lb)for(const[q,h,g]of[[12,'s',.8],[13,'t',.75],[14,'t',.9],[15,'l',1]])one(h,T(b,q),g,h==='t'?-.3:h==='l'?.3:0);
      if(i===0&&lv>=2||lv>=3&&i%4===0)one('c',b*bar,1,-.25)},
    perc(l,b,i){const[H,p]=PERC[l.i];if(l.i==='gong'&&i)return;const V=l.i==='shaker'?.6:.8;for(let q=0;q<16;q++)if(p[q]!=='.'){hit('world',H[p[q]],T(b,q)+hum(.008),V*(q%4===0?1:.72)*(1+hum(.15)),l.i==='taiko'?.85:1,l.i==='congas'||l.i==='bongos'?.2:0);log(60,T(b,q),.1,80)}}
  };

  /* ----- play every layer, shape it, and set it at its place in the mix ----- */
  const pitched=on.filter(l=>!['beat','perc','melody','answer'].includes(l.r)),lead0=pitched.some(l=>l.lv<=0)?null:pitched[0];
  for(let q=0;q<on.length;q++){
    const l=on[q],q1=I[l.i],isD=l.r==='beat'||l.r==='perc',lay={...l,p:l.p||defPat(l.r)};Y=l;r=rng(S.seed*31+q*101+7);loose=(100-l.tight)/15;tmp[0].fill(0);tmp[1].fill(0);ev.push({name:q1.n,gm:GM[l.i]||0,drum:isD,notes:[]});
    const from=l===lead0?0:l.lv;
    for(const s of P.sec){
      if(l.r==='melody'||l.r==='answer'){
        const reps=Math.max(1,Math.round(s.bars/L));
        if(s.lv===1.5){if(l.r==='melody'){const lim=s.bars*16,keep=N.filter(k=>k.pos+k.len<=lim);const g=q1.g;let o=0;while(avg+o<g[0])o+=12;while(avg+o>g[1])o-=12;keep.forEach(k=>note(lay,k.midi+S.key+o,s.at*bar+k.pos*u+sw(k.pos%16),k.len*u,.6,{tune:1}))}continue}
        if(s.lv<Math.max(1,from)||l.r==='melody'&&useV&&s.lv<2)continue;
        for(let z=0;z<reps;z++){const b0=s.at+z*L;if(l.r==='answer')PART.answer(lay,b0,s.lv);else{PART.tune(lay,b0,1);if(s.lv>=3&&q1.amp&&D.g!=='Popular')PART.tune(lay,b0,.6,1)}}continue}
      for(let i=0;i<s.bars;i++){
        const b=s.at+i,out=s.name==='Outro',end=out&&i===s.bars-1;if(s.lv<from&&!(end&&from<=1&&l.r!=='perc'))continue;
        const ci=out?(i?0:L-1):i%L,c=end?{root:A.key.root,q:A.key.mode==='minor'?'m':'M'}:A.chords[ci];let v=voic[ci];if(end)v=[0,c.q==='m'?3:4,7].map(z=>{z=(c.root+S.key+z+120)%12+48;return z<55?z+12:z}).sort((a,z)=>a-z);
        if(l.r==='beat')PART.beat(lay,b,s,i,s.lv,end);else if(l.r==='perc')PART.perc(lay,b,i);else PART[l.r](lay,b,c,v,s.lv,end);
      }
    }
    // tone, drive, place
    for(const c of tmp){if(q1.amp||l.r==='power')amp(c,Math.min(1,(l.r==='power'?Math.max(.7,q1.amp||0):q1.amp)+l.drive/250));else if(l.drive){const p=peakAbs(c),k=(1+l.drive*.14)/p;for(let i=0;i<LEN;i++)c[i]=Math.tanh(c[i]*k)*p}
      if(l.tone<0)biquad(c,'lp',15000*2**(l.tone/100*5));else if(l.tone>0){biquad(c,'hs',3200,.7,l.tone*.1);biquad(c,'ls',250,.7,-l.tone*.04)}}
    const lv=level(...tmp);if(lv!==null){
      const g=10**(Math.max(-40,Math.min(24,AIM[l.r]+(l.r==='melody'&&useV?-5.5:0)+l.trim-lv))/20)*(l.vol/100)**1.6,th=(l.pan/100+1)*Math.PI/4,gl=g*Math.min(1,Math.cos(th)*1.414),gr=g*Math.min(1,Math.sin(th)*1.414),to=isD?drums:band,w=l.space/100*.75,e=l.r==='melody'?.16:l.r==='answer'?.14:0,[a,z]=tmp,[bl,br]=to;
      for(let i=0;i<LEN;i++){const p=a[i]*gl,o=z[i]*gr;bl[i]+=p;br[i]+=o;wet[i]+=(p+o)*.5*w;if(e)dly[i]+=(p+o)*.5*e}
    }
    tick(.12+.36*(q+1)/on.length);await new Promise(z=>setTimeout(z));
  }

  /* ----- effects, your voice, and the final mix ----- */
  const C=new OfflineAudioContext(2,LEN,Rate),G=(v=1,to)=>{const g=C.createGain();g.gain.value=v;if(to)g.connect(to);return g},Q=(type,f,q,g,to)=>{const b=C.createBiquadFilter();b.type=type;b.frequency.value=f;if(q)b.Q.value=q;if(g)b.gain.value=g;b.connect(to);return b};
  const comp=(th,ra,at,re,to)=>{const c=C.createDynamicsCompressor();c.threshold.value=th;c.ratio.value=ra;c.attack.value=at;c.release.value=re;c.knee.value=8;c.connect(to);return c},curve=k=>{const a=new Float32Array(2049);for(let i=0;i<2049;i++)a[i]=Math.tanh(k*(i/1024-1))/Math.tanh(k);return a},shape=(k,to)=>{const w=C.createWaveShaper();w.curve=curve(k);w.connect(to);return w};
  const pan=(p,to)=>{if(!C.createStereoPanner)return to;const n=C.createStereoPanner();n.pan.value=p;n.connect(to);return n},src=(chs,to)=>{const b=C.createBuffer(chs.length,LEN,Rate);chs.forEach((d,c)=>b.getChannelData(c).set(d));const n=C.createBufferSource();n.buffer=b;n.connect(to);n.start(0)};
  const out=comp(-16,2,.02,.2,C.destination),sat=shape(1.15,out),air=Q('highshelf',9000,0,D.dusty?-7:1.5,sat),mst=Q('highpass',28,.7,0,air),duck=G(1,mst);r=rng(99);
  const rs=D.rev,ir=C.createBuffer(2,Math.floor(rs*Rate),Rate);for(let c=0;c<2;c++){const d=ir.getChannelData(c);let z=0;for(let i=0;i<d.length;i++){const q=i/d.length;z+=(.75-.6*q)*((r()*2-1)-z);d[i]=z*Math.exp(-6.2*q)*Math.min(1,i/500)}}
  const rv=C.createConvolver();rv.buffer=ir;const rin=Q('highpass',240,.7,0,rv);rv.connect(G(.95,duck));const dl=C.createDelay(2);dl.delayTime.value=Math.min(1.9,u*6);const fb=G(.32),lpd=Q('lowpass',3200,.7,0,fb);dl.connect(lpd);fb.connect(dl);const dout=G(.55,pan(.35,duck));dl.connect(dout);dout.connect(rin);
  src(band,duck);src(drums,mst);src([wet],rin);src([dly],dl);band.length=drums.length=tmp.length=0;
  if(D.duck&&on.some(l=>l.r==='beat')){const B=BEATS[D.beat];for(const s of P.sec)if(s.lv>=1)for(let i=0;i<s.bars;i++)for(let q=0;q<16;q++)if(B[s.lv>=2?1:0].k[q]==='x'){const t=T(s.at+i,q);duck.gain.setTargetAtTime(1-D.duck,t,.006);duck.gain.setTargetAtTime(1,t+.05,D.duck>.5?.085:.07)}}
  for(const s of P.sec){const n=P.sec[P.sec.indexOf(s)+1];if(!n||n.lv<2||D.g==='Rock and metal')continue;const t0=(s.at+s.bars-1)*bar,b=C.createBuffer(1,Math.ceil(bar*Rate),Rate),d=b.getChannelData(0);for(let q=0;q<d.length;q++)d[q]=(r()*2-1)*(q/d.length)**2.5;const k=C.createBufferSource();k.buffer=b;const f=Q('bandpass',900,.8,0,G(D.g==='Electronic'||S.style==='kpop'||S.style==='pop'?.12:.025,duck));f.frequency.setValueAtTime(500,t0);f.frequency.exponentialRampToValueAtTime(7000,t0+bar);k.connect(f);k.start(t0)}
  if(D.dusty){const n=C.createBuffer(1,Rate*4,Rate),d=n.getChannelData(0);let z=0;for(let i=0;i<d.length;i++){z+=.08*((r()*2-1)-z);d[i]=z*.05+(r()<.00012?(r()-.5)*.6:0)}const s=C.createBufferSource();s.buffer=n;s.loop=true;s.connect(G(.1,mst));s.start(0)}
  if(useV){
    const Vp=voicePlan(x,sr,A,u,S.key),mk=y=>{const b=C.createBuffer(1,y.length,sr);b.getChannelData(0).set(y);return b},same=k=>k.midi,vb={},jobs=[['main',same,.35,0]];
    if(X.thick>0)jobs.push(['dl',same,.55,-9],['dr',same,.2,10]);if(X.harm>0)jobs.push(['hi',third,.3,0]);if(X.harm>=75)jobs.push(['lo',k=>k.midi-12,.3,4]);
    for(const[n,f,w,c]of jobs){vb[n]=mk(sing(Vp,f,w,c,n==='main'?X.tune:Math.max(70,X.tune),X.char));await new Promise(q=>setTimeout(q))}
    tick(.58);
    const bus=G(10**(-6.5/20)*((S.voxVol??100)/100)**1.6,mst),vc=comp(-24,4,.004,.12,bus),bright=(X.air-50)/50,body=(X.body-50)/50;
    let ch=Q('highshelf',7500,0,4+bright*7,vc);ch=Q('peaking',2800,.9,3.5+bright*2,ch);ch=Q('peaking',320,1,-3+body*2,ch);ch=Q('lowshelf',190,0,body*6,ch);if(X.drive)ch=shape(1+X.drive*.13,ch);if(X.air<40)ch=Q('lowpass',3200+X.air*320,.8,0,ch);
    const vIn=Q('highpass',body<0?100-body*330:100,.7,0,ch),ex=shape(6,Q('highpass',2200,.7,0,G(.1*(1+bright),vc)));const hs=C.createBiquadFilter();hs.type='highpass';hs.frequency.value=500;hs.connect(ex);vIn.connect(hs);
    const s1=G(.3*X.space/45,rin),s2=G(.2*X.echo/30,dl);bus.connect(s1);bus.connect(s2);const vBG=Q('highpass',220,.7,0,Q('highshelf',6000,0,3,bus));
    const vox=(n,t,g,p,to=vIn)=>{if(!vb[n]||g<=0)return;const s=C.createBufferSource();s.buffer=vb[n];const a=t-Vp.pre;s.connect(G(g,p?pan(p,to):to));s.start(Math.max(0,a),Math.max(0,-a))},tk=X.thick/50,hm=X.harm/50;
    for(const s of P.sec){if(s.lv<1||s.lv===1.5)continue;for(let q=0;q<s.bars/L;q++){const t=(s.at+q*L)*bar,full=s.lv>=2;vox('main',t,full?1:.78);const k=full?1:tk>1?.5:0;vox('dl',t+.013,.34*tk*k,-.75,vBG);vox('dr',t+.021,.34*tk*k,.75,vBG);const h=full?1:hm>1.3?.6:0;vox('hi',t+.008,(s.lv>=3?.42:.26)*hm*h,s.lv>=3?.35:.5,vBG);vox('lo',t+.016,.3*hm*h,-.4,vBG)}}
    ev.unshift({name:'Voice',gm:53,notes:P.sec.filter(s=>s.lv>=1&&s.lv!==1.5).flatMap(s=>Array.from({length:Math.round(s.bars/L)},(_,q)=>N.map(k=>[k.midi+S.key,(s.at+q*L)*bar+k.pos*u,k.len*u,95])).flat())});
  }
  tick(.62);await new Promise(q=>setTimeout(q));const buf=await C.startRendering();tick(.88);await new Promise(q=>setTimeout(q));
  const info=master(buf,D.loud||(D.dusty?-14.5:D.g==='Rock and metal'?-12:-12.5),(P.bars*bar-bar*.4)*Rate);tick(1);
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
  ev.slice(0,15).forEach(({name,gm,drum,notes},n)=>{const c=drum?9:n<9?n:n+1,a=[],nm=str(name.normalize('NFD').replace(/[^ -~]/g,''));if(c>15)return;for(const[m,t,d,v]of notes)if(m>=0&&m<128)a.push([tick(t+d)-1,0x80|c,m,0],[tick(t),0x90|c,m,Math.max(1,Math.min(127,Math.round(v)))]);a.sort((p,q)=>p[0]-q[0]||p[1]-q[1]);let p=0;const e=[0,255,3,nm.length,...nm,0,192|c,gm];for(const[t,...m]of a){const q=Math.max(0,t);e.push(...vl(Math.max(0,q-p)),...m);p=Math.max(p,q)}T.push(trk(e))});
  return new Blob([new Uint8Array([...str('MThd'),...be(6,4),...be(1,2),...be(T.length,2),...be(480,2),...T.flat()])],{type:'audio/midi'});
}
