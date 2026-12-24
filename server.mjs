import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {createHmac} from 'node:crypto';
const root=path.dirname(fileURLToPath(import.meta.url));
const {ACR_HOST,ACR_ACCESS_KEY,ACR_ACCESS_SECRET,GEMINI_API_KEY,OPENROUTER_API_KEY,ALLOWED_ORIGINS}=process.env;
const acrHostValid=!ACR_HOST||/^[a-z0-9-]+\.acrcloud\.(com|cn)$/i.test(ACR_HOST);
const configured=Boolean((ACR_HOST&&acrHostValid&&ACR_ACCESS_KEY&&ACR_ACCESS_SECRET)||process.env.AUDD_API_TOKEN||GEMINI_API_KEY);
const allowedOrigins=new Set((ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json; charset=utf-8'};
const secHeaders={'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Permissions-Policy':'microphone=(self), geolocation=(), camera=()','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https://*.mzstatic.com data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'"};
const rateBuckets=new Map();
const cleanText=(v,max=150)=>String(v??'').replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,max);
const safeHttps=u=>{try{let p=new URL(String(u));return p.protocol==='https:'?p.toString():null}catch{return null}};
function rateLimited(req,bucket,limit){
 const ip=req.socket?.remoteAddress||'local',k=bucket+':'+ip,now=Date.now();
 let entry=rateBuckets.get(k);
 if(!entry||now>entry.reset){entry={count:1,reset:now+60000};rateBuckets.set(k,entry);if(rateBuckets.size>1000)rateBuckets.clear();return false}
 entry.count++;return entry.count>limit;
}
function sameOriginOk(req){
 const origin=req.headers.origin;if(!origin)return true;
 if(allowedOrigins.has(origin))return true;
 const host=req.headers.host;if(!host)return false;
 try{let o=new URL(origin);return o.host===host}catch{return false}
}
function corsHeaders(req){
 const origin=req.headers.origin;
 if(!origin||!sameOriginOk(req))return {};
 return {'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, x-audd-token, x-acr-host, x-acr-key, x-acr-secret, x-gemini-key, x-openrouter-key, x-preferred-artists','Vary':'Origin'};
}
function json(res,code,obj,req){let hdrs={'Content-Type':'application/json',...secHeaders,...(req?corsHeaders(req):{})};if(req&&req.method==='POST'&&!req.readableEnded){req.resume();hdrs.Connection='close'}res.writeHead(code,hdrs);res.end(JSON.stringify(obj))}
http.createServer(async(req,res)=>{
 let url;try{url=new URL(req.url,'http://localhost')}catch{return json(res,400,{error:'Invalid request URL'},req)}
 if(req.method==='OPTIONS'){if(!sameOriginOk(req))return json(res,403,{error:'Forbidden origin'},req);res.writeHead(204,{...secHeaders,...corsHeaders(req)});return res.end()}
 if(req.method==='POST'&&!sameOriginOk(req))return json(res,403,{error:'Forbidden origin'},req);
 if(url.pathname==='/api/artwork'&&req.method==='GET'){
  if(rateLimited(req,'art',60))return json(res,429,{error:'Too many requests'},req);
  try{
   const term=cleanText(url.searchParams.get('q'),180);
   if(!term)return json(res,400,{error:'Missing track'});
   const r=await fetch('https://itunes.apple.com/search?entity=song&limit=5&term='+encodeURIComponent(term),{signal:AbortSignal.timeout(8000)});
   const d=await r.json(),m=d.results?.[0];
   return json(res,200,{art:safeHttps(m?.artworkUrl100?.replace('100x100bb','600x600bb')),apple:safeHttps(m?.trackViewUrl)});
  }catch{return json(res,200,{art:null})}
 }
 if(url.pathname==='/api/lyrics'&&req.method==='GET'){
  if(rateLimited(req,'lyrics',60))return json(res,429,{error:'Too many requests'},req);
  try{
   const title=cleanText(url.searchParams.get('title'),150);
   const artist=cleanText(url.searchParams.get('artist'),150);
   if(!title||!artist)return json(res,400,{error:'Missing title or artist'});
   const r=await fetch('https://lrclib.net/api/get?track_name='+encodeURIComponent(title)+'&artist_name='+encodeURIComponent(artist),{signal:AbortSignal.timeout(8000)});
   if(!r.ok)return json(res,200,{synced:null,plain:null});
   const d=await r.json();
   return json(res,200,{synced:d?.syncedLyrics||null,plain:d?.plainLyrics||null});
  }catch{return json(res,200,{synced:null,plain:null})}
 }
 if(url.pathname==='/api/artists'&&req.method==='GET'){
  if(rateLimited(req,'artists',60))return json(res,429,{error:'Too many requests'},req);
  try{
   const q=cleanText(url.searchParams.get('q'),100);
   if(!q)return json(res,400,{error:'Missing query'},req);
   const r=await fetch('https://itunes.apple.com/search?entity=musicArtist&limit=8&term='+encodeURIComponent(q),{signal:AbortSignal.timeout(8000)});
   if(!r.ok)return json(res,200,{artists:[]},req);
   const d=await r.json();
   const list=(d.results||[]).map(a=>({name:cleanText(a.artistName,100),genre:cleanText(a.primaryGenreName,60)})).filter(a=>a.name);
   return json(res,200,{artists:list},req);
  }catch{return json(res,200,{artists:[]},req)}
 }
 if(url.pathname==='/api/status')return json(res,200,{recognition:configured,llm:Boolean(OPENROUTER_API_KEY||GEMINI_API_KEY),llmProvider:OPENROUTER_API_KEY?'OpenRouter':GEMINI_API_KEY?'Gemini':null},req);
 if(url.pathname==='/api/recap-summary'&&req.method==='POST'){
  if(rateLimited(req,'recap',10))return json(res,429,{error:'Too many requests'});
  const hdrOr=cleanText(req.headers['x-openrouter-key'],200),hdrGm=cleanText(req.headers['x-gemini-key'],200);
  const orKey=hdrOr||(!hdrGm?OPENROUTER_API_KEY:''),gmKey=hdrGm||(!hdrOr?GEMINI_API_KEY:'');
  if(!gmKey&&!orKey)return json(res,503,{error:'AI summaries are not connected.'},req);
  if(Number(req.headers['content-length'])>16000)return json(res,413,{error:'Recap is too large.'},req);
  let chunks=[],size=0;
  for await(const chunk of req){size+=chunk.length;if(size>16000)return json(res,413,{error:'Recap is too large.'},req);chunks.push(chunk)}
  let data;try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{return json(res,400,{error:'Invalid recap.'},req)}
  if(!data||typeof data!=='object'||!Array.isArray(data.tracks)||!data.tracks.length||data.tracks.length>100)return json(res,400,{error:'Add between 1 and 100 songs.'});
  const tracks=data.tracks.map(t=>({title:cleanText(t?.title,150),artist:cleanText(t?.artist,150)})).filter(t=>t.title&&t.artist);
  if(!tracks.length)return json(res,400,{error:'Add between 1 and 100 valid songs.'});
  const sysPrompt='Write a concise two-sentence caption describing the supplied setlist in order. Use only the song titles and artists provided. Do not claim a performance happened, describe the audience, or invent a venue, date, mood or musical details.';
  const userData=JSON.stringify(tracks);
  if(orKey){
  try{
    const response=await fetch('https://openrouter.ai/api/v1/chat/completions',{method:'POST',headers:{authorization:'Bearer '+orKey,'content-type':'application/json'},body:JSON.stringify({model:'openrouter/free',messages:[{role:'system',content:sysPrompt},{role:'user',content:userData}],max_tokens:300}),signal:AbortSignal.timeout(30000)});
    if(!response.ok)return json(res,502,{error:'OpenRouter could not generate a summary. Check free-tier limits.'});
    const result=await response.json(),summary=result.choices?.[0]?.message?.content?.trim().slice(0,1200);
    return summary?json(res,200,{summary}):json(res,502,{error:'OpenRouter returned no summary.'});
   }catch{return json(res,502,{error:'OpenRouter is unavailable right now.'})}
  }
  try{
   const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent',{
    method:'POST',headers:{'x-goog-api-key':gmKey,'content-type':'application/json'},
    body:JSON.stringify({systemInstruction:{parts:[{text:sysPrompt}]},contents:[{parts:[{text:userData}]}],generationConfig:{maxOutputTokens:512}}),
    signal:AbortSignal.timeout(30000)
   });
   if(!response.ok)return json(res,502,{error:'Gemini could not generate a summary. Check quota or try again later.'});
   const result=await response.json(),summary=result.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('').trim().slice(0,1200);
   return summary?json(res,200,{summary}):json(res,502,{error:'Gemini returned no summary.'});
  }catch{return json(res,502,{error:'Gemini is unavailable right now.'})}
 }
 if(url.pathname==='/api/predict-setlist'&&req.method==='POST'){
  if(rateLimited(req,'predict',15))return json(res,429,{error:'Too many requests'},req);
  const gmKey=cleanText(req.headers['x-gemini-key'],200)||GEMINI_API_KEY;
  if(!gmKey)return json(res,503,{error:'Gemini API key is not connected.'},req);
  let chunks=[],size=0;for await(const chunk of req){size+=chunk.length;if(size>8000)return json(res,413,{error:'Request too large'},req);chunks.push(chunk)}
  let data;try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{return json(res,400,{error:'Invalid request'},req)}
  const artist=cleanText(data?.artist,120);
  if(!artist)return json(res,400,{error:'Artist name is required.'},req);
  try{
   const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent',{
    method:'POST',headers:{'x-goog-api-key':gmKey,'content-type':'application/json'},
    body:JSON.stringify({contents:[{parts:[{text:'Return a JSON array of 10 popular live concert song titles by '+artist+'. Only output a JSON array of strings.'}]}],generationConfig:{responseMimeType:'application/json',maxOutputTokens:300}}),
    signal:AbortSignal.timeout(20000)
   });
   if(!response.ok)return json(res,502,{error:'Gemini could not predict setlist.'},req);
   const result=await response.json(),raw=result.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('').trim();
   let songs=JSON.parse(raw);
   if(!Array.isArray(songs))songs=[];
   songs=songs.map(s=>cleanText(s,150)).filter(Boolean).slice(0,15);
   return json(res,200,{songs},req);
  }catch{return json(res,502,{error:'Gemini is unavailable right now.'},req)}
 }
 if(url.pathname==='/api/recognize'&&req.method==='POST'){
  if(rateLimited(req,'recognize',20))return json(res,429,{error:'Too many requests'},req);
  const auddToken=cleanText(req.headers['x-audd-token'],200)||process.env.AUDD_API_TOKEN||'';
  const reqHost=cleanText(req.headers['x-acr-host'],120);
  if(reqHost&&!/^[a-z0-9-]+\.acrcloud\.(com|cn)$/i.test(reqHost))return json(res,400,{error:'Invalid ACRCloud host'},req);
  const acrHost=reqHost||ACR_HOST,acrKey=reqHost?cleanText(req.headers['x-acr-key'],200):(cleanText(req.headers['x-acr-key'],200)||ACR_ACCESS_KEY),acrSecret=reqHost?cleanText(req.headers['x-acr-secret'],200):(cleanText(req.headers['x-acr-secret'],200)||ACR_ACCESS_SECRET);
  const hasAcr=Boolean(acrHost&&/^[a-z0-9-]+\.acrcloud\.(com|cn)$/i.test(acrHost)&&acrKey&&acrSecret);
  const gmKey=cleanText(req.headers['x-gemini-key'],200)||GEMINI_API_KEY;
  if(!hasAcr&&!auddToken&&!gmKey)return json(res,503,{error:'Recognition is not connected yet.'},req);
  if(Number(req.headers['content-length'])>2000000)return json(res,413,{error:'Sample too large'},req);
  let chunks=[],size=0;
  for await(const chunk of req){size+=chunk.length;if(size>2000000)return json(res,413,{error:'Sample too large'},req);chunks.push(chunk)}
  const audio=Buffer.concat(chunks);
  if(audio.length<44||audio.toString('ascii',0,4)!=='RIFF'||audio.toString('ascii',8,12)!=='WAVE')return json(res,400,{error:'Invalid WAV audio sample'},req);
  if(auddToken&&!reqHost){
  try{
    const form=new FormData();
    form.append('api_token',auddToken);
    form.append('file',new Blob([audio],{type:'audio/wav'}),'sample.wav');
    const response=await fetch('https://api.audd.io/',{method:'POST',body:form,signal:AbortSignal.timeout(20000)});
    const data=await response.json();
    if(data.status!=='success')return json(res,502,{error:data.error?.error_message||'AudD recognition failed.'},req);
    const m=data.result;
    return json(res,200,{match:m?{title:m.title,artist:m.artist||'Unknown artist',album:m.album||'',score:95,position:null,external:{}}:null},req);
   }catch{return json(res,502,{error:'AudD recognition service is unavailable.'},req)}
  }
  if(!hasAcr&&!auddToken&&gmKey){
   try{
    const prefHint=cleanText(req.headers['x-preferred-artists'],300);
    const prompt='Identify the song in this short audio clip'+(prefHint?' (preferred artists: '+prefHint+')':'')+'. Return JSON {"title":string|null,"artist":string|null,"album":string|null,"confidence":number} with confidence 0-100. If unsure or silent, set title to null.';
    const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent',{
     method:'POST',headers:{'x-goog-api-key':gmKey,'content-type':'application/json'},
     body:JSON.stringify({contents:[{parts:[{text:prompt},{inlineData:{mimeType:'audio/wav',data:audio.toString('base64')}}]}],generationConfig:{responseMimeType:'application/json',maxOutputTokens:200}}),
     signal:AbortSignal.timeout(20000)
    });
    if(!response.ok)return json(res,502,{error:'Gemini audio recognition failed.'},req);
    const result=await response.json(),raw=result.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('').trim();
    const m=JSON.parse(raw);
    return json(res,200,{match:m?.title?{title:cleanText(m.title,150),artist:cleanText(m.artist||'Unknown artist',150),album:cleanText(m.album||'',150),score:Number.isFinite(Number(m.confidence))?Number(m.confidence):85,position:null,external:{}}:null},req);
   }catch{return json(res,502,{error:'Gemini recognition is unavailable.'},req)}
  }
  try{
   const timestamp=Math.floor(Date.now()/1000).toString();
   const sign=createHmac('sha1',acrSecret).update(['POST','/v1/identify',acrKey,'audio','1',timestamp].join('\n')).digest('base64');
   const form=new FormData();
   for(const [k,v] of Object.entries({access_key:acrKey,data_type:'audio',signature_version:'1',signature:sign,timestamp,sample_bytes:String(size)}))form.append(k,v);
   form.append('sample',new Blob([audio],{type:'audio/wav'}),'sample.wav');
   const response=await fetch('https://'+acrHost+'/v1/identify',{method:'POST',body:form,signal:AbortSignal.timeout(20000)});
   const data=await response.json();
   if(data.status?.code!==0&&data.status?.code!==1001)return json(res,502,{error:'Recognition service could not complete the request.'},req);
   const pref=cleanText(req.headers['x-preferred-artists'],400).toLowerCase().split(',').map(s=>s.trim()).filter(Boolean);
   const candidates=data.metadata?.music||[];
   const entry=(pref.length&&candidates.find(c=>{const r=c?.result||c;const names=(r.artists||[]).map(a=>String(a.name||'').toLowerCase()).join(', ');return pref.some(p=>names.includes(p))}))||candidates[0];
   const m=entry?.result||entry;
   return json(res,200,{match:m?{title:m.title,artist:m.artists?.map(a=>a.name).join(', ')||'Unknown artist',album:m.album?.name||'',score:m.score,position:Number.isFinite(m.play_offset_ms)?m.play_offset_ms/1000:null,external:m.external_metadata||{}}:null},req);
  }catch{return json(res,502,{error:'Recognition service is unavailable.'},req)}
 }
 if(req.method!=='GET')return json(res,405,{error:'Method not allowed'},req);
 const files={'/':'index.html','/index.html':'index.html','/app.js':'app.js','/fingerprint.js':'fingerprint.js','/fingerprint-worker.js':'fingerprint-worker.js','/local-catalog.js':'local-catalog.js','/style.css':'style.css','/cover.svg':'cover.svg','/icon.svg':'icon.svg','/logo.png':'logo.png','/logo-512.png':'logo-512.png','/favicon.ico':'icon.svg','/manifest.webmanifest':'manifest.webmanifest','/sw.js':'sw.js'};
 const file=files[url.pathname];if(!file)return json(res,404,{error:'Not found'},req);
 try{const extra=file==='sw.js'?{'Cache-Control':'no-cache'}:{};res.writeHead(200,{'Content-Type':types[path.extname(file)]||'text/plain',...secHeaders,...extra});res.end(await readFile(path.join(root,file)))}catch{json(res,404,{error:'Not found'},req)}
}).listen(Number(process.env.PORT||8765),process.env.HOST||'127.0.0.1',()=>console.log('LiveLines running at http://localhost:'+(process.env.PORT||8765)));
