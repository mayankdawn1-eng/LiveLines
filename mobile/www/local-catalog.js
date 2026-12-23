const LocalCatalog=(()=>{
 function open(){return new Promise((resolve,reject)=>{
  let r=indexedDB.open('livelines-audio',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('references',{keyPath:'id'});
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
 })}
 async function operation(mode,fn){
  let db=await open();return new Promise((resolve,reject)=>{
   let tx=db.transaction('references',mode),request=fn(tx.objectStore('references')),result;
   request.onsuccess=()=>{result=request.result};
   tx.oncomplete=()=>{db.close();resolve(result)};
   tx.onerror=tx.onabort=()=>{db.close();reject(tx.error||request.error||Error('Local storage failed.'))};
  });
 }
 const pending=new Map();let worker=null,nextId=1;
 function getWorker(){
  if(!worker){
   worker=new Worker('./fingerprint-worker.js');
   worker.onmessage=e=>{let p=pending.get(e.data?.id);if(!p)return;pending.delete(e.data.id);e.data.error?p.reject(Error(e.data.error)):p.resolve(e.data)};
   worker.onerror=()=>{for(let p of pending.values())p.reject(Error('Audio analysis could not start.'));pending.clear();worker.terminate();worker=null};
  }
  return worker;
 }
 function callWorker(msg,transfer=[]){
  return new Promise((resolve,reject)=>{let id=nextId++;pending.set(id,{resolve,reject});try{getWorker().postMessage({...msg,id},transfer)}catch(e){pending.delete(id);reject(e)}});
 }
 async function syncIndex(refs){try{await callWorker({type:'index',references:refs.map(r=>({id:r.id,points:r.points}))})}catch{}}
 async function analyze(samples,rate){let res=await callWorker({type:'analyze',samples,rate},[samples.buffer]);return res.points}
 async function matchSample(samples,rate){let res=await callWorker({type:'match',samples,rate},[samples.buffer]);return res.match}
 async function importFile(file,metadata){
  let Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error('Audio decoding is unavailable on this device.');
  let ctx=new Audio(),buffer;
  try{buffer=await ctx.decodeAudioData(await file.arrayBuffer())}finally{await ctx.close().catch(()=>{})}
  if(buffer.duration<5)throw Error('Choose an audio file at least 5 seconds long.');
  if(buffer.duration>1200)throw Error('Choose an audio file under 20 minutes.');
  let mono=new Float32Array(buffer.length);
  for(let c=0;c<buffer.numberOfChannels;c++){let channel=buffer.getChannelData(c);for(let i=0;i<mono.length;i++)mono[i]+=channel[i]/buffer.numberOfChannels}
  let points=await analyze(mono,buffer.sampleRate);if(points.length<18)throw Error('This file has too little audible information to match.');
  let ref={...metadata,points,duration:buffer.duration};
  await operation('readwrite',s=>s.put(ref));return ref;
 }
 return {analyze,matchSample,syncIndex,importFile,list:()=>operation('readonly',s=>s.getAll()),remove:id=>operation('readwrite',s=>s.delete(id)),clear:()=>operation('readwrite',s=>s.clear())};
})();
