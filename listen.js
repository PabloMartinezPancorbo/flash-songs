// listen.js: turns a recording into notes, key, tempo and chords.
'use strict';
const SF0=(()=>{
  let buf=null;const cache={};
  const get=(n,I=Float32Array)=>{
    if(!buf){const s=atob(SF0_DATA);buf=new Uint8Array(s.length);for(let i=0;i<s.length;i++)buf[i]=s.charCodeAt(i);buf=buf.buffer}
    return cache[n]||(cache[n]=new I(buf,SF0_INDEX[n][0],SF0_INDEX[n][1]));
  };
  function fft(re,im){
    const n=re.length;
    for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
    for(let L=2;L<=n;L<<=1){
      const a=-2*Math.PI/L,h=L>>1;
      for(let k=0;k<h;k++){
        const c=Math.cos(a*k),s=Math.sin(a*k);
        for(let i=k;i<n;i+=L){const j=i+h,x=re[j]*c-im[j]*s,y=re[j]*s+im[j]*c;re[j]=re[i]-x;im[j]=im[i]-y;re[i]+=x;im[i]+=y}
      }
    }
  }
  // Log-mel picture of the sound at one window size: 128 bands by T frames.
  function mel(x,f0,T,N,win,idx,val){
    const out=new Float32Array(128*T),w=get(win),ix=get(idx,Int32Array),v=get(val),re=new Float64Array(N),im=new Float64Array(N);
    for(let t=0;t<T;t++){
      const s=(f0+t)*256-N/2;
      for(let i=0;i<N;i++){const p=s+i;re[i]=p>=0&&p<x.length?x[p]*w[i]:0;im[i]=0}
      fft(re,im);
      const acc=new Float64Array(128);
      for(let q=0;q<ix.length;q++){const b=(ix[q]/128)|0;acc[ix[q]&127]+=v[q]*Math.sqrt(re[b]*re[b]+im[b]*im[b])}
      for(let m=0;m<128;m++)out[m*T+t]=Math.log(acc[m]+1e-8);
    }
    return out;
  }
  // 2-D convolution over (frequency, time).
  function conv(x,ci,F,T,wn,bn,pad0,padT,dil,outF=F){
    const [co,,kf,kt]=SF0_INDEX[wn][2],w=get(wn),b=get(bn),y=new Float32Array(co*outF*T);
    for(let o=0;o<co;o++){
      y.fill(b[o],o*outF*T,(o+1)*outF*T);
      for(let i=0;i<ci;i++)for(let a=0;a<kf;a++)for(let c=0;c<kt;c++){
        const g=w[((o*ci+i)*kf+a)*kt+c],d=c-padT,t0=Math.max(0,-d),t1=Math.min(T,T-d);
        for(let f=0;f<outF;f++){
          const sf=f+a*dil-pad0;if(sf<0||sf>=F)continue;
          const p=(i*F+sf)*T+d,q=(o*outF+f)*T;
          for(let t=t0;t<t1;t++)y[q+t]+=g*x[p+t];
        }
      }
    }
    return y;
  }
  const relu=x=>{for(let i=0;i<x.length;i++)if(x[i]<0)x[i]=0;return x};
  const add=(a,b)=>{for(let i=0;i<b.length;i++)b[i]+=a[i];return b};
  function run(x,f0,T,fmin,fmax){
    const X=new Float32Array(3*128*T);
    X.set(mel(x,f0,T,1024,'v41','v123','v124'),0);X.set(mel(x,f0,T,2048,'v161','v241','v242'),128*T);X.set(mel(x,f0,T,512,'v262','v342','v343'),256*T);
    let h=relu(conv(X,3,128,T,'v353','v354',1,1,1));
    const res=(w1,b1,w2,b2,p,pt,d)=>{h=relu(add(h,conv(relu(conv(h,12,128,T,w1,b1,p,pt,d)),12,128,T,w2,b2,p,pt,d)))};
    res('v357','v358','v361','v362',3,1,1);res('v366','v367','v370','v371',51,0,17);res('v375','v376','v379','v380',54,0,27);
    res('v384','v385','v388','v389',40,0,40);res('v393','v394','v397','v398',48,0,48);res('v402','v403','v406','v407',6,1,2);
    const cut=new Float32Array(12*96*T);for(let c=0;c<12;c++)cut.set(h.subarray(c*128*T,(c*128+96)*T),c*96*T);
    const g=relu(conv(cut,12,96,T,'v413','v414',1,1,1,95)),u=conv(g,4,95,T,'v417','v418',2,0,1),lg=conv(g,4,95,T,'v425','v426',0,0,1);
    const five=new Float32Array(5*T).fill(-1e9);
    for(let c=0;c<4;c++)for(let f=0;f<95;f++)for(let t=0;t<T;t++){const v=u[(c*95+f)*T+t];if(v>five[c*T+t])five[c*T+t]=v}
    for(let t=0;t<T;t++){let s=0;for(let i=0;i<384;i++)s+=X[i*T+t];five[4*T+t]=s/384}
    const w=get('v430'),b=get('v431'),w2=get('v434'),b2=get('v435')[0],bins=get('v455'),pitch=new Float32Array(T),conf=new Float32Array(T);
    for(let t=0;t<T;t++){
      let z=b2;
      for(let o=0;o<16;o++){let s=b[o];for(let i=0;i<5;i++)for(let k=0;k<3;k++){const q=t+k-1;if(q>=0&&q<T)s+=w[(o*5+i)*3+k]*five[i*T+q]}if(s>0)z+=s*w2[o]}
      let best=-1,bv=-Infinity,all=0,av=-Infinity;
      for(let f=0;f<95;f++){const v=lg[f*T+t],hz=Math.exp(bins[f]);if(v>av){av=v;all=hz}if(hz>=fmin&&hz<=fmax&&v>bv){bv=v;best=f}}
      let a=0,s=0;for(let f=Math.max(0,best-1);f<=Math.min(94,best+1);f++){const hz=Math.exp(bins[f]);if(hz<fmin||hz>fmax)continue;const e=Math.exp(lg[f*T+t]-bv);s+=e;a+=e*bins[f]}
      pitch[t]=Math.exp(a/s);conf[t]=all>=fmin&&all<=fmax?1/(1+Math.exp(-z)):0;
    }
    return{pitch,conf};
  }
  // x: mono audio at 16 kHz. One value every 16 ms.
  return async(x,tick=()=>{},fmin=70,fmax=1100)=>{
    const n=Math.max(1,Math.floor(x.length/256)),pitch=new Float32Array(n),conf=new Float32Array(n),loud=new Float32Array(n);
    for(let s=0;s<n;s+=160){
      const e=Math.min(n,s+160),l=Math.max(0,s-11),r=Math.min(n,e+10),o=run(x,l,r-l,fmin,fmax);
      pitch.set(o.pitch.subarray(s-l,e-l),s);conf.set(o.conf.subarray(s-l,e-l),s);
      tick(e/n);await new Promise(r=>setTimeout(r));
    }
    for(let t=0;t<n;t++){let p=0,m=0;for(let i=Math.max(0,t*256-256);i<Math.min(x.length,t*256+256);i++){p+=x[i]*x[i];m=Math.max(m,Math.abs(x[i]))}loud[t]=10*Math.log10(p/512+1e-12);if(m<1e-3)conf[t]=0}
    return{pitch,conf,loud,hop:.016};
  };
})();

