// melody.js: reshapes a tune with the habits that well-loved melodies share. It never copies an existing song.
//  - strong beats rest on notes of the chord            - big jumps are answered by a small step back
//  - the first half asks a question, the end comes home  - a good idea is repeated before it changes
// It picks new notes by finding the cheapest path between "what you sang" and "what sounds right".
'use strict';
const SHAPES={
  mine:{n:'As I sang it',d:'Your notes, only tuned.'},
  polished:{n:'Polished',d:'Fixes notes that clash and gives the tune a proper ending.'},
  catchy:{n:'Catchy',d:'Repeats your best idea so it sticks.',echo:1,pent:.5},
  smooth:{n:'Smooth',d:'Small steps, like a lullaby or a ballad.',step:2.4},
  anthem:{n:'Anthem',d:'Climbs to a big moment, then comes home.',rise:1,pent:.3},
  soulful:{n:'Soulful',d:'Five-note scale, with phrases that fall.',pent:1.1,fall:1}
};
function shapeTune(src,key,chords,bars,mode='mine',amt=60){
  const N=src.map(k=>({...k})),M=SHAPES[mode];if(!M||mode==='mine'||amt<=0||N.length<3)return N;
  const a=Math.min(1,amt/100),len=bars*16,pc=m=>((m%12)+12)%12,scale=new Set(SCALE[key.mode].map(d=>pc(d+key.root))),pent=new Set((key.mode==='major'?[0,2,4,7,9]:[0,3,5,7,10]).map(d=>pc(d+key.root)));
  const free=N.map(k=>!k.edited),first=N[0].pos,mids=N.map(k=>k.midi).sort((p,q)=>p-q),mid=mids[mids.length>>1];
  /* rhythm: bring stray notes onto the beat, and let the repeat borrow the rhythm of the first idea */
  const setPos=(i,p)=>{const lo=i?N[i-1].pos+1:0,hi=i<N.length-1?N[i+1].pos-1:len-1;if(p>=lo&&p<=hi)N[i].pos=p};
  if(a>=.35)N.forEach((k,i)=>{if(free[i]&&k.pos%2){const up=ACC[(k.pos+1)%16]>=ACC[k.pos-1]?1:-1;const w=k.pos;setPos(i,w+up);if(k.pos===w)setPos(i,w-up)}});
  const unit=bars>=4?bars/2:1,refOf=N.map(()=>-1);
  if(M.echo&&bars>=2){const U=unit*16; // bars 1-2 state the idea, bars 3-4 repeat it; the last bar is free to end differently
    N.forEach((k,i)=>{const b=Math.floor(k.pos/U);if(b%2===0||k.pos>=len-16&&bars>2)return;let bj=-1,bd=3;for(let j=0;j<i;j++){if(Math.floor(N[j].pos/U)!==b-1)continue;const d=Math.abs(N[j].pos+U-k.pos);if(d<bd){bd=d;bj=j}}
      if(bj>=0){refOf[i]=bj;if(free[i]&&a>=.45)setPos(i,N[bj].pos+U)}})}
  N.forEach((k,i)=>{const n=N[i+1],joined=src[i+1]&&src[i].pos+src[i].len>=src[i+1].pos;if(n)k.len=Math.max(1,joined?n.pos-k.pos:Math.min(k.len,n.pos-k.pos));else k.len=Math.max(1,Math.min(len-k.pos,Math.max(k.len,a>=.35?4:1)))});
  /* where each phrase breathes: after a rest or a long note */
  const ends=N.map((k,i)=>{const n=N[i+1];return !n||n.pos-(k.pos+k.len)>=2||k.len>=6});let half=-1;N.forEach((k,i)=>{if(ends[i]&&i<N.length-1&&k.pos<len*.62&&k.pos>len*.25)half=i});
  const chordAt=p=>{const c=chords[Math.min(bars-1,Math.floor(p/16))];return[c.root,c.root+(c.q==='m'?3:4),c.root+7].map(pc)};
  const solve=ref=>{
    const cand=N.map((k,i)=>{if(!free[i])return[k.midi];const o=[];for(let d=-7;d<=7;d++)if(scale.has(pc(src[i].midi+d))||d===0)o.push(src[i].midi+d);return o});
    const local=(i,m)=>{const k=N[i],s=src[i],ct=chordAt(k.pos),p=pc(m),acc=ACC[k.pos%16]+(k.len>=4?.45:0)+(k.len>=8?.3:0),d=Math.abs(m-s.midi);
      let c=(2.6-2.15*a)*d**.85*(.6+.4*Math.min(2,k.len/4));if(!ct.includes(p)){c+=2.3*acc*(.4+a);if(ct.includes(pc(p-1))&&acc>.5)c+=1.6*a}
      if(!scale.has(p))c+=2.5*a;if(M.pent&&!pent.has(p))c+=M.pent*1.5*a;if(Math.abs(m-mid)>9)c+=(Math.abs(m-mid)-9)*.7;
      const deg=pc(p-key.root),q=k.pos/len;
      if(i===N.length-1)c+=(deg===0?0:deg===7||deg===3||deg===4?1.3:4)*(.3+a);else if(i===half)c+=(deg===0?1.1:deg===2||deg===7||deg===5?0:.4)*a;
      if(M.rise)c+=a*.42*Math.abs(m-(mid-2+(q<.72?q/.72*8.5:8.5-(q-.72)/.28*8)));
      if(M.fall&&i&&ends[i]&&m>N[i-1].midi)c+=.9*a;
      if(ref&&refOf[i]>=0){const j=refOf[i],r=ref[j],same=ct.includes(pc(r));let g=r;if(!same){let b=99;for(const e of ct)for(let o=-24;o<=24;o+=12){const v=e+Math.floor(r/12)*12+o;if(Math.abs(v-r)<Math.abs(b-r))b=v}g=ACC[k.pos%16]>=.5?b:r}c+=1.5*a*Math.min(6,Math.abs(m-g))}
      return c};
    const w=(M.step||1)*(.35+.65*a),iv=d=>{d=Math.abs(d);return w*(d===0?.35:d<=2?0:d<=4?.25:d===5?.55:d===7?.8:d===6?2.6:d<=9?1.7:d===12?1.5:d<12?3.2:5)};
    // the path remembers the last two notes, so it can answer a jump with a step back
    let cost=[],back=[];const C0=cand[0],C1=cand[1];cost=C0.map(p=>C1.map(q=>local(0,p)+local(1,q)+iv(q-p)));
    for(let i=2;i<N.length;i++){const P=cand[i-2],Q=cand[i-1],R=cand[i],n=Q.map(()=>R.map(()=>1e9)),b=Q.map(()=>R.map(()=>0));
      const L=R.map(r=>local(i,r));for(let y=0;y<Q.length;y++)for(let z=0;z<R.length;z++){const d2=R[z]-Q[y],base=iv(d2)+L[z];for(let x=0;x<P.length;x++){const d1=Q[y]-P[x];let c=cost[x][y]+base;if(Math.abs(d1)>=5){if(d1*d2>0)c+=(Math.abs(d2)>2?1.6:.7)*a;else if(d2!==0&&Math.abs(d2)>4)c+=.6*a}if(d1===0&&d2===0)c+=.5*a;if(c<n[y][z]){n[y][z]=c;b[y][z]=x}}}
      cost=n;back.push(b)}
    let y=0,z=0,v=1e9;cost.forEach((r,i)=>r.forEach((c,j)=>{if(c<v){v=c;y=i;z=j}}));const out=[z,y];for(let i=back.length-1;i>=0;i--){const x=back[i][y][z];z=y;y=x;out.push(x)}out.reverse();
    return out.map((q,i)=>cand[i][q])};
  let m=solve(null);if(M.echo)m=solve(m);
  N.forEach((k,i)=>{k.midi=m[i]});return N;
}
// How a tune scores on those habits, 0 to 100. Used by check.js and the tests, not to judge anyone.
function tuneScore(N,key,chords,bars){
  const pc=m=>((m%12)+12)%12;let s=0,w=0,leap=0,ans=0,big=0;N.forEach((k,i)=>{const c=chords[Math.min(bars-1,Math.floor(k.pos/16))],t=[c.root,c.root+(c.q==='m'?3:4),c.root+7].map(pc),a=ACC[k.pos%16]*Math.min(8,k.len);if(a>=1){w+=a;if(t.includes(pc(k.midi)))s+=a}
    const n=N[i+1],q=N[i+2];if(n){const d=n.midi-k.midi;if(Math.abs(d)>7||Math.abs(d)===6)big++;if(Math.abs(d)>=5&&q){leap++;const e=q.midi-n.midi;if(e*d<=0&&Math.abs(e)<=4)ans++}}});
  const l=pc(N[N.length-1].midi-key.root);return Math.round(45*(w?s/w:1)+20*(leap?ans/leap:1)+15*Math.max(0,1-big/N.length*5)+20*(l===0?1:l===7||l===3||l===4?.6:0));
}
