const test=require('node:test'),assert=require('node:assert/strict');
const net=require('node:net'),{spawn}=require('node:child_process'),path=require('node:path');
async function freePort(){let s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));let p=s.address().port;await new Promise(r=>s.close(r));return p}
test('local server serves the app and handles unavailable recognition',async()=>{
 let port=await freePort(),env={...process.env,PORT:String(port),HOST:'127.0.0.1'};delete env.ACR_HOST;delete env.ACR_ACCESS_KEY;delete env.ACR_ACCESS_SECRET;delete env.AUDD_API_TOKEN;delete env.OPENROUTER_API_KEY;delete env.GEMINI_API_KEY;
 let child=spawn(process.execPath,[path.join(__dirname,'../server.mjs')],{env,stdio:['ignore','pipe','pipe']});
 try{
  await new Promise((resolve,reject)=>{let timer=setTimeout(()=>reject(Error('Server did not start')),5000);child.stdout.once('data',()=>{clearTimeout(timer);resolve()});child.once('error',reject);child.once('exit',c=>{clearTimeout(timer);reject(Error('Server exited '+c))})});
  let base='http://127.0.0.1:'+port;
  for(let file of ['/','/app.js','/style.css','/cover.svg','/sw.js','/manifest.webmanifest']){
   let r=await fetch(base+file);assert.equal(r.status,200,file);
   if(file==='/')assert.equal(r.headers.get('x-content-type-options'),'nosniff');
  }
  assert.deepEqual(await (await fetch(base+'/api/status')).json(),{recognition:false,llm:false,llmProvider:null});
  assert.equal((await fetch(base+'/api/recap-summary',{method:'POST',headers:{origin:'https://evil.example'},body:'{}'})).status,403);
  assert.equal((await fetch(base+'/api/recognize',{method:'POST',headers:{'x-acr-host':'bad/host'},body:'not-wav'})).status,400);
  assert.equal((await fetch(base+'/api/recognize',{method:'POST',headers:{'x-audd-token':'test-token'},body:'not-wav'})).status,400);
  assert.equal((await fetch(base+'/api/recap-summary',{method:'POST',body:'{}'})).status,503);
  assert.equal((await fetch(base+'/api/recognize',{method:'POST',body:'sample'})).status,503);
  assert.equal((await fetch(base+'/api/artwork')).status,400);
  assert.equal((await fetch(base+'/api/lyrics')).status,400);
  assert.equal((await fetch(base+'/api/artists')).status,400);
  assert.equal((await fetch(base+'/missing')).status,404);
 }finally{child.kill()}
});
test('server handles CORS preflight and honors BYOK x-gemini-key over server OpenRouter',async()=>{
 let port=await freePort(),env={...process.env,PORT:String(port),HOST:'127.0.0.1',ALLOWED_ORIGINS:'https://app.example',OPENROUTER_API_KEY:'or-server'};delete env.GEMINI_API_KEY;
 let child=spawn(process.execPath,[path.join(__dirname,'../server.mjs')],{env,stdio:['ignore','pipe','pipe']});
 try{
  await new Promise((resolve,reject)=>{let timer=setTimeout(()=>reject(Error('Server did not start')),5000);child.stdout.once('data',()=>{clearTimeout(timer);resolve()});child.once('error',reject);child.once('exit',c=>{clearTimeout(timer);reject(Error('Server exited '+c))})});
  let base='http://127.0.0.1:'+port;
  let pre=await fetch(base+'/api/recognize',{method:'OPTIONS',headers:{origin:'https://app.example'}});
  assert.equal(pre.status,204);
  assert.equal(pre.headers.get('access-control-allow-origin'),'https://app.example');
  assert.match(pre.headers.get('access-control-allow-headers')||'',/x-audd-token/i);
  assert.equal((await fetch(base+'/api/recognize',{method:'OPTIONS',headers:{origin:'https://evil.example'}})).status,403);
  let r=await fetch(base+'/api/recap-summary',{method:'POST',headers:{'content-type':'application/json','x-gemini-key':'bad-key'},body:JSON.stringify({tracks:[{title:'Song',artist:'Artist'}]})});
  let d=await r.json();
  assert.match(d.error||'',/Gemini/);
 }finally{child.kill()}
});
test('server serves icon.svg and exposes Gemini recognition fallback & predict-setlist',async()=>{
 let port=await freePort(),env={...process.env,PORT:String(port),HOST:'127.0.0.1',GEMINI_API_KEY:'gm-test'};delete env.ACR_HOST;delete env.ACR_ACCESS_KEY;delete env.ACR_ACCESS_SECRET;delete env.AUDD_API_TOKEN;delete env.OPENROUTER_API_KEY;
 let child=spawn(process.execPath,[path.join(__dirname,'../server.mjs')],{env,stdio:['ignore','pipe','pipe']});
 try{
  await new Promise((resolve,reject)=>{let timer=setTimeout(()=>reject(Error('Server did not start')),5000);child.stdout.once('data',()=>{clearTimeout(timer);resolve()});child.once('error',reject);child.once('exit',c=>{clearTimeout(timer);reject(Error('Server exited '+c))})});
  let base='http://127.0.0.1:'+port;
  assert.equal((await fetch(base+'/icon.svg')).status,200);
  assert.deepEqual(await (await fetch(base+'/api/status')).json(),{recognition:true,llm:true,llmProvider:'Gemini'});
  let wavHdr=Buffer.alloc(48);wavHdr.write('RIFF',0);wavHdr.write('WAVE',8);
  let rec=await fetch(base+'/api/recognize',{method:'POST',body:wavHdr});
  assert.equal(rec.status,502);
  let predBad=await fetch(base+'/api/predict-setlist',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  assert.equal(predBad.status,400);
 }finally{child.kill()}
});