function resample(x,from,to){
  if(from===to)return x;
  const r=from/to,n=Math.floor(x.length/r),y=new Float32Array(n),W=16*Math.max(1,r),fc=Math.min(1,1/r)*.95;
  for(let i=0;i<n;i++){
    const c=i*r;let s=0,g=0;
    for(let k=Math.max(0,Math.ceil(c-W));k<=Math.min(x.length-1,c+W);k++){const d=k-c,a=Math.PI*d*fc,w=(d?Math.sin(a)/a:1)*(.5+.5*Math.cos(Math.PI*d/W));s+=x[k]*w;g+=w}
    y[i]=s/g;
  }
  return y;
}
const median=a=>{const b=[...a].sort((x,y)=>x-y);return b.length?b[b.length>>1]:0};
const hz2m=f=>69+12*Math.log2(f/440),m2hz=m=>440*2**((m-69)/12);

// Pitch curve to notes: a Viterbi path over "rest" and every semitone, then splits where the voice re-attacks.
function findNotes(F){
  const n=F.pitch.length,m=Float32Array.from(F.pitch,hz2m);
  const loudV=[...F.loud].filter((_,i)=>F.conf[i]>.5),top=loudV.length?[...loudV].sort((a,b)=>a-b)[Math.floor(loudV.length*.9)]:-60;
  const on=t=>F.conf[t]>=.5&&F.loud[t]>top-32;
  let c=0,s=0;
  for(let t=1;t<n;t++)if(on(t)&&Math.abs(m[t]-m[t-1])<.15){const a=2*Math.PI*m[t];c+=Math.cos(a);s+=Math.sin(a)}
  const tune=c||s?Math.atan2(s,c)/(2*Math.PI):0,LO=34,K=56;
  let cost=new Float64Array(K+1).fill(1e9);cost[0]=0;const back=[];
  for(let t=0;t<n;t++){
    let bi=0;for(let i=1;i<=K;i++)if(cost[i]<cost[bi])bi=i;
    const nx=new Float64Array(K+1),bk=new Uint8Array(K+1),v=on(t);
    for(let i=0;i<=K;i++){
      const sw=cost[bi]+(i?7:3.5);let p=i,q=cost[i];if(sw<q){q=sw;p=bi}
      nx[i]=q+(i?(v?Math.min(5,((m[t]-tune-(LO+i-1))/.5)**2/2):1.1):(v?2.2:.1));bk[i]=p;
    }
    cost=nx;back.push(bk);
  }
  let st=0;for(let i=1;i<=K;i++)if(cost[i]<cost[st])st=i;
  const path=new Uint8Array(n);for(let t=n-1;t>=0;t--){path[t]=st;st=back[t][st]}
  const L=F.loud.map((_,t)=>{let a=0,k=0;for(let j=Math.max(0,t-1);j<=Math.min(n-1,t+1);j++){a+=F.loud[j];k++}return a/k});
  const segs=[];
  for(let t=0;t<n;){let e=t;while(e<n&&path[e]===path[t])e++;if(path[t]){
    let a=t;
    for(let i=t+5;i<e-5;i++){
      let isMin=true;for(let j=i-4;j<=i+4;j++)if(L[j]<L[i])isMin=false;
      if(!isMin)continue;
      let l=-99,r=-99;for(let j=Math.max(a,i-14);j<i;j++)l=Math.max(l,L[j]);for(let j=i+1;j<Math.min(e,i+14);j++)r=Math.max(r,L[j]);
      if(l-L[i]>6&&r-L[i]>6&&i-a>=5){segs.push([a,i]);a=i}
    }
    segs.push([a,e]);
  }t=e}
  const notes=[];
  for(const[a,e]of segs){
    let f=[];for(let t=a+Math.floor((e-a)*.2);t<e-Math.floor((e-a)*.1);t++)if(on(t))f.push(m[t]);
    if(e-a<6||f.length<3)continue;
    const raw=median(f)-tune;let v=-99;for(let t=a;t<e;t++)v=Math.max(v,L[t]);
    let a1=a;while(a1<e-3&&!on(a1))a1++;let e1=e;while(e1>a1+3&&!on(e1-1))e1--;
    notes.push({on:a1*F.hop,off:e1*F.hop,raw,midi:Math.round(raw),vel:Math.max(.45,Math.min(1,1+(v-top)/24))});
  }
  // A quick slide on the way to a note belongs to that note, unless the voice starts afresh.
  for(let i=0;i<notes.length;i++){const k=notes[i],d=k.off-k.on;if(d>=.125||notes.length<4)continue;const p=notes[i-1],n=notes[i+1],near=(q,gap)=>q&&gap<.035&&Math.abs(q.raw-k.raw)<2.3&&q.off-q.on>d*1.3;
    const toN=near(n,n&&n.on-k.off),toP=near(p,p&&k.on-p.off);if(!toN&&!toP)continue;if(toN&&(!toP||Math.abs(n.raw-k.raw)<=Math.abs(p.raw-k.raw)+.5))n.on=k.on;else p.off=k.off;notes.splice(i--,1)}
  return{notes,tune};
}
// Singing without a band drifts flat or sharp. Find the scale and the slow drift that explain the whole tune best,
// then write down the notes the singer meant. Sets midi and drift on each note and returns the key.
function meant(notes){
  const D=[];for(let d=-16;d<=16;d++)D.push(d/10);let best=null;
  for(let r=0;r<12;r++){const S=SCALE.major.map(x=>(x+r)%12),dist=v=>{let b=9;for(let m=Math.floor(v)-1;m<=Math.floor(v)+2;m++)if(S.includes(((m%12)+12)%12))b=Math.min(b,Math.abs(v-m));return b};
    let c=D.map(d=>Math.abs(d)>.6?1e9:d*d*3);const bk=[];
    notes.forEach((k,i)=>{const w=.35+Math.min(1,(k.off-k.on)/.35),gap=i?Math.min(1,(k.on-notes[i-1].on)/.5):1,n=[],b=[];D.forEach((d,y)=>{let v=1e9,z=0;for(let x=Math.max(0,y-3);x<=Math.min(D.length-1,y+3);x++){const q=c[x]+(i?Math.abs(x-y)*.42/(.4+gap*.6):x===y?0:1e9);if(q<v){v=q;z=x}}const e=dist(k.raw-d);n.push(v+w*Math.min(3.2,e*e/.09)+.06*d*d);b.push(z)});c=n;bk.push(b)});
    let y=0;c.forEach((v,i)=>{if(v<c[y])y=i});if(!best||c[y]<best.c){const p=[];let z=y;for(let i=notes.length-1;i>=0;i--){p.unshift(D[z]);z=bk[i][z]}best={c:c[y],r,p,S}}}
  const loose=median(notes.map((k,i)=>{const v=k.raw-best.p[i];return Math.abs(v-Math.round(v))}))>.17;
  notes.forEach((k,i)=>{const v=k.raw-best.p[i];k.drift=best.p[i];let m=Math.round(v);if(!best.S.includes(((m%12)+12)%12)&&(loose||Math.abs(v-m)>.25||k.off-k.on<.18)){const d=v>=m?1:-1;m=best.S.includes((((m+d)%12)+12)%12)?m+d:m-d}k.midi=m});
  const g=findKey(notes),maj=best.r,min=(best.r+9)%12;if(g.root===maj&&g.mode==='major'||g.root===min&&g.mode==='minor')return g;
  // the scale is settled; let the weight and the last note choose between its major and minor home
  const wt=r=>notes.reduce((q,k,i)=>q+((((k.midi-r)%12)+12)%12===0?1:(((k.midi-r)%12)+12)%12===7?.5:0)*Math.min(8,k.len)*(i===notes.length-1?2.5:1),0);return wt(maj)>=wt(min)?{root:maj,mode:'major'}:{root:min,mode:'minor'};
}

