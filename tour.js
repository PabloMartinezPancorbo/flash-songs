// tour.js: a guided tour on the person's own first song. Each step lights up a real control, which works while it is lit.
'use strict';
const Tour=(()=>{
  const $=i=>document.getElementById(i);
  // at: what to light up. in: the panel it lives in. t, d: what to say.
  const STEPS=[
    {at:'#art',t:'This is your song',d:'The ribbon is the tune you hummed, and the white dot follows it as it plays.'},
    {at:'#scrub',to:'#trans',t:'Play, pause and jump',d:'Drag along the wave to move to any part. The arrows skip 10 seconds.'},
    {at:'.seg',t:'Hear what changed',d:'Tap Memo to hear your recording. Tap Song to come back.'},
    {at:'#styles',t:'Try another genre',d:'Tap one now. Your song is rebuilt in a few seconds. Swipe for more, or tap All to see every genre.'},
    {at:'#vpre',in:'dVoice',tool:'Voice',t:'Choose how you sound',d:'You start with Pro singer. Ballad adds vibrato, Hard tune sounds robotic, and Natural keeps more of you.'},
    {at:'label:has(#v-tune)',to:'label:has(#v-steady)',in:'dVoice',tool:'Voice',t:'Fine-tune your voice',d:'Auto-Tune sets how tightly you’re pulled to the notes. Scroll down later for harmonies, reverb and echo.'},
    {at:'#band .ly',in:'dMix',tool:'Band',t:'Run the band',d:'Use the switch to mute an instrument and the slider for its volume. Tap its name to swap it, change its rhythm or remove it.'},
    {at:'#add',in:'dMix',tool:'Band',t:'Add an instrument',d:'Pick from 83, such as koto, sax or congas. You hear most of them when you tap.'},
    {at:'#dSong .sheet',in:'dSong',tool:'Song',t:'Speed, key and chords',d:'Make it faster or slower, or higher or lower. Different chords change the mood under the same tune.'},
    {at:'#shapes',in:'dNotes',tool:'Melody',t:'Make your tune catchier',d:'Polished fixes clashing notes. Catchy repeats your best idea. As I sang it leaves your notes alone.'},
    {at:'#roll',in:'dNotes',tool:'Melody',t:'Fix a single note',d:'Tap a block to pick it. After the tour, the buttons underneath move or delete it. The white line is what you sang.'},
    {at:'.save',in:'dSave',tool:'Save',t:'Take it with you',d:'Save an MP3 to send to friends, or the studio files to keep working on it.'},
    {at:'#title',t:'Give it a name',d:'Tap to rename it. Your songs are kept on this device, on the home screen. To make another, tap New song.'}
  ];
  const el=document.createElement('div');el.id='tour';el.hidden=true;el.setAttribute('popover','manual');
  el.innerHTML='<b class="tb"></b><b class="tb"></b><b class="tb"></b><b class="tb"></b><div id="tHole"></div><div id="tCard" role="dialog" aria-labelledby="tT" aria-describedby="tD"><div id="tBar"><i></i></div><p id="tN"></p><h2 id="tT"></h2><p id="tD"></p><div class="tr"><button type="button" id="tSkip">Skip tour</button><span></span><button type="button" id="tBack" class="btn">Back</button><button type="button" id="tNext" class="btn main">Next</button></div></div>';
  document.body.append(el);
  let n=-1,own=false,raf=0,away=false,after=null;const card=$('tCard'),hole=$('tHole'),bl=[...el.querySelectorAll('.tb')];
  const openD=()=>[...document.querySelectorAll('dialog[open]')].pop()||null;
  // A panel sits above the whole page, so the tour moves inside whichever panel is open.
  function mount(){const h=openD()||document.body;try{if(el.matches(':popover-open'))el.hidePopover()}catch{}if(el.parentNode!==h)h.append(el);el.hidden=false;try{el.showPopover()}catch{}}
  function unmount(){try{el.hidePopover()}catch{}el.hidden=true}
  const box=s=>{const a=document.querySelector(s.at);if(!a)return null;const r=a.getBoundingClientRect();let[x,y,X,Y]=[r.left,r.top,r.right,r.bottom];if(s.to){const q=document.querySelector(s.to).getBoundingClientRect();x=Math.min(x,q.left);y=Math.min(y,q.top);X=Math.max(X,q.right);Y=Math.max(Y,q.bottom)}return[x,y,X,Y]};
  function place(){
    raf=0;if(n<0)return;const s=STEPS[n];
    if(!away){const b=box(s);if(b){const W=innerWidth,H=innerHeight,ch=card.offsetHeight,cw=card.offsetWidth,g=14;let x=Math.max(6,b[0]-8),X=Math.min(W-6,b[2]+8),y=Math.max(6,b[1]-8),Y=Math.min(H-6,b[3]+8);
      const below=H-Y,above=y,wide=W>=900;let cx=Math.max(12,Math.min(W-cw-12,(x+X-cw)/2)),cy;
      if(below>=ch+g*2)cy=Y+g;else if(above>=ch+g*2)cy=y-ch-g;else if(wide&&(W-X>cw+g*2||x>cw+g*2)){cx=W-X>cw+g*2?X+g:x-cw-g;cy=Math.max(12,Math.min(H-ch-12,y))}
      else if(below>=above){cy=H-ch-12;Y=Math.max(y+48,Math.min(Y,cy-g))}else{cy=12;y=Math.min(Y-48,Math.max(y,cy+ch+g))}
      hole.style.cssText=`left:${x}px;top:${y}px;width:${X-x}px;height:${Y-y}px`;card.style.left=cx+'px';card.style.top=cy+'px';
      [[0,0,W,y],[0,Y,W,H-Y],[0,y,x,Y-y],[X,y,W-X,Y-y]].forEach((q,i)=>{bl[i].style.cssText=`left:${q[0]}px;top:${q[1]}px;width:${Math.max(0,q[2])}px;height:${Math.max(0,q[3])}px`})}}
    raf=requestAnimationFrame(place);
  }
  function show(i){
    if(i<0)return;if(i>=STEPS.length)return end(true);n=i;const s=STEPS[i],d=s.in&&$(s.in),o=openD();
    own=true;if(o&&o!==d){unmount();while(openD())openD().close()}if(d&&!d.open){unmount();document.querySelector(`[data-open=${s.in}]`).click()}own=false;away=false;
    $('tN').textContent=(s.tool?s.tool+', ':'')+(i+1)+' of '+STEPS.length;$('tT').textContent=s.t;$('tD').textContent=s.d;$('tBar').firstElementChild.style.width=(i+1)/STEPS.length*100+'%';$('tBack').hidden=!i;$('tNext').textContent=i===STEPS.length-1?'Finish':'Next';$('tSkip').hidden=i===STEPS.length-1;
    const a=document.querySelector(s.at);if(a)a.scrollIntoView({block:s.in?'center':'nearest'});
    mount();card.style.animation='none';void card.offsetWidth;card.style.animation='';if(!raf)place();$('tNext').focus({preventScroll:true});
  }
  function end(done){if(n<0)return;n=-1;cancelAnimationFrame(raf);raf=0;own=true;unmount();document.body.append(el);while(openD())openD().close();own=false;try{localStorage.setItem('flash-tour','1')}catch{}after?.(done)}
  $('tNext').onclick=()=>show(n+1);$('tBack').onclick=()=>show(n-1);$('tSkip').onclick=()=>end(false);
  // Clicks on the card must not reach the panel behind it, which closes itself when its edge is tapped.
  el.addEventListener('click',e=>e.stopPropagation());
  addEventListener('keydown',e=>{if(n>=0&&e.key==='Escape'){e.preventDefault();end(false)}},true);
  for(const d of document.querySelectorAll('dialog')){
    // Someone opened a panel themselves (such as All genres): step aside until they close it.
    new MutationObserver(()=>{if(n<0||own)return;const s=STEPS[n],o=openD();if(o&&o.id!==s.in){away=true;unmount();document.body.append(el)}else if(!o&&s.in){let i=n;while(i<STEPS.length&&STEPS[i].in===s.in)i++;show(i)}else if(away){away=false;mount()}}).observe(d,{attributes:true,attributeFilter:['open']});
  }
  return{start(cb){after=cb;show(0)},end,get on(){return n>=0},get step(){return n},get seen(){try{return!!localStorage.getItem('flash-tour')}catch{return false}},count:STEPS.length};
})();
