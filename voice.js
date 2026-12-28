// voice.js: takes a hummed or sung recording and performs it again: clean, in tune, in time, with steady volume,
// smooth slides and vibrato. It moves single vibrations of the real voice around (TD-PSOLA), so it stays the singer's own.
'use strict';
// Remove steady background noise, learned from the quietest moments.
function cleanUp(x,F,sr){
  const N=2048,H=512,nb=N/2+1,T=Math.floor((x.length-N)/H);if(T<8)return x;
  const w=new Float64Array(N);for(let i=0;i<N;i++)w[i]=Math.sqrt(.5-.5*Math.cos(2*Math.PI*i/N));
  const fft=(re,im,inv)=>{const n=re.length;for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
    for(let L=2;L<=n;L<<=1){const a=(inv?2:-2)*Math.PI/L,h=L>>1;for(let k=0;k<h;k++){const c=Math.cos(a*k),s=Math.sin(a*k);for(let i=k;i<n;i+=L){const j=i+h,p=re[j]*c-im[j]*s,q=re[j]*s+im[j]*c;re[j]=re[i]-p;im[j]=im[i]-q;re[i]+=p;im[i]+=q}}}};
  const top=Math.max(...F.loud),still=[];for(let t=0;t<T;t++){const f=Math.min(F.loud.length-1,Math.round((t*H+N/2)/sr/F.hop));if(F.conf[f]<.3&&F.loud[f]>-110)still.push([F.loud[f],t])}
  if(still.length<4)return x;still.sort((a,b)=>a[0]-b[0]);const use=still.slice(0,Math.max(4,still.length>>1));if(use[0][0]<top-62)return x;
  const re=new Float64Array(N),im=new Float64Array(N),floor=new Float64Array(nb),load=t=>{for(let i=0;i<N;i++){re[i]=x[t*H+i]*w[i];im[i]=0}fft(re,im)};
  for(const[,t]of use){load(t);for(let k=0;k<nb;k++)floor[k]+=(re[k]*re[k]+im[k]*im[k])/use.length}
  const y=new Float32Array(x.length),g=new Float64Array(nb).fill(1);
  for(let t=0;t<T;t++){load(t);for(let k=0;k<nb;k++){const p=re[k]*re[k]+im[k]*im[k],q=Math.max(.1,1-2.2*floor[k]/(p+1e-20));g[k]=q>g[k]?q*.7+g[k]*.3:q*.35+g[k]*.65}
    for(let k=0;k<nb;k++){const q=(g[Math.max(0,k-1)]+2*g[k]+g[Math.min(nb-1,k+1)])/4;re[k]*=q;im[k]*=q;if(k&&k<nb-1){re[N-k]=re[k];im[N-k]=-im[k]}}
    fft(re,im,true);for(let i=0;i<N;i++)y[t*H+i]+=re[i]/N*w[i]*.5}
  return y;
}
// Everything about the recording that all the voices (main, doubles, harmonies) share.
function voicePlan(x0,sr,A,u,shift){
  const N=A.notes,F=A.F,hop=F.hop,pre=.35,nf=F.pitch.length,x=cleanUp(x0,F,sr);
  /* pitch curve without octave slips or holes inside a note */
  const f0=new Float32Array(nf),von=new Uint8Array(nf),top=Math.max(...F.loud);
  for(let t=0;t<nf;t++){f0[t]=hz2m(F.pitch[t]);von[t]=F.conf[t]>.4&&F.loud[t]>top-38?1:0}
  for(const k of N){const a=Math.max(0,Math.floor(k.on/hop)),b=Math.min(nf-1,Math.ceil(k.off/hop)),c=k.raw+A.tune;for(let t=a;t<=b;t++)if(von[t]){const o=Math.round((f0[t]-c)/12);if(o)f0[t]-=12*o;if(Math.abs(f0[t]-c)>3.5)f0[t]=c}
    let l=-1;for(let t=a;t<=b;t++)if(von[t]){if(l>=0&&t-l>1&&t-l<7)for(let q=l+1;q<t;q++){f0[q]=f0[l]+(f0[t]-f0[l])*(q-l)/(t-l);von[q]=1}l=t}}
  const sm=f0.slice();for(let t=2;t<nf-2;t++)if(von[t]&&von[t-1]&&von[t+1]&&von[t-2]&&von[t+2])sm[t]=median([f0[t-2],f0[t-1],f0[t],f0[t+1],f0[t+2]]);
  const at=s=>{const p=Math.max(0,Math.min(nf-1.001,s/hop)),i=p|0,q=p-i;return von[i]&&von[i+1]?sm[i]+(sm[i+1]-sm[i])*q:von[i]?sm[i]:sm[i+1]},voiced=s=>von[Math.max(0,Math.min(nf-1,Math.round(s/hop)))];
  /* one mark per vibration of the vocal cords, each lined up with the one before by comparing the waves */
  const m=new Float32Array(x.length),lp=1-Math.exp(-2*Math.PI*900/sr);let z=0,z2=0;for(let i=0;i<x.length;i++){z+=lp*(x[i]-z);z2+=lp*(z-z2);m[i]=z2}
  const marks=[],per=[],vo=[],amp=[];let p=0;
  while(p<x.length-2){
    if(voiced(p/sr)){
      const T=sr/m2hz(at(p/sr)),fresh=!vo.length||!vo[vo.length-1];let c=p;
      if(fresh){let b=-1e9;for(let i=Math.floor(p);i<Math.min(x.length,p+T);i++)if(m[i]>b){b=m[i];c=i}}
      else{const q=Math.round(marks[marks.length-1]),n=Math.round(T*.75),lo=Math.floor(p-T*.14),hi=Math.ceil(p+T*.14),R=[];let b=-2,bi=0;
        for(let e=lo;e<=hi;e++){let s=0,d=1e-9;for(let i=-n;i<=n;i+=2){const g=m[e+i]||0;s+=(m[q+i]||0)*g;d+=g*g}const v=s/Math.sqrt(d);R.push(v);if(v>b){b=v;bi=R.length-1}}
        c=lo+bi;if(bi&&bi<R.length-1){const a=R[bi-1],e=R[bi+1],k=a-2*R[bi]+e;if(k<0)c+=.5*(a-e)/k}
        c=Math.max(c,marks[marks.length-1]+T*.7)}
      marks.push(c);per.push(T);vo.push(1);p=c+T;
    }else{marks.push(p);per.push(sr*.006);vo.push(0);p+=sr*.006}
  }
  for(let i=0;i<marks.length;i++){const h=Math.round(per[i]),c=Math.round(marks[i]);let e=0;for(let j=-h;j<h;j+=2)e+=(x[c+j]||0)**2;amp.push(Math.sqrt(e/h))}
  for(let i=0;i<marks.length;i++)if(vo[i]){let e=0,n=0;for(let j=Math.max(0,i-6);j<=Math.min(marks.length-1,i+6);j++)if(vo[j]){e+=amp[j];n++}per[i]===0;amp[i]=e/n} // smoothed over a few vibrations
  const ref=median(amp.filter((_,i)=>vo[i]))||1e-3;
  /* time map: attacks and endings keep their natural speed, only the held middle of a note stretches */
  const an=[[Math.max(0,N[0].on-.12),N[0].pos*u-.12]];
  N.forEach((k,i)=>{const o=k.pos*u,nx=N[i+1];an.push([k.on,o]);let so=k.off,eo=Math.max(o+.06,(k.pos+k.len)*u-.02);if(nx){so=Math.min(so,nx.on-.005);eo=Math.min(eo,nx.pos*u-.005)}
    const ds=so-k.on,dq=eo-o;if(ds>.2&&dq>.2){an.push([k.on+.06,o+.06]);an.push([so-.05,eo-.05])}if(ds>.02&&dq>.02)an.push([so,eo])});
  const l=an[an.length-1];an.push([l[0]+.12,l[1]+.12]);const pts=[an[0]];for(const q of an.slice(1)){const w=pts[pts.length-1];if(q[0]>w[0]+.001&&q[1]>w[1]+.001)pts.push(q)}
  return{pts,marks,per,vo,amp,ref,at,voiced,N,F,tune:A.tune,pre,len:Math.ceil((pre+pts[pts.length-1][1]+.1)*sr),x,sr,u,shift,top};
}
// toNote maps a note to the pitch to sing. tune: 0 as sung, 75 professional, 100 hard. vib and steady: 0 to 100. char: size of the voice in semitones.
function sing(P,toNote,{tune=75,vib=45,steady=70,char=0,cents=0,own=.12,seed=1,late=0}={}){
  const{pts,marks,per,vo,amp,ref,at,N,pre,x,sr,u,shift}=P,y=new Float32Array(P.len),r=rng(seed*13+3),soft=Math.min(1,tune/75),hard=Math.max(0,(tune-75)/25),cr=2**(char/12);
  const tg=N.map((k,i)=>toNote(k,i)+shift+cents/100),on=N.map(k=>k.pos*u),off=N.map(k=>(k.pos+k.len)*u),rate=N.map(()=>5.3+(r()-.5)*.5),depth=N.map(()=>.85+r()*.3),ph=N.map(()=>r()*.6);
  const gl=.085*(1-hard)+.0015,S=q=>q<=0?0:q>=1?1:q*q*(3-2*q);
  // The pitch a good singer would aim for at time t: slide between joined notes, a slight scoop into fresh ones, vibrato once a long note settles.
  const aim=(t,k)=>{let v=tg[k];const s=t-on[k],d=off[k]-on[k],tie=k&&on[k]-off[k-1]<.05;
    if(tie){const q=(s+gl*.35)/gl;if(q<1)v=tg[k-1]+(tg[k]-tg[k-1])*S(q)}else if(s<.12)v-=.3*(1-hard)*(1-S((s+.02)/.12));
    const nx=k<N.length-1&&on[k+1]-off[k]<.05;if(nx&&off[k]-t<gl*.35){const q=(t-on[k+1]+gl*.35)/gl;if(q>0)v=tg[k]+(tg[k+1]-tg[k])*S(q)}
    if(vib&&hard<1&&d>.42){const st=Math.min(.32,d*.42),e=S((s-st)/.3)*S((off[k]-t)/.1);if(e>0)v+=e*vib/100*.62*depth[k]*(1-hard)*Math.sin(2*Math.PI*(rate[k]*(s-st)+ph[k]*0))}
    return v};
  const rd=(p)=>{const j=Math.floor(p),q=p-j,a=x[j-1]||0,b=x[j]||0,c=x[j+1]||0,e=x[j+2]||0;return b+.5*q*(c-a+q*(2*a-5*b+4*c-e+q*(3*(b-c)+e-a)))};
  const st=steady/100;let s=0,k=0,mi=0,t=pts[0][1],gs=1;const end=pts[pts.length-1][1];
  while(t<end){
    while(s<pts.length-2&&t>=pts[s+1][1])s++;while(k<N.length-1&&t>=on[k+1])k++;
    const a=pts[s],b=pts[s+1],src=a[0]+(t-a[1])*(b[0]-a[0])/(b[1]-a[1]),q=src*sr;while(mi<marks.length-2&&marks[mi+1]<=q)mi++;
    let i0=mi,i1=mi+1,w=Math.max(0,Math.min(1,(q-marks[i0])/(marks[i1]-marks[i0]||1)));if(!vo[i0]&&vo[i1]&&w>.5){i0=i1;w=0}
    const V=vo[i0],T=per[i0];let O=T,g=1;if(!V||!vo[i1])w=0;
    if(V){const sung=at(src),dev=Math.max(-1,Math.min(1,sung-(N[k].raw+P.tune))),pro=aim(t,k)+dev*own*(1-hard),asIs=N[k].raw+(tg[k]-N[k].midi)+dev;O=sr/m2hz(asIs+(pro-asIs)*soft);
      const lv=amp[i0]*(1-w)+amp[i1]*w,d=off[k]-on[k],e=(t-on[k])/d,want=.86+.14*N[k].vel+(d>.7?.16*Math.sin(Math.PI*Math.min(1,Math.max(0,e))):0); // long notes swell a little
      const fresh=t-on[k]<.05,gt=Math.min(fresh?1.3:2.8,(ref*want/(lv+ref*.05))**st);gs+=(gt-gs)*Math.min(1,O/sr/(gt>gs?.035:.012));g=gs*Math.sqrt(O/T)*S((off[k]+.1-t)/.12)}
    else{gs+=(1-gs)*.2;const f=Math.min(P.F.loud.length-1,Math.round(src/P.F.hop));g=P.F.loud[f]<P.top-32?0:.45}
    if(g>0){const c=(t+pre+late)*sr,h=T,m0=marks[i0],m1=marks[i1],lo=Math.ceil(c-h),hi=Math.floor(c+h);
      for(let o=Math.max(0,lo);o<=hi&&o<y.length;o++){const i=(o-c)*cr,win=.5+.5*Math.cos(Math.PI*(o-c)/h);y[o]+=g*win*(w>0?(1-w)*rd(m0+i)+w*rd(m1+i):rd(m0+i))}}
    t+=O/sr;
  }
  return y;
}
// Tone matching: measure this voice against the balance of a finished pop vocal and close most of the gap, then calm harsh "s" sounds.
const VBAND=[180,350,700,1400,2800,5000,8500],VAIM=[-3,0,-2,-7,-10,-14,-19];
function voiceTone(y,sr){
  const e=VBAND.map(f=>{const z=y.slice();biquad(z,'bp',f,1.1);let s=0;for(let i=0;i<z.length;i+=3)s+=z[i]*z[i];return 10*Math.log10(s/z.length+1e-14)}),b=Math.max(e[0]-VAIM[0],e[1]-VAIM[1],e[2]-VAIM[2])-1.5;
  return e.map((v,i)=>Math.max(-7,Math.min(i>4?6:8,.65*(VAIM[i]+b-v))));
}
function finishVoice(P,y,tone){
  const sr=P.sr,g=tone||voiceTone(y,sr);P.tone=P.tone||g;biquad(y,'hp',75,.7);VBAND.forEach((f,i)=>{if(Math.abs(g[i])>.4)biquad(y,i===6?'hs':'pk',i===6?7000:f,.9,g[i])});
  const h=y.slice();biquad(h,'hp',5200,.7);let a=0,b=0;const ka=1-Math.exp(-1/(.002*sr)),kr=1-Math.exp(-1/(.04*sr));for(let i=0;i<y.length;i++){const p=Math.abs(h[i]),q=Math.abs(y[i]);a+=(p-a)*(p>a?ka:kr);b+=(q-b)*(q>b?ka:kr);const o=a/(b*.38+1e-5);if(o>1)y[i]-=h[i]*(1-1/o)}
  let e=0,n=0;for(let i=0;i<y.length;i+=4)if(Math.abs(y[i])>.005){e+=y[i]*y[i];n++}const k=.13/Math.sqrt(e/(n||1)+1e-9);for(let i=0;i<y.length;i++)y[i]*=k;return y;
}