// Hums drift, so the beat length is re-estimated from note to note while fitting a grid of sixteenths.
function findTempo(notes){
  if(notes.length<2){notes.forEach(k=>{k.pos=0;k.len=4});return 90}
  const iv=notes.slice(1).map((k,i)=>k.on-notes[i].on);let best=null;
  for(let bpm=58;bpm<=152;bpm+=1){
    let u=15/bpm,c=0,W=0;const steps=[],us=[];
    for(const d of iv){
      let bn=1,bc=1e9;const g=d/u;
      for(let k=Math.max(1,Math.floor(g)-1);k<=Math.ceil(g)+1;k++){const e=3*Math.abs(Math.log2(g/k))*Math.min(1,k/3+.3)+(k%4===0?0:k%2===0?.05:.3);if(e<bc){bc=e;bn=k}}
      steps.push(bn);c+=bc;W++;u=u*.85+.15*Math.max(u*.85,Math.min(u*1.15,d/bn));us.push(u);
    }
    c=c/W+.22*Math.log2(bpm/92)**2;
    if(!best||c<best.c)best={c,steps,bpm:15/median(us)};
  }
  let p=0;const u=15/best.bpm;
  notes.forEach((k,i)=>{k.pos=p;const s=best.steps[i],d=k.off-k.on;
    if(s){k.len=d/iv[i]>.62?s:Math.max(1,Math.min(s,Math.round(d/iv[i]*s)));p+=s}else k.len=Math.max(2,Math.min(16,Math.round(d/u)))});
  return best.bpm;
}
const ACC=[1,0,.25,0,.55,0,.25,0,.85,0,.25,0,.5,0,.25,0];
function placeBars(notes){
  let bs=0,bv=-1e9;
  for(let s=0;s<16;s+=2){let v=s===0?1.2:0;for(const k of notes)v+=ACC[(k.pos+s)%16]*Math.sqrt(k.len);if(v>bv){bv=v;bs=s}}
  notes.forEach(k=>k.pos+=bs);
  const end=Math.max(...notes.map(k=>k.pos+Math.min(k.len,4)));let bars=Math.max(2,Math.ceil(end/16));if(bars%2)bars++;
  bars=Math.min(16,bars);
  notes.forEach(k=>{k.len=Math.min(k.len,bars*16-k.pos)});
  return bars;
}
const NAMES=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const SCALE={major:[0,2,4,5,7,9,11],minor:[0,2,3,5,7,8,10]};
function findKey(notes){
  const P={major:[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88],minor:[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17]};
  const h=new Array(12).fill(0);notes.forEach((k,i)=>h[((k.midi%12)+12)%12]+=Math.min(8,k.len)*(i===notes.length-1?1.8:i?1:1.2));
  const z=a=>{const m=a.reduce((x,y)=>x+y)/12,s=Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0))||1;return a.map(x=>(x-m)/s)},H=z(h);let b={v:-9};
  for(const mode in P){const p=z(P[mode]);for(let r=0;r<12;r++){let v=0;for(let i=0;i<12;i++)v+=H[(i+r)%12]*p[i];
    const tot=h.reduce((a,c)=>a+c);let out=0;for(let i=0;i<12;i++)if(!SCALE[mode].includes(i))out+=h[(i+r)%12]*(mode==='minor'&&i===11?.4:1);v-=45*out/tot; // clear sung notes outside the scale count against a key
    if(v>b.v)b={v,root:r,mode}}}
  return{root:b.root,mode:b.mode};
}
// One chord a bar: the best path between "fits the melody" and "moves the way songs move".
const CH={major:[[0,'M'],[2,'m'],[4,'m'],[5,'M'],[7,'M'],[9,'m']],minor:[[0,'m'],[3,'M'],[5,'m'],[7,'M'],[8,'M'],[10,'M']]};
const MOVE={major:[[0,.3,.1,.9,.9,.9],[.2,0,.1,.3,1,.1],[0,.1,0,.9,.1,.9],[.9,.4,.1,0,1,.4],[.9,0,.1,.5,0,1],[.3,.6,.3,1,.7,0]],minor:[[0,.5,.6,.3,1,.9],[.2,0,.4,.2,.8,1],[.8,.2,0,.9,.2,.6],[1.1,0,.1,0,.6,0],[.4,.9,.4,.5,0,1],[.9,.9,.1,.1,.6,0]]};
function findChords(notes,key,bars,seed=0,prog=null){ // prog: the chord loop a genre leans on, in semitones from the key
  const C=CH[key.mode],M=MOVE[key.mode],rnd=rng(seed*77+5),bias=Array.from({length:bars},()=>C.map(()=>seed?rnd()*1.5:0));
  const fit=(b,[d,q],i)=>{
    const r=key.root+d,t=[r,r+(q==='M'?4:3),r+7].map(x=>x%12);let s=0,w=0;
    for(const k of notes){const a=Math.max(k.pos,b*16),e=Math.min(k.pos+k.len,b*16+16);if(e<=a)continue;const g=(e-a)*(.4+ACC[a%16]),p=((k.midi%12)+12)%12;w+=g;s+=g*(p===t[0]?1.1:t.includes(p)?1:-.7)}
    return(w?2.4*s/w:0)+bias[b][i]+(prog&&!seed&&d===prog[b%prog.length]?1.4:0)+(b===0&&d===0?.8:0)+(b===bars-1&&(d===0||d===7)?.4:0);
  };
  let sc=C.map((c,i)=>fit(0,c,i));const bk=[];
  for(let b=1;b<bars;b++){const n=[],p=[];C.forEach((c,i)=>{let bi=0,bv=-1e9;sc.forEach((v,j)=>{const x=v+M[j][i];if(x>bv){bv=x;bi=j}});n.push(bv+fit(b,c,i));p.push(bi)});sc=n;bk.push(p)}
  let i=sc.indexOf(Math.max(...sc));const o=[i];for(let b=bars-2;b>=0;b--){i=bk[b][i];o.unshift(i)}
  return o.map(j=>({root:(key.root+C[j][0])%12,q:C[j][1]}));
}
const chordName=c=>NAMES[c.root]+(c.q==='m'?'m':'');
function rng(a){a=(a*2654435761)>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

async function listen(x,sr,tick){
  let pk=0;for(const v of x)pk=Math.max(pk,Math.abs(v));if(pk<.002)throw Error('silent');
  const y=resample(x,sr,16000);for(let i=0;i<y.length;i++)y[i]*=.7/pk;
  const F=await SF0(y,tick),{notes,tune}=findNotes(F);
  if(notes.length<3)throw Error('few');
  const bpm=findTempo(notes),bars=placeBars(notes);
  const key=meant(notes);
  return{F,notes:notes.filter(k=>k.len>0),tune,bpm,bars,key};
}
// A made-up, off-key, uneven hum to try the page with.
const DEMO=[[62,6],[64,2],[67,8],[66,4],[64,4],[62,8],[59,6],[62,2],[64,8],[62,4],[57,4],[59,8]];
function demoHum(sr=44100,mel=DEMO,opt={}){
  const {bpm=88,cents=.32,jit=.05,seed=3,noise=.004}=opt,r=rng(seed),u=15/bpm,ev=[];let t=.4;
  for(const[m,l]of mel){ev.push({t:t+(r()-.5)*jit,d:l*u*.86,m:m+(r()-.5)*2*cents});t+=l*u*(1+(r()-.5)*.08)}
  const x=new Float32Array(Math.ceil((t+.5)*sr));let ph=0;
  const form=[[300,90,1],[1050,160,.22],[2300,250,.12],[3100,300,.06]];
  for(const e of ev){
    const a=Math.floor(e.t*sr),n=Math.floor(e.d*sr);
    for(let i=0;i<n;i++){
      const s=i/sr,g=Math.min(1,s/.05)*Math.min(1,(n-i)/sr/.07),m=e.m-.9*Math.exp(-s/.035)+.18*Math.min(1,s/.4)*Math.sin(2*Math.PI*5.3*s)+.06*Math.sin(s*9+e.t),f=m2hz(m);
      ph+=f/sr;let v=0;
      for(let h=1;h<=18&&h*f<5000;h++){let q=.02;for(const[c,b,k]of form)q+=k/(1+((h*f-c)/b)**2);v+=q*Math.sin(2*Math.PI*h*ph)/Math.sqrt(h)}
      x[a+i]+=v*g*.32;
    }
  }
  for(let i=0;i<x.length;i++)x[i]+=(r()-.5)*2*noise;
  return x;
}
