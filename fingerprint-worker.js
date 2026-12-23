importScripts('./fingerprint.js');
let cachedRefs=[],cachedIndex=new Map();
self.onmessage=e=>{
 const {id,type,samples,rate,references}=e.data||{};
 try{
  if(type==='index'){cachedRefs=Array.isArray(references)?references:[];cachedIndex=LiveFingerprint.buildIndex(cachedRefs);self.postMessage({id,ok:true});return}
  if(type==='match'){let pts=LiveFingerprint.fingerprint(samples,rate);self.postMessage({id,match:LiveFingerprint.matchWithIndex(pts,cachedIndex,cachedRefs)});return}
  self.postMessage({id,points:LiveFingerprint.fingerprint(samples,rate)});
 }catch(error){self.postMessage({id,error:error.message||'Audio analysis failed.'})}
};
