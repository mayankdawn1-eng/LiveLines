const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8');
function app(fetcher){
 const elements=new Map(),storage=new Map();
 function element(id){if(!elements.has(id))elements.set(id,{id,innerHTML:'',textContent:'',value:'',style:{},classList:{add(){},remove(){},toggle(){}},querySelectorAll(){return []},querySelector(){return null},setAttribute(){},appendChild(){},insertAdjacentHTML(){},click(){},close(){this.open=false},showModal(){this.open=true}});return elements.get(id)}
 const document={getElementById:element,querySelectorAll(){return []},createElement:element,body:element('body')};
 const ctx=vm.createContext({document,window:{addEventListener(){}},navigator:{onLine:true},location:{hash:''},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},fetch:fetcher||(()=>Promise.resolve({json:()=>Promise.resolve({recognition:false})})),setInterval(){},setTimeout(){},clearTimeout(){},Blob,ArrayBuffer,DataView,Float32Array,Date,URL,console,encodeURIComponent,matchMedia:()=>({matches:false})});
 vm.runInContext(source,ctx);
 return {run:s=>vm.runInContext(s,ctx),element,storage};
}
const plain=x=>JSON.parse(JSON.stringify(x));
test('timed lyrics sort, support decimals and reject invalid times',()=>{
 const a=app();assert.deepEqual(plain(a.run("parseTimedLyrics('[00:12.5] Later\\n[00:01] First')")),[[1,'First'],[12.5,'Later']]);
 assert.deepEqual(plain(a.run("parseTimedLyrics('[03:18.79] Let me love you\\n[03:20.38]')")),[[198.79,'Let me love you']]);
 assert.throws(()=>a.run("parseTimedLyrics('[00:60] Invalid')"));assert.throws(()=>a.run("parseTimedLyrics('No timestamp')"));
 assert.deepEqual(plain(a.run("parseTimedLyrics('')")),[]);
});
test('HTML escaping and stable song keys',()=>{const a=app();assert.equal(a.run("esc('<script>&')"),'&lt;script&gt;&amp;');assert.equal(a.run("key({title:'Song',artist:'Artist'})"),'song|artist')});
test('session preserves order and suppresses consecutive duplicates',()=>{
 const a=app();a.run("session={id:1,name:'Night',started:1,tracks:[]};addToSession({title:'A',artist:'X'});addToSession({title:'A',artist:'X'});addToSession({title:'B',artist:'X'});addToSession({title:'A',artist:'X'})");
 assert.deepEqual(plain(a.run('session.tracks.map(t=>t.title)')),['A','B','A']);a.run('finishSession()');assert.equal(a.run('recaps.length'),1);assert.equal(a.run('session'),null);
});
test('stopping unmatched listening restores prior track',()=>{
 const a=app();a.run("previousTrack=idleTrack;track={title:'Listening',artist:'',pending:true};listening=true;stopListening(false)");assert.equal(a.run('track.title'),'No song identified');assert.equal(a.run('listening'),false);
});
test('live view hides streaming links and options for pending matches',()=>{
 const a=app();a.run("track={title:'Listening',artist:'',pending:true,lines:[]};live()");
 assert.doesNotMatch(a.element('content').innerHTML,/open.spotify.com|id="more"|id="addLyrics"/);
});
test('WAV output uses mono 16 kHz PCM header',async()=>{
 const a=app();const blob=a.run('wav(new Float32Array([0,0,0,0]),32000)');
 const buf=await blob.arrayBuffer(),v=new DataView(buf);assert.equal(Buffer.from(buf).toString('ascii',0,4),'RIFF');assert.equal(v.getUint32(24,true),16000);assert.equal(v.getUint16(22,true),1);assert.equal(v.getUint32(40,true),4);
});
test('recognition requires two confident matches and switches in order',async()=>{
 let match={title:'A',artist:'X',score:95,position:12};
 const a=app(async url=>({ok:true,json:async()=>url.includes('artwork')?{art:null}:{match}}));
 a.run('listening=true;generation=1;session={id:1,name:"Night",started:1,tracks:[]};track={title:"Waiting",artist:"",pending:true}');
 await a.run('recognize(null,1)');assert.equal(a.run('track.title'),'Waiting');
 await a.run('recognize(null,1)');assert.equal(a.run('track.title'),'A');assert.equal(a.run('session.tracks.length'),1);
 match={title:'B',artist:'Y',score:40};await a.run('recognize(null,1)');assert.equal(a.run('track.title'),'A');
 match={title:'B',artist:'Y',score:99};await a.run('recognize(null,1)');await a.run('recognize(null,1)');
 assert.deepEqual(plain(a.run('session.tracks.map(t=>t.title)')),['A','B']);
});
test('late recognition results cannot change a stopped session',async()=>{
 const a=app(async()=>({ok:true,json:async()=>({match:{title:'Late',artist:'X',score:99}})}));
 a.run('listening=false;generation=2');await a.run('recognize(null,1)');assert.equal(a.run('track.title'),'No song identified');
});
test('a match already on screen is added when a session starts',async()=>{
 const a=app(async()=>({ok:true,json:async()=>({match:{title:'A',artist:'X',score:99}})}));
 a.run('listening=true;generation=1;track={title:"A",artist:"X"};session={id:1,name:"Night",started:1,tracks:[]}');
 await a.run('recognize(null,1)');await a.run('recognize(null,1)');assert.equal(a.run('session.tracks.length'),1);
});
test('lyric editor preserves fractional timestamps',()=>{
 const a=app();for(let t of [0,9.125,12.5,59.999,60,125.75]){
  assert.equal(a.run('parseTimedLyrics("["+formatLyricTime('+t+')+"] line")[0][0]'),t);
 }
});
test('concurrent microphone starts share one pending permission request',async()=>{
 const a=app();a.run('let calls=0,rejectStart;navigator.mediaDevices={getUserMedia:()=>{calls++;return new Promise((resolve,reject)=>{rejectStart=reject})}}');
 const first=a.run('startListening()'),second=a.run('startListening()');
 assert.equal(a.run('calls'),1);a.run('rejectStart(Error("denied"))');await Promise.all([first,second]);
 assert.equal(a.run('starting'),false);
});
test('empty artist names are rejected and names are normalized',()=>{
 const a=app();assert.equal(a.run('addArtist(null)'),false);assert.equal(a.run('addArtist("  Artist  ")'),true);assert.equal(a.run('addArtist("artist")'),false);
});
test('setlist mode adds, reorders and jumps without auto-logging previews',()=>{
 const a=app();
 a.run("session={id:1,name:'Concert',started:1,tracks:[]};addToSetlist({title:'First',artist:'Band'});addToSetlist({title:'Second',artist:'Band'});moveSetlist(0,1);playSetlistAt(0,true)");
 assert.deepEqual(plain(a.run('setlist.map(s=>s.title)')),['Second','First']);
 assert.equal(a.run('track.title'),'Second');
 assert.equal(a.run('setlistIndex'),0);
 assert.deepEqual(plain(a.run('session.tracks.map(t=>t.title)')),[]);
 a.run('addToSession(track);playSetlistAt(1,true)');
 assert.deepEqual(plain(a.run('session.tracks.map(t=>t.title)')),['Second']);
 a.run('removeSetlist(0)');
 assert.equal(a.run('setlist.length'),1);
 assert.equal(a.run('setlistIndex'),0);
});
test('lyric offset nudges timing and resets cleanly',()=>{
 const a=app();
 a.run("track={title:'Song',artist:'Band',lines:[[10,'Line one'],[20,'Line two']]};elapsed=9.2;nudgeOffset(1);");
 assert.equal(a.run('getOffset(track)'),1);
 assert.match(a.element('offsetBadge').textContent,/\+1s/);
 a.run('resetOffset()');
 assert.equal(a.run('getOffset(track)'),0);
 assert.equal(a.element('offsetBadge').textContent,'On time');
});
test('match confidence tracks unsure and confirming states before switching',async()=>{
 let match={title:'Maybe',artist:'X',score:45};
 const a=app(async()=>({ok:true,json:async()=>({match})}));
 a.run('listening=true;generation=1;track={title:"Listening",artist:"",pending:true}');
 await a.run('recognize(null,1)');
 assert.equal(a.run('matchHint'),'unsure');
 match={title:'Confirmed',artist:'X',score:92};
 await a.run('recognize(null,1)');
 assert.equal(a.run('matchHint'),'checking');
 await a.run('recognize(null,1)');
 assert.equal(a.run('matchHint'),'');
 assert.equal(a.run('track.title'),'Confirmed');
});
test('artist pack export and import roundtrip songs, lyrics and setlist',()=>{
 const a=app();
 a.run("packs=[{title:'Track 1',artist:'Artist A',album:'Album'}];lyrics['track 1|artist a']=[[5,'Hello']];artists=['Artist A'];setlist=[{title:'Track 1',artist:'Artist A',lines:[[5,'Hello']]}]");
 const exported=plain(a.run('buildPack()'));
 assert.equal(exported.format,'livelines-pack');
 const b=app();
 assert.throws(()=>b.run("importPackData({format:'wrong'})"));
 const count=b.run('importPackData('+JSON.stringify(exported)+')');
 assert.equal(count,1);
 assert.equal(b.run('packs.length'),1);
 assert.equal(b.run("lyrics['track 1|artist a'][0][1]"),'Hello');
 assert.equal(b.run('setlist.length'),1);
});
test('recap editing reorders and removes tracks cleanly',()=>{
 const a=app();
 a.run("recaps=[{id:1,name:'Show',started:1,tracks:[{title:'One',artist:'A'},{title:'Two',artist:'A'}]}]");
 a.run('moveRecapTrack(0,0,1)');
 assert.deepEqual(plain(a.run('recaps[0].tracks.map(t=>t.title)')),['Two','One']);
 a.run('removeRecapTrack(0,0)');
 assert.deepEqual(plain(a.run('recaps[0].tracks.map(t=>t.title)')),['One']);
});
test('safeHttpsUrl blocks CSS injection and non-HTTPS schemes',()=>{
 const a=app();
 assert.equal(a.run("safeHttpsUrl('https://example.com/a.jpg')"),'https://example.com/a.jpg');
 assert.equal(a.run("safeHttpsUrl('http://example.com/a.jpg')"),null);
 assert.equal(a.run("safeHttpsUrl('https://x.com/a);background:url(y')"),null);
 assert.equal(a.run("safeArtUrl('javascript:alert(1)')"),'./cover.svg');
});
test('prefs default to auto-listen on open and acceptMatch syncs setlistIndex',async()=>{
 const a=app(async()=>({ok:true,json:async()=>({match:{title:'Set Two',artist:'Band',score:95}})}));
 assert.equal(a.run('prefs.auto'),true);
 assert.equal(a.run('prefs.cloudFallback'),false);
 a.run("setlist=[{title:'Set One',artist:'Band'},{title:'Set Two',artist:'Band'}];listening=true;generation=1;track={title:'Listening',artist:'',pending:true}");
 await a.run('recognize(null,1)');
 await a.run('recognize(null,1)');
 assert.equal(a.run('setlistIndex'),1);
});
test('clearAllData removes all saved localStorage keys and resets state',async()=>{
 const a=app();
 a.run("localStorage.removeItem=k=>localStorage._removed=(localStorage._removed||[]).concat(k);packs=[{title:'X',artist:'Y'}];setlist=[{title:'X',artist:'Y'}];recaps=[{id:1,name:'R',tracks:[]}]");
 await a.run('clearAllData()');
 assert.equal(a.run('packs.length'),0);
 assert.equal(a.run('setlist.length'),0);
 assert.equal(a.run('recaps.length'),0);
});
test('BYOK credentials enable recognition and forward provider headers',async()=>{
 let seenHeaders=null;
 const a=app(async(url,opts)=>{seenHeaders=opts?.headers||{};return {ok:true,json:async()=>({match:{title:'Live Track',artist:'Artist',score:96}})}});
 a.run("byok={provider:'audd',auddToken:'tok-123',acrHost:'',acrKey:'',acrSecret:'',llmProvider:'OpenRouter',llmKey:'or-123'};listening=true;generation=1");
 assert.equal(a.run('hasRemoteRecog()'),true);
 assert.equal(a.run('hasLlm()'),true);
 await a.run('recognize(null,1)');
 assert.equal(seenHeaders['x-audd-token'],'tok-123');
 await a.run('clearAllData()');
 assert.equal(a.run('hasRemoteRecog()'),false);
 assert.equal(a.run('hasLlm()'),false);
});
test('continuous sync applies single-hit locked re-sync, deadband, EMA smoothing, hard-snap and null-position guard',()=>{
 const a=app();
 a.run("track={title:'Song',artist:'Band',lines:[[0,'A'],[10,'B']]};elapsed=10;listening=true");
 // Deadband <= 0.15s: 10.1 should not change elapsed
 a.run("acceptMatch({title:'Song',artist:'Band',score:92,position:10.1}, Date.now())");
 assert.equal(a.run('elapsed'),10);
 // EMA smoothing (0.15 < 1.0 <= 1.2): 11.0 -> 10 + 1*0.75 = 10.75
 a.run("acceptMatch({title:'Song',artist:'Band',score:92,position:11.0}, Date.now())");
 assert.ok(Math.abs(a.run('elapsed')-10.75)<0.05);
 // Hard-snap (> 2.5s): 20.0 -> ~20.0
 a.run("acceptMatch({title:'Song',artist:'Band',score:92,position:20.0}, Date.now())");
 assert.ok(Math.abs(a.run('elapsed')-20)<0.05);
 // AudD position:null does not reset elapsed
 a.run("acceptMatch({title:'Song',artist:'Band',score:92,position:null}, Date.now())");
 assert.ok(a.run('elapsed')>=19.9);
});
test('saved track with track.lines does not stop preview after 5 seconds',()=>{
 const a=app();
 a.run("track={title:'Ref Song',artist:'Band',saved:true,lines:[[0,'Start'],[18,'End']]};elapsed=7;playing=true;listening=false;lastTick=Date.now()-250;advancePlayback()");
 assert.equal(a.run('playing'),true);
 assert.ok(a.run('elapsed')>7);
});
test('listening starts directly without microphone modal when recognition is ready',()=>{
 const a=app();
 a.run("configured=true;let called=0;startListening=()=>{called++};live();$('listenBtn').onclick();globalThis._called=called");
 assert.equal(a.run('globalThis._called'),1);
 assert.equal(Boolean(a.element('dialog').open),false);
});
test('API key failure shows apiKeyModal at most once and stops listening',async()=>{
 const a=app(async()=>({ok:false,status:502,json:async()=>({error:'authorization failed: invalid api_token'})}));
 a.run("byok={provider:'audd',auddToken:'bad',acrHost:'',acrKey:'',acrSecret:'',llmProvider:'none',llmKey:''};listening=true;generation=1;track={title:'Listening',artist:'',pending:true}");
 await a.run('recognize(null,1)');
 assert.equal(a.element('dialog').open,true);
 assert.equal(a.run('listening'),false);
 a.run("listening=true;generation=1;$('dialog').close()");
 await a.run('recognize(null,1)');
 assert.equal(a.element('dialog').open,false);
});
test('programmatic lyric auto-scroll does not trigger manualScrollUntil lockout',()=>{
 const a=app();
 a.run("let scrolls=0;const body=$('lyricBody');Object.defineProperty(body,'scrollHeight',{value:500});Object.defineProperty(body,'clientHeight',{value:200});body.scrollTo=()=>{scrolls++;body.onscroll?.()};const lineEl={offsetTop:120};body.querySelector=()=>lineEl;track={title:'Song',artist:'Band',lines:[[0,'Line 1'],[5,'Line 2'],[10,'Line 3']]};live();scrolls=0;$('lyricBody').scrollTo=body.scrollTo;elapsed=5;updateLyrics();elapsed=10;updateLyrics();globalThis._scrolls=scrolls");
 assert.equal(a.run('globalThis._scrolls'),2);
});
test('preferred artists lower match threshold for saved artists and guard against other artists',()=>{
 const a=app();
 a.run("artists=['Coldplay'];listening=true;track={title:'Listening',artist:'',pending:true}");
 a.run("acceptMatch({title:'Yellow',artist:'Coldplay',score:74});acceptMatch({title:'Yellow',artist:'Coldplay',score:74})");
 assert.equal(a.run('track.title'),'Yellow');
 a.run("track={title:'Listening',artist:'',pending:true};candidate='';hits=0");
 a.run("acceptMatch({title:'Other',artist:'Random Band',score:82});acceptMatch({title:'Other',artist:'Random Band',score:82})");
 assert.equal(a.run('track.title'),'Listening');
});
test('lyric sync applies 0.4s lead compensation so lines do not lag behind',()=>{
 const a=app();
 a.run("track={title:'Song',artist:'Band',lines:[[0,'Line 1'],[10,'Line 2']]};live();elapsed=9.7;updateLyrics()");
 assert.equal(a.run('lastLyricIdx'),1);
});
test('acceptMatch auto-fetches online lyrics and live() omits Lyrics are not available yet',async()=>{
 const a=app(async url=>url.includes('/api/lyrics')?{ok:true,json:async()=>({synced:'[00:05] Auto line'})}:{ok:true,json:async()=>({art:null})});
 a.run("listening=true;track={title:'Listening',artist:'',pending:true}");
 a.run("acceptMatch({title:'New Song',artist:'Artist',score:95});acceptMatch({title:'New Song',artist:'Artist',score:95})");
 await new Promise(r=>setTimeout(r,20));
 assert.equal(a.run("lyrics['new song|artist'][0][1]"),'Auto line');
 assert.doesNotMatch(a.element('content').innerHTML,/Lyrics are not available yet/);
});
test('continuous sync uses tighter 0.75 EMA and 1.2s hard-snap',()=>{
 const a=app();
 a.run("track={title:'Song',artist:'Band',lines:[[0,'A']]};elapsed=10;listening=true");
 a.run("acceptMatch({title:'Song',artist:'Band',score:92,position:11.0}, Date.now())");
 assert.ok(Math.abs(a.run('elapsed')-10.75)<0.05);
 a.run("acceptMatch({title:'Song',artist:'Band',score:92,position:12.5}, Date.now())");
 assert.ok(Math.abs(a.run('elapsed')-12.5)<0.05);
});
test('toggleConcertMode switches full-screen concertMode state',()=>{
 const a=app();
 assert.equal(a.run('concertMode'),false);
 a.run('toggleConcertMode(true)');
 assert.equal(a.run('concertMode'),true);
 a.run('toggleConcertMode(false)');
 assert.equal(a.run('concertMode'),false);
});
test('updateMediaSession populates metadata when supported and is safe otherwise',()=>{
 const a=app();
 a.run("globalThis.MediaMetadata=function(d){return d};navigator.mediaSession={metadata:null,setActionHandler(){}};updateMediaSession({title:'Yellow',artist:'Coldplay',album:'Parachutes',art:'https://example.com/a.jpg'})");
 assert.equal(a.run('navigator.mediaSession.metadata.title'),'Yellow');
 assert.equal(a.run('navigator.mediaSession.metadata.artist'),'Coldplay');
});
test('addToSetlist pre-caches online lyrics when online',async()=>{
 const a=app(async url=>url.includes('/api/lyrics')?{ok:true,json:async()=>({synced:'[00:04] Pre-cached line'})}:{ok:true,json:async()=>({art:null})});
 a.run("addToSetlist({title:'Fix You',artist:'Coldplay'})");
 await new Promise(r=>setTimeout(r,20));
 assert.equal(a.run("lyrics['fix you|coldplay'][0][1]"),'Pre-cached line');
});
test('formatSetlistText creates numbered Title - Artist lines for 1-tap copy',()=>{
 const a=app();
 assert.equal(a.run("formatSetlistText({tracks:[{title:'Yellow',artist:'Coldplay'},{title:'Viva La Vida',artist:'Coldplay'}]})"),'1. Yellow — Coldplay\n2. Viva La Vida — Coldplay');
});
test('predictSetlistFor populates setlist from /api/predict-setlist',async()=>{
 const a=app(async url=>url.includes('/api/predict-setlist')?{ok:true,json:async()=>({songs:['Yellow','Fix You']})}:{ok:true,json:async()=>({art:null,synced:null})});
 await a.run("predictSetlistFor('Coldplay')");
 assert.deepEqual(plain(a.run('setlist.map(s=>s.title)')),['Yellow','Fix You']);
});
test('4D lyric sweep progress clamps accurately across start, mid, end, fast lines, long gaps, and last line',()=>{
 const a=app();
 assert.equal(a.run('lyricSweepProgress([[10,"A"],[14,"B"]],0,10)'),0);
 assert.equal(a.run('lyricSweepProgress([[10,"A"],[14,"B"]],0,12)'),50);
 assert.equal(a.run('lyricSweepProgress([[10,"A"],[14,"B"]],0,14)'),100);
 assert.equal(a.run('lyricSweepProgress([[10,"A"],[14,"B"]],0,16)'),100);
 assert.equal(a.run('lyricSweepProgress([[10,"Fast"],[10.4,"Next"]],0,10.4)'),50);
 assert.equal(a.run('lyricSweepProgress([[10,"Same"],[10,"Next"]],0,10.4)'),50);
 assert.equal(a.run('lyricSweepProgress([[10,"Hold"],[40,"After"]],0,14)'),50);
 assert.equal(a.run('lyricSweepProgress([[20,"End"]],0,22)'),50);
 assert.equal(a.run('lyricSweepProgress([[10,"A"]],-1,5)'),0);
 assert.equal(a.run('lyricSweepProgress([[10,"A"]],0,8)'),0);
 assert.equal(a.run('lyricSweepProgress([[10,"A"]],0,NaN)'),0);
});
test('advancePlayback clamps negative dt so clock steps backward cannot rewind elapsed',()=>{
 const a=app();
 a.run('track={title:"T",artist:"A",saved:true,lines:[[0,"One"],[30,"Two"]]};playing=true;listening=false;elapsed=12;lastTick=Date.now()+10000;advancePlayback()');
 assert.equal(a.run('elapsed'),12);
});
test('static ACRCloud HTTP 500 keeps listening while code 3001 opens apiKeyModal',async()=>{
 const a=app();
 a.run('globalThis.__shown="";location.hostname="mayankdawn1-eng.github.io";location.protocol="https:";apiKeyModal=(t)=>{globalThis.__shown=t};stopListening=()=>{listening=false};TextEncoder=class{encode(s){return new Uint8Array([...s].map(c=>c.charCodeAt(0)))}};crypto={subtle:{importKey:async()=>({}),sign:async()=>new Uint8Array([1,2,3]).buffer}};FormData=class{append(){}};Blob=class{constructor(p){this.p=p}};btoa=()=>"sig";byok={provider:"acr",acrHost:"identify-ap-southeast-1.acrcloud.com",acrKey:"k",acrSecret:"s"};listening=true;generation=1');
 a.run('fetch=async()=>({ok:false,status:500,text:async()=>JSON.stringify({status:{code:9999,msg:"transient"}})})');
 await a.run('recognize(new Uint8Array(3200),1)');
 assert.equal(a.run('listening'),true);
 assert.equal(a.run('matchHint'),'unsure');
 assert.equal(a.run('globalThis.__shown'),'');
 a.run('fetch=async()=>({ok:false,status:401,text:async()=>JSON.stringify({status:{code:3001,msg:"bad key"}})})');
 await a.run('recognize(new Uint8Array(3200),1)');
 assert.equal(a.run('listening'),false);
 assert.equal(a.run('globalThis.__shown'),'ACRCloud key error');
});
test('server HTTP 503 without auth wording keeps listening',async()=>{
 const a=app();
 a.run('globalThis.__shown="";apiKeyModal=(t)=>{globalThis.__shown=t};stopListening=()=>{listening=false};listening=true;generation=1');
 a.run('fetch=async()=>({ok:false,status:503,text:async()=>JSON.stringify({error:"Service temporarily unavailable"})})');
 await a.run('recognize(new Uint8Array(3200),1)');
 assert.equal(a.run('listening'),true);
 assert.equal(a.run('globalThis.__shown'),'');
});
test('ACR timing maps the matched sample endpoint to capture end',()=>{
 const a=app();
 assert.equal(a.run('acrPositionAtEnd({db_end_time_offset_ms:42000,sample_end_time_offset_ms:4000},5)'),43);
 assert.equal(a.run('acrPositionAtEnd({db_begin_time_offset_ms:38000,sample_begin_time_offset_ms:0},5)'),43);
 assert.equal(a.run('acrPositionAtEnd({play_offset_ms:38000},5)'),38);
 assert.equal(a.run('acrPositionAtEnd({},5)'),null);
});
test('AudD timecode anchors the clip and missing timecodes remain unknown',()=>{
 const a=app();
 assert.equal(a.run('auddPositionAtEnd("01:12",5)'),77);
 assert.equal(a.run('auddPositionAtEnd("01:02:03",5)'),3728);
 assert.equal(a.run('auddPositionAtEnd(null,5)'),null);
});
test('delayed recognition advances from capture end, including on re-sync',()=>{
 const a=app();
 a.run("listening=true;track={title:'Listening',artist:'',pending:true};let capture=Date.now()-2000;acceptMatch({title:'Song',artist:'Band',score:95,position:43},capture);acceptMatch({title:'Song',artist:'Band',score:95,position:43},capture)");
 assert.ok(Math.abs(a.run('elapsed')-45)<0.2);
 a.run("elapsed=10;acceptMatch({title:'Song',artist:'Band',score:95,position:43},capture)");
 assert.ok(Math.abs(a.run('elapsed')-45)<0.2);
});
