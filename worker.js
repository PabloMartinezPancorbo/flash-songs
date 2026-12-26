// worker.js: finds the melody off the main thread, so the screen stays smooth.
importScripts('swiftf0-weights.js','listen.js');
onmessage=async e=>{try{postMessage({ok:await listen(e.data.x,e.data.sr,v=>postMessage({p:v}))})}catch(x){postMessage({err:x.message})}};
