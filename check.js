// node check.js: makes sure every genre only uses instruments, patterns and strokes that exist.
const fs=require('fs'),vm=require('vm');vm.runInThisContext(fs.readFileSync('kit.js','utf8')+fs.readFileSync('styles.js','utf8')+';globalThis.X={KIT,I,STYLES,BEATS,PAT,HITS,PERC}');
const X=globalThis.X;let e=0;const bad=m=>{e++;console.log('Problem:',m)};
for(const k in X.I)if(X.I[k].k!=='synth'&&!X.KIT[X.I[k].k])bad('no recording for '+k);
for(const k in X.STYLES){const s=X.STYLES[k];if(s.beat&&!X.BEATS[s.beat])bad('beat in '+k);if(!X.I[s.lead])bad('lead in '+k);for(const[i,r,l,o]of s.L){if(!X.I[i])bad(k+' uses '+i);if(o&&o.p&&!X.PAT[o.p])bad(k+' pattern '+o.p);if(r==='perc'&&!X.PERC[i])bad(k+' percussion '+i)}}
for(const k in X.BEATS)X.BEATS[k].forEach(b=>{for(const h in b)if(b[h].length!==16)bad('length of '+k+' '+h)});
for(const k in X.PERC){if(X.PERC[k][1].length!==16)bad('length of '+k);for(const h in X.PERC[k][0])if(!X.KIT.world.notes.includes(X.PERC[k][0][h]))bad('stroke in '+k)}
for(const k in X.HITS)for(const h in X.HITS[k])if(!X.KIT[X.I[k].k].notes.includes(X.HITS[k][h]))bad('stroke '+h+' in '+k);
console.log(Object.keys(X.STYLES).length+' genres, '+Object.keys(X.I).length+' instruments, '+e+' problems');process.exit(e?1:0);
