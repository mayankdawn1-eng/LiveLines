const $=id=>document.getElementById(id);
const icons={
 wave:'<path d="M2 12h3l2-6 3 13 3-16 3 13 2-7 2 3h2"/>',
 live:'<circle cx="12" cy="12" r="3"/><path d="M8 8a6 6 0 0 0 0 8m8-8a6 6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>',
 list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1"/>',
 person:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
 settings:'<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/><path d="m9 3 1-1h4l1 3 3 1 2-1 2 4-2 2v3l2 2-2 4-3-1-2 1-1 3h-4l-1-3-3-1-2 1-2-4 2-2v-3L2 9l2-4 3 1 2-1z"/>',
 mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4m-4 0h8"/>',
 dots:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
 lyrics:'<path d="M5 4h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-5 3V6a2 2 0 0 1 1-2zM8 9h8M8 13h6"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 2v6m10-6v6M3 10h18"/>',
 link:'<path d="M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2"/>',
 share:'<path d="M12 15V3m-5 5 5-5 5 5M4 14v6h16v-6"/>',
 play:'<path d="m8 5 12 7-12 7z"/>',pause:'<path d="M8 5v14m8-14v14"/>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>',plus:'<path d="M12 4v16M4 12h16"/>',
 music:'<path d="M9 18V5l11-2v13M9 9l11-2"/><ellipse cx="6" cy="19" rx="3" ry="2"/><ellipse cx="17" cy="17" rx="3" ry="2"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 3"/>',
 external:'<path d="M13 4h7v7m0-7L10 14M10 5H5v15h15v-5"/>'
};
const icon=n=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+(icons[n]||'')+'</svg>';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const idleTrack={title:'No song identified',artist:'',idle:true,lines:[]};
let localRefs=[];
let llmConfigured=false,llmProvider='AI';
const navItems=[['live','Live room','live'],['recaps','Concert recaps','list'],['artists','Artist library','person'],['settings','Settings','settings']];
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('ll-'+key))??fallback}catch{return fallback}};
const save=(key,value)=>{try{localStorage.setItem('ll-'+key,JSON.stringify(value))}catch{toast('Storage is full. Changes could not be saved.')}};
function saveLibrary(nextPacks,nextLyrics,nextArtists){
 let entries=[['packs',nextPacks],['lyrics',nextLyrics],['artists',nextArtists]],previous=[];
 try{
  previous=entries.map(([k])=>[k,localStorage.getItem('ll-'+k)]);
  for(let [k,v] of entries)localStorage.setItem('ll-'+k,JSON.stringify(v));
  return true;
 }catch{
  for(let [k,v] of previous){try{if(v===null)localStorage.removeItem('ll-'+k);else localStorage.setItem('ll-'+k,v)}catch{}}
  toast('Storage is full. Changes could not be saved.');return false;
 }
}
const safeHttpsUrl=u=>{try{let p=new URL(String(u));if(p.protocol!=='https:'||p.username||p.password)return null;let s=p.toString();return /[()'"\\\s]/.test(s)?null:s}catch{return null}};
const safeArtUrl=u=>(u==='/cover.svg'||u==='./cover.svg'||!u)?'./cover.svg':(safeHttpsUrl(u)||'./cover.svg');
const cleanLines=arr=>Array.isArray(arr)?arr.filter(l=>Array.isArray(l)&&Number.isFinite(Number(l[0]))&&Number(l[0])>=0&&typeof l[1]==='string'&&l[1].trim()).map(l=>[Number(l[0]),l[1].trim()]).sort((a,b)=>a[0]-b[0]):[];
let previousTrack=null,starting=false,wakeLock=null,syncOpen=false,manualScrollUntil=0,programmaticScrollUntil=0,lastLyricIdx=-2,lastSyncSec=-1,apiKeyErrorShown=false,lyricsEditOpen=false,streamsOpen=false,addSongOpen=false,importAudioOpen=false,renameRecapOpen=false,addRecapOpen=false,editRecapIdx=-1,stageNote='',concertMode=false,controlsIdleTimer=null,hasApiServer=false;
const isHostedStatic=()=>!!window.Capacitor?.isNativePlatform?.()||(typeof location!=='undefined'&&(location.protocol==='file:'||/\.(github\.io|netlify\.app|vercel\.app|pages\.dev)$/i.test(location.hostname||'')));
const isStaticHost=()=>!hasApiServer&&!prefs.apiBase&&isHostedStatic();
const shouldProbeApi=()=>Boolean(prefs.apiBase)||!isHostedStatic();
const LYRIC_LEAD=0.4,lyricsFetched=new Set();
const POPULAR_ARTISTS=['Coldplay','Taylor Swift','The Weeknd','Ed Sheeran','Billie Eilish','Dua Lipa','Imagine Dragons','Arijit Singh','Diljit Dosanjh','Bruno Mars'];
function matchesPreferredArtist(artistName){
 if(!artists.length||!artistName)return false;
 let target=String(artistName).toLowerCase();
 return artists.some(a=>{let p=String(a||'').trim().toLowerCase();return p&&(target.includes(p)||p.includes(target))});
}
function toggleConcertMode(force){
 concertMode=typeof force==='boolean'?force:!concertMode;
 document.body?.classList?.toggle('concert-mode',concertMode);
 if(!concertMode){clearTimeout(controlsIdleTimer);document.body?.classList?.remove('controls-idle')}
 else resetControlsIdle();
 if(page==='live')live();
}
function resetControlsIdle(){
 document.body?.classList?.remove('controls-idle');
 clearTimeout(controlsIdleTimer);
 if(concertMode)controlsIdleTimer=setTimeout(()=>{if(concertMode&&page==='live'&&!lyricsEditOpen)document.body?.classList?.add('controls-idle')},4000);
}
function updateMediaSession(t){
 if(!t||t.idle||!navigator.mediaSession||typeof MediaMetadata==='undefined')return;
 try{
  let art=safeArtUrl(t.art);
  navigator.mediaSession.metadata=new MediaMetadata({title:t.title||'',artist:t.artist||'',album:t.album||'LiveLines',artwork:[{src:art,sizes:'512x512',type:art.endsWith('.svg')?'image/svg+xml':'image/jpeg'}]});
  navigator.mediaSession.setActionHandler?.('previoustrack',()=>{if(setlistIndex>0)playSetlistAt(setlistIndex-1,true)});
  navigator.mediaSession.setActionHandler?.('nexttrack',()=>{if(setlistIndex>=0&&setlistIndex<setlist.length-1)playSetlistAt(setlistIndex+1,true)});
 }catch{}
}
const formatSetlistText=r=>(r?.tracks||[]).map((t,j)=>(j+1)+'. '+t.title+' — '+t.artist).join('\n');
let recaps=read('recaps',[]), artists=read('artists',[]), packs=read('packs',[]), lyrics=read('lyrics',{}), setlist=read('setlist',[]), setlistIndex=-1, offsets=read('offsets',{}), prefs=read('prefs',{auto:true,cloudFallback:false}), byok=read('byok',{provider:'none',acrHost:'',acrKey:'',acrSecret:'',auddToken:'',llmProvider:'none',llmKey:''}), page='live', track=idleTrack, playing=false, elapsed=0, lastTick=Date.now(), listening=false, configured=false, stream=null, ctx=null, procNode=null, timer=null, captureTimer=null, busy=false, session=read('active-session',null), candidate='', hits=0, generation=0, matchHint='';
const hasRemoteRecog=()=>Boolean(configured||(byok.provider==='acr'&&byok.acrHost&&byok.acrKey&&byok.acrSecret)||(byok.provider==='audd'&&byok.auddToken)||(byok.llmProvider==='Gemini'&&byok.llmKey));
const hasLlm=()=>llmConfigured||(byok.llmProvider!=='none'&&Boolean(byok.llmKey));
const canRecognize=()=>hasRemoteRecog()||localRefs.length>0;
async function syncWakeLock(){
 if(typeof navigator==='undefined'||!navigator.wakeLock)return;
 if(listening||playing){if(!wakeLock)try{wakeLock=await navigator.wakeLock.request('screen');wakeLock.addEventListener('release',()=>{wakeLock=null})}catch{}}
 else if(wakeLock){try{await wakeLock.release()}catch{}wakeLock=null}
}
const getOffset=(t=track)=>Number(offsets[key(t)]||0);
function formatOffset(v){return (v>0?'+':'')+v.toFixed(1).replace(/\.0$/,'')+'s'}
function updateSyncUI(){
 let badge=$('offsetBadge'),toggle=$('syncToggleBtn'),status=$('stageStatus'),off=getOffset(track);
 if(badge)badge.textContent=off?'Offset '+formatOffset(off):'On time';
 if(toggle)toggle.textContent=off?'Sync '+formatOffset(off):'Sync';
 if(status&&listening){let locked=!track.pending&&!track.demo&&!track.saved;status.textContent=(!localRefs.length&&!navigator.onLine)?'Offline':matchHint==='checking'?'Confirming…':locked?'Live match':matchHint==='unsure'?'Not sure':'Listening'}
 let sub=document.querySelector?.('.now-meta p:not(.overline)');if(sub&&track.pending)sub.textContent=matchHint==='checking'?track.artist:'Waiting for a match';
}
function nudgeOffset(delta){
 if(track.idle||track.pending)return;
 let next=Math.round((getOffset(track)+delta)*10)/10;
 if(next===0)delete offsets[key(track)];else offsets[key(track)]=next;
 save('offsets',offsets);lastSyncSec=-1;updateSyncUI();updateLyrics();
}
function resetOffset(){
 if(track.idle||track.pending)return;
 delete offsets[key(track)];save('offsets',offsets);lastSyncSec=-1;updateSyncUI();updateLyrics();toast('Lyric timing reset');
}
function addToSetlist(t){
 if(!t||!t.title)return false;
 let entry={title:t.title,artist:t.artist||'',album:t.album||'Setlist song',art:safeArtUrl(t.art),lines:t.lines||[]};
 setlist.push(entry);
 save('setlist',setlist);
 if(navigator.onLine){loadLyrics(entry);if(!entry.art||entry.art==='/cover.svg'||entry.art==='./cover.svg')loadArtwork(entry)}
 return true;
}
function moveSetlist(i,dir){
 let j=i+dir;if(i<0||j<0||i>=setlist.length||j>=setlist.length)return;
 [setlist[i],setlist[j]]=[setlist[j],setlist[i]];
 if(setlistIndex===i)setlistIndex=j;else if(setlistIndex===j)setlistIndex=i;
 save('setlist',setlist);render();
}
function removeSetlist(i){
 if(i<0||i>=setlist.length)return;
 setlist.splice(i,1);
 if(setlistIndex===i)setlistIndex=-1;else if(setlistIndex>i)setlistIndex--;
 save('setlist',setlist);render();
}
function playSetlistAt(i,autoPlay=true){
 let t=setlist[i];if(!t)return;
 if(listening)stopListening();
 lyricsEditOpen=false;streamsOpen=false;
 setlistIndex=i;track={...t,art:safeArtUrl(t.art),saved:true};elapsed=0;playing=autoPlay;lastTick=Date.now();
 syncWakeLock();
 if((!track.art||track.art==='/cover.svg'||track.art==='./cover.svg')&&navigator.onLine)loadArtwork(track);
 if(!lyrics[key(track)]?.length&&!track.lines?.length&&navigator.onLine)loadLyrics(track);
 updateMediaSession(track);
 go('live');
}
function buildPack(){
 return {format:'livelines-pack',version:1,exportedAt:Date.now(),artists:[...artists],songs:packs.map(p=>({...p,lines:lyrics[key(p)]||[]})),setlist:[...setlist]};
}
function importPackData(data){
 if(!data||data.format!=='livelines-pack'||!Array.isArray(data.songs))throw Error('Invalid LiveLines pack file.');
 let nextPacks=[...packs],nextLyrics={...lyrics},nextArtists=[...artists],added=0;
 for(let raw of data.songs){
  let title=String(raw?.title||'').trim().slice(0,150),artist=String(raw?.artist||'').trim().slice(0,150);
  if(!title||!artist)continue;
  let lines=cleanLines(raw.lines);
  let t={title,artist,album:String(raw.album||'Artist pack').slice(0,120),art:safeArtUrl(raw.art)};
  nextPacks=nextPacks.filter(p=>key(p)!==key(t)).concat(t);
  if(lines.length||!nextLyrics[key(t)])nextLyrics[key(t)]=lines;
  if(!nextArtists.some(a=>String(a).toLowerCase()===artist.toLowerCase()))nextArtists.push(artist);
  added++;
 }
 if(Array.isArray(data.artists))for(let a of data.artists){let s=String(a||'').trim().slice(0,100);if(s&&!nextArtists.some(x=>x.toLowerCase()===s.toLowerCase()))nextArtists.push(s)}
 if(!saveLibrary(nextPacks,nextLyrics,nextArtists))return 0;
 packs=nextPacks;lyrics=nextLyrics;artists=nextArtists;
 if(Array.isArray(data.setlist)&&data.setlist.length){
  let seen=new Set(setlist.map(s=>key(s)));
  let merged=data.setlist.filter(s=>s&&String(s.title||'').trim()&&!seen.has(key({title:String(s.title).trim(),artist:String(s.artist||'').trim()}))).map(s=>({title:String(s.title).trim().slice(0,150),artist:String(s.artist||'').trim().slice(0,150),album:String(s.album||'Artist pack').slice(0,120),art:safeArtUrl(s.art),lines:cleanLines(s.lines)}));
  if(merged.length){setlist=setlist.concat(merged);save('setlist',setlist)}
 }
 return added;
}
async function exportPack(){
 let json=JSON.stringify(buildPack(),null,2),blob=new Blob([json],{type:'application/json'});
 if(window.Capacitor?.isNativePlatform?.()){
  try{
   let fs=window.Capacitor.registerPlugin('Filesystem'),share=window.Capacitor.registerPlugin('Share');
   let data=btoa(unescape(encodeURIComponent(json)));
   let file=await fs.writeFile({path:'livelines-artist-pack.json',data,directory:'CACHE'});
   await share.share({title:'LiveLines Artist Pack',files:[file.uri],dialogTitle:'Share artist pack'});
   return;
  }catch{toast('Sharing was cancelled or unavailable.');return}
 }
 let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='livelines-artist-pack.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
 toast('Artist pack exported');
}
async function readJsonSafe(r){try{return await r.json()}catch{return null}}
async function fetchOnlineLyrics(title,artist,durationSec=0){
 if(hasApiServer||prefs.apiBase||shouldProbeApi()){
  try{
   let r=await fetch(api('/api/lyrics?title='+encodeURIComponent(title)+'&artist='+encodeURIComponent(artist)));
   if(r.ok){let d=await readJsonSafe(r);if(d?.synced)return d.synced}
  }catch{}
 }
 if(!prefs.apiBase){
  let r=await fetch('https://lrclib.net/api/search?track_name='+encodeURIComponent(title)+'&artist_name='+encodeURIComponent(artist));
  if(r.ok){
   let list=await readJsonSafe(r),synced=Array.isArray(list)?list.filter(x=>x&&x.syncedLyrics):[];
   let hit=synced[0]||null;
   if(synced.length>1&&Number.isFinite(durationSec)&&durationSec>0){
    hit=synced.reduce((best,x)=>Math.abs((Number(x.duration)||0)-durationSec)<Math.abs((Number(best.duration)||0)-durationSec)?x:best,synced[0]);
   }
   if(hit?.syncedLyrics)return hit.syncedLyrics;
  }
 }
 throw Error('No synced lyrics found for this track.');
}
const api=p=>(prefs.apiBase||'')+p;
const key=t=>(t.title+'|'+t.artist).toLowerCase();
const toast=(msg)=>{if($('dialog')?.open){let error=$('dialogError');if(!error){error=document.createElement('p');error.id='dialogError';error.className='dialog-error';error.setAttribute('role','alert');$('dialogActions').before(error)}error.textContent=msg}else{let el=$('toast');if(el){el.textContent=msg;el.classList.add('show');clearTimeout(el._t);el._t=setTimeout(()=>el.classList.remove('show'),3000)}}};
function apiKeyModal(title,msg){
 if(apiKeyErrorShown)return;
 apiKeyErrorShown=true;
 modal(title||'API key needed','<p class="muted">'+esc(msg||'Add or update your free API key in Settings, or import a local audio reference in the library.')+'</p>',[['Close',close],['Open library',()=>{close();go('artists')}],['Open Settings',()=>{close();go('settings')},true]]);
}
function bindConfirm(btn,label,fn){
 if(!btn)return;
 btn.onclick=()=>{
  if(btn.dataset.confirming==='1'){clearTimeout(btn._confirmTimer);fn();return}
  btn.dataset.confirming='1';btn.classList.add('confirm-danger');btn.textContent='Confirm?';
  btn._confirmTimer=setTimeout(()=>{if(btn){btn.dataset.confirming='';btn.classList.remove('confirm-danger');btn.textContent=label}},3000);
 };
}
const brandLogo='<img src="./icon.svg" alt="" style="width:100%;height:100%;border-radius:inherit;display:block">';$('brandmark').innerHTML=brandLogo;$('smallBrand').innerHTML=brandLogo;$('settingsTop').innerHTML=icon('settings');
$('settingsTop').onclick=()=>go('settings');
function go(p){page=p;location.hash=p;render()}
window.addEventListener('hashchange',()=>{let p=location.hash.slice(1);if(navItems.some(x=>x[0]===p)&&page!==p){page=p;render()}});
function nav(){let n=$('nav');if(!n.innerHTML){n.innerHTML=navItems.map(([id,name,i])=>'<button class="nav-btn" data-page="'+id+'" aria-label="'+name+'">'+icon(i)+'<span>'+name+'</span></button>').join('');n.querySelectorAll('button').forEach(b=>b.onclick=()=>go(b.dataset.page))}n.querySelectorAll('button').forEach(b=>{let active=b.dataset.page===page;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});$('crumb').textContent=navItems.find(x=>x[0]===page)[1] }
function heading(title,sub,action=''){return '<div class="page-heading"><div><p class="eyebrow">LiveLines studio</p><h1>'+title+'</h1><p class="subtitle">'+sub+'</p></div>'+action+'</div>'}
function streams(t,extra=false){let q=encodeURIComponent(t.title+' '+t.artist),links=[['Spotify','https://open.spotify.com/search/'+q],['YouTube Music','https://music.youtube.com/search?q='+q],['Apple Music','https://music.apple.com/search?term='+q]];if(extra)links.push(['Deezer','https://www.deezer.com/search/'+q],['TIDAL','https://tidal.com/search?q='+q]);return '<div class="streams">'+links.map(([n,u])=>'<a class="stream" target="_blank" rel="noopener noreferrer" href="'+u+'">'+icon('external')+n+'</a>').join('')+'</div>'}
function sessionStartDirect(firstTrack=null){
 session={id:Date.now(),name:'Concert '+new Date().toLocaleDateString(),started:Date.now(),tracks:[]};
 save('active-session',session);if(firstTrack)addToSession(firstTrack);render();
}
function live(){
 const listenAction=()=>listening?stopListening():canRecognize()?startListening():apiKeyModal('API key needed','Import an audio reference in the library or add your own free API key in Settings.');
 if(track.idle&&!listening){
  $('content').innerHTML='<div class="live-shell"><section class="live-stage idle-stage"><div class="stage-glow"></div><div class="stage-top"><div class="live-kicker"><span class="pulse-dot"></span><h1>Live Room</h1></div><span class="stage-status">Ready</span></div><div class="idle-content"><div class="idle-mic">'+icon('mic')+'</div><h2>Identify the music around you</h2><p>'+(canRecognize()?'Start listening to match a song.':'Add an audio reference or connect a recognition key in Settings to identify songs.')+'</p>'+(stageNote?'<p class="inline-error" role="alert">'+esc(stageNote)+'</p>':'')+'<div class="idle-actions"><button class="listen-control" id="listenBtn">'+icon('mic')+' Start listening</button>'+(setlist.length?'<button class="primary" id="startSetlist">'+icon('play')+' Start setlist ('+setlist.length+')</button>':'')+'<button class="soft" id="importNav">Open library</button></div></div></section><section class="session glass"><div class="session-icon">'+icon('calendar')+'</div><div class="session-copy"><h3>'+(session?'Concert session active':'Concert recap')+'</h3>'+(session?'<input id="activeSessionName" class="inline-status" maxlength="70" value="'+esc(session.name)+'" aria-label="Concert session name">':'<p>Save identified songs in order.</p>')+'</div><button class="soft" id="sessionBtn">'+(session?'Finish session':'Start a session')+'</button></section></div>';
  $('listenBtn').onclick=listenAction;if($('startSetlist'))$('startSetlist').onclick=()=>playSetlistAt(0,true);$('importNav').onclick=()=>go('artists');$('sessionBtn').onclick=()=>session?finishSession():sessionStartDirect();
  if($('activeSessionName'))$('activeSessionName').onchange=e=>{let v=e.target.value.trim();if(v&&session){session.name=v;save('active-session',session)}};
  return;
 }
 const lines=(lyrics[key(track)]?.length?lyrics[key(track)]:track.lines)||[], pending=!!track.pending, off=getOffset(track), artUrl=safeArtUrl(track.art);
 const status=pending?(listening&&matchHint==='checking'?'Confirming…':listening&&matchHint==='unsure'?'Not sure':canRecognize()?'Listening':'Input test'):track.demo?'Demo preview':track.saved?'Saved song':listening?(matchHint==='checking'?'Confirming…':matchHint==='unsure'?'Not sure':'Live match'):'Last match';
 const syncToggle=lines.length&&!pending?'<button class="soft sync-btn" id="syncToggleBtn" aria-expanded="'+String(syncOpen)+'">'+(off?'Sync '+formatOffset(off):'Sync')+'</button>':'';
 const syncBar=lines.length&&!pending&&syncOpen?'<div class="sync-bar" role="group" aria-label="Lyric timing sync"><button class="soft sync-btn" id="nudgeM1">-1s</button><button class="soft sync-btn" id="nudgeM05">-0.5s</button><span class="offset-badge" id="offsetBadge">'+(off?'Offset '+formatOffset(off):'On time')+'</span><button class="soft sync-btn" id="nudgeP05">+0.5s</button><button class="soft sync-btn" id="nudgeP1">+1s</button><button class="soft sync-btn" id="resetSync">Reset</button><span class="sync-hint">Tap any line to resync</span></div>':'';
 const nowActions=pending?'':'<div class="now-actions"><button class="soft sync-btn" id="editLyricsBtn">'+(lyricsEditOpen?'Close lyrics':'Lyrics')+'</button><button class="soft sync-btn" id="saveSessionBtn">'+(session?'+ Session':'Start session')+'</button><button class="soft sync-btn" id="saveArtistBtn">+ Artist</button><button class="soft sync-btn" id="streamsToggleBtn">Open in…</button></div>';
 const streamsPanel=!pending&&streamsOpen?'<div class="inline-panel">'+streams(track,true)+'</div>':'';
 const existingText=lines.map(([t,s])=>'['+formatLyricTime(t)+'] '+s).join('\n');
 const lyricBodyHtml=lyricsEditOpen&&!pending?'<div class="inline-panel"><button class="soft" id="fetchLyricsBtn">Fetch synced lyrics online</button><label class="field">Timed lyrics<textarea id="lyricInput">'+esc(existingText)+'</textarea></label><p class="inline-error" id="lyricInlineErr" role="alert"></p><div class="pack-actions"><button class="primary" id="saveLyricsBtn">Save lyrics</button><button class="soft" id="cancelLyricsBtn">Cancel</button></div></div>':(lines.length?lines.map(([t,s],i)=>'<button class="lyric-line" data-index="'+i+'">'+esc(s)+'</button>').join(''):(pending?'<div class="stage-empty"><h2>'+(canRecognize()?'Listening for a song':'Microphone input test')+'</h2><p>'+(canRecognize()?'A match will appear after recognition confirms the song.':'Add an audio reference to identify songs. This meter only shows microphone input.')+'</p><div class="input-meter" aria-label="Microphone input level"><i id="inputLevel"></i></div></div>':''));
 const setlistBar=setlist.length&&!pending?'<section class="setlist-bar glass"><div class="setlist-head"><span>Setlist ('+(setlistIndex>=0?setlistIndex+1:0)+'/'+setlist.length+')</span><div class="setlist-nav"><button class="soft sync-btn" id="prevSetlist"'+(setlistIndex<=0?' disabled':'')+'>Prev</button><button class="soft sync-btn" id="nextSetlist"'+(setlistIndex>=setlist.length-1?' disabled':'')+'>Next</button></div></div><div class="setlist-chips">'+setlist.map((s,i)=>'<button class="setlist-chip'+(i===setlistIndex?' active':'')+'" data-jump="'+i+'">'+(i+1)+'. '+esc(s.title)+'</button>').join('')+'</div></section>':'';
 const micBars=listening?'<span class="mic-bars" id="micBars" aria-hidden="true"><i></i><i></i><i></i></span>':'';
 const concertBtn='<button class="soft sync-btn" id="concertModeBtn" title="Full-screen concert mode (F)">'+(concertMode?'Exit full screen':'Concert mode')+'</button>';
 const upNext=(!pending&&setlist.length&&setlistIndex>=0&&setlistIndex<setlist.length-1)?'<button class="up-next-pill" id="upNextBtn">Up next: '+esc(setlist[setlistIndex+1].title)+'</button>':'';
 $('content').innerHTML='<div class="live-shell"><section class="live-stage" id="liveStage"><div class="stage-art-glow" id="stageArtGlow" style="'+(artUrl!=='./cover.svg'?'--stage-art:url('+artUrl+')':'')+'"></div><div class="stage-glow"></div><div class="stage-top"><div class="live-kicker"><span class="pulse-dot"></span><h1>Live Room</h1></div><div class="setlist-nav">'+micBars+'<span class="stage-status" id="stageStatus">'+status+'</span>'+concertBtn+'</div></div>'+
 '<div class="stage-layout"><div class="stage-main"><div class="now-row"><img class="mini-cover" src="'+esc(artUrl)+'" alt="Album artwork"><div class="now-meta"><p class="overline">'+(pending?'MICROPHONE':'NOW PLAYING')+'</p><h2>'+esc(track.title)+'</h2><p>'+esc(track.artist)+'</p></div>'+nowActions+'</div>'+streamsPanel+
 '<div class="lyric-heading"><span>'+icon('lyrics')+' Live lyrics</span><div class="setlist-nav">'+syncToggle+'<span id="syncLabel">'+((track.demo||track.saved)?'Preview sync':lines.length?'Timed lyrics':'')+'</span></div></div>'+syncBar+
 (stageNote?'<p class="inline-error" role="alert">'+esc(stageNote)+'</p>':'')+
 '<div class="stage-lyrics" id="lyricBody">'+lyricBodyHtml+'</div></div>'+
 '<div class="stage-art" aria-hidden="true"><img src="'+esc(artUrl)+'" alt=""><div class="art-caption"><span>ALBUM</span><strong>'+esc(track.album||'Live session')+'</strong></div></div></div>'+
 '<div class="stage-controls"><button class="listen-control" id="listenBtn">'+icon('mic')+'<span>'+(listening?'Stop listening':'Start listening')+'</span></button>'+((track.demo||track.saved)&&lines.length&&!listening?'<button class="icon-btn" id="previewToggle" aria-label="Toggle lyric preview">'+icon(playing?'pause':'play')+'</button>':'')+upNext+'</div></section>'+setlistBar+
 '<section class="session glass"><div class="session-icon">'+icon('calendar')+'</div><div class="session-copy"><h3>'+(session?'Concert session active':'Concert recap')+'</h3>'+(session?'<input id="activeSessionName" class="inline-status" maxlength="70" value="'+esc(session.name)+'" aria-label="Concert session name">':'<p>Collect songs in order and share your concert story.</p>')+'</div><button class="soft" id="sessionBtn">'+(session?'Finish session':'Start a session')+'</button></section></div>';
 $('listenBtn').onclick=listenAction;
 if($('concertModeBtn'))$('concertModeBtn').onclick=()=>toggleConcertMode();
 if($('upNextBtn'))$('upNextBtn').onclick=()=>playSetlistAt(setlistIndex+1,true);
 if($('liveStage')){
  let sx=0,sy=0;
  $('liveStage').ontouchstart=e=>{sx=e.touches?.[0]?.clientX||0;sy=e.touches?.[0]?.clientY||0;resetControlsIdle()};
  $('liveStage').ontouchend=e=>{let dx=(e.changedTouches?.[0]?.clientX||0)-sx,dy=(e.changedTouches?.[0]?.clientY||0)-sy;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5&&setlist.length){if(dx<0&&setlistIndex<setlist.length-1)playSetlistAt(setlistIndex<0?0:setlistIndex+1,true);else if(dx>0&&setlistIndex>0)playSetlistAt(setlistIndex-1,true)}};
  $('liveStage').onpointermove=resetControlsIdle;
  $('liveStage').onclick=resetControlsIdle;
 }
 if($('editLyricsBtn'))$('editLyricsBtn').onclick=()=>{lyricsEditOpen=!lyricsEditOpen;live()};
 if($('saveSessionBtn'))$('saveSessionBtn').onclick=()=>{if(!session){sessionStartDirect(track);return}let added=addToSession(track);$('saveSessionBtn').textContent=added?'Added ✓':'In session'};
 if($('saveArtistBtn'))$('saveArtistBtn').onclick=()=>{let added=addArtist(track.artist);$('saveArtistBtn').textContent=added?'Saved ✓':'Saved'};
 if($('streamsToggleBtn'))$('streamsToggleBtn').onclick=()=>{streamsOpen=!streamsOpen;live()};
 if($('previewToggle'))$('previewToggle').onclick=()=>{playing=!playing;lastTick=Date.now();syncWakeLock();scheduleTick();$('previewToggle').innerHTML=icon(playing?'pause':'play');$('previewToggle').setAttribute('aria-pressed',String(playing))};
 if($('addLyrics'))$('addLyrics').onclick=()=>{lyricsEditOpen=true;live()};
 if($('cancelLyricsBtn'))$('cancelLyricsBtn').onclick=()=>{lyricsEditOpen=false;live()};
 if($('saveLyricsBtn'))$('saveLyricsBtn').onclick=()=>{let parsed;try{parsed=parseTimedLyrics($('lyricInput').value)}catch(e){$('lyricInlineErr').textContent=e.message;return}lyrics[key(track)]=parsed.sort((a,b)=>a[0]-b[0]);save('lyrics',lyrics);lyricsEditOpen=false;render()};
 if($('fetchLyricsBtn'))$('fetchLyricsBtn').onclick=async()=>{
  if(!track.title||!track.artist){$('lyricInlineErr').textContent='Track needs title and artist.';return}
  $('fetchLyricsBtn').disabled=true;$('fetchLyricsBtn').textContent='Searching…';$('lyricInlineErr').textContent='';
  try{$('lyricInput').value=await fetchOnlineLyrics(track.title,track.artist)}
  catch(e){$('lyricInlineErr').textContent=e.message||'Could not fetch lyrics'}
  finally{if($('fetchLyricsBtn')){$('fetchLyricsBtn').disabled=false;$('fetchLyricsBtn').textContent='Fetch synced lyrics online'}}
 };
 if($('syncToggleBtn'))$('syncToggleBtn').onclick=()=>{syncOpen=!syncOpen;live()};
 if($('lyricBody'))$('lyricBody').onscroll=()=>{if(Date.now()>programmaticScrollUntil)manualScrollUntil=Date.now()+5000};
 if($('nudgeM1')){$('nudgeM1').onclick=()=>nudgeOffset(-1);$('nudgeM05').onclick=()=>nudgeOffset(-0.5);$('nudgeP05').onclick=()=>nudgeOffset(0.5);$('nudgeP1').onclick=()=>nudgeOffset(1);$('resetSync').onclick=resetOffset}
 if($('prevSetlist'))$('prevSetlist').onclick=()=>playSetlistAt(setlistIndex-1,true);
 if($('nextSetlist'))$('nextSetlist').onclick=()=>playSetlistAt(setlistIndex<0?0:setlistIndex+1,true);
 document.querySelectorAll('[data-jump]').forEach(b=>b.onclick=()=>playSetlistAt(+b.dataset.jump,true));
 $('sessionBtn').onclick=()=>session?finishSession():sessionStartDirect();
 if($('activeSessionName'))$('activeSessionName').onchange=e=>{let v=e.target.value.trim();if(v&&session){session.name=v;save('active-session',session)}};
 document.querySelectorAll('.lyric-line').forEach(b=>b.onclick=()=>{let idx=+b.dataset.index;manualScrollUntil=0;lastSyncSec=-1;if(listening){let prevOff=getOffset(track),rawOff=Math.round((lines[idx][0]-elapsed-LYRIC_LEAD)*10)/10,nextOff=Math.max(-15,Math.min(15,rawOff));if(nextOff===0)delete offsets[key(track)];else offsets[key(track)]=nextOff;save('offsets',offsets);if(rawOff!==nextOff)toast('Offset clamped to '+formatOffset(nextOff));else if(Math.abs(nextOff-prevOff)>3)toast('Synced '+formatOffset(nextOff)+' (use Reset to undo)');updateSyncUI();updateLyrics()}else{elapsed=Math.max(0,lines[idx][0]-getOffset(track)-LYRIC_LEAD);lastTick=Date.now();updateLyrics()}});
 lastLyricIdx=-2;lastSyncSec=-1;
 updateLyrics();scheduleTick();
}
function lyricSweepProgress(lines,idx,effective){
 if(!Array.isArray(lines)||idx<0||!lines[idx]||!Number.isFinite(effective))return 0;
 let start=Number(lines[idx][0]);
 if(!Number.isFinite(start))return 0;
 let rawNext=lines[idx+1]?Number(lines[idx+1][0]):start+4;
 let nextStart=Number.isFinite(rawNext)?rawNext:start+4;
 let dur=Math.max(0.8,Math.min(8,nextStart-start));
 return Math.round(Math.max(0,Math.min(100,((effective-start)/dur)*100))*10)/10;
}
function prefersReducedMotion(){return typeof window!=='undefined'&&!!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches}
function updateLyrics(){
 if(page!=='live')return;
 let lines=(lyrics[key(track)]?.length?lyrics[key(track)]:track.lines)||[], effective=Math.max(0,elapsed+getOffset(track)+LYRIC_LEAD), idx=-1;
 for(let i=0;i<lines.length;i++)if(effective>=lines[i][0])idx=i;
 if(idx!==lastLyricIdx){
  lastLyricIdx=idx;
  document.querySelectorAll('.lyric-line').forEach((el,i)=>{
   let d=Math.abs(i-idx);
   el.classList.toggle('past',i<idx);el.classList.toggle('active',i===idx);el.classList.toggle('next',i===idx+1);
   el.classList.toggle('dist-1',d===1);el.classList.toggle('dist-far',d>=2);
   if(i===idx)el.setAttribute('aria-current','true');else{el.removeAttribute('aria-current');el.style?.removeProperty?.('--p')}
  });
  let body=$('lyricBody'),active=body?.querySelector('.active');
  if(body&&active&&Date.now()>manualScrollUntil&&body.scrollHeight>body.clientHeight){
   let top=(active.getBoundingClientRect&&body.getBoundingClientRect)?((body.scrollTop||0)+active.getBoundingClientRect().top-body.getBoundingClientRect().top):(active.offsetTop-(body.offsetTop||0));
   programmaticScrollUntil=Date.now()+150;
   body.scrollTo({top:Math.max(0,top-body.clientHeight*.35),behavior:'auto'});
  }
 }
 if(idx>=0&&!prefersReducedMotion()){
  let activeEl=document.querySelector?.('.lyric-line.active');
  if(activeEl?.style?.setProperty)activeEl.style.setProperty('--p',lyricSweepProgress(lines,idx,effective).toFixed(1)+'%');
 }
 let sec=Math.floor(effective);
 if(sec!==lastSyncSec){
  lastSyncSec=sec;
  if($('syncLabel')&&!track.demo&&!track.saved&&lines.length){let off=getOffset(track);$('syncLabel').textContent='Position '+sec+'s'+(off?' ('+formatOffset(off)+')':'')}
 }
}
function advancePlayback(){
 let now=Date.now(),dt=Math.max(0,(now-lastTick)/1000);lastTick=now;
 if(((track.demo||track.saved)&&playing&&!listening)||(!track.demo&&listening&&!track.pending)){
  elapsed+=dt;
  if(track.demo&&elapsed>=30)elapsed=0;
  let activeLines=lyrics[key(track)]?.length?lyrics[key(track)]:(track.lines||[]);
  if(track.saved&&!listening&&elapsed+getOffset(track)+LYRIC_LEAD>(activeLines.at(-1)?.[0]??0)+5){elapsed=0;playing=false;syncWakeLock();if(page==='live'&&$('previewToggle')){$('previewToggle').innerHTML=icon('play');$('previewToggle').setAttribute('aria-pressed','false')}}
  if(!document?.hidden)updateLyrics();
 }
}
let rafId=0;
function scheduleTick(){
 if(typeof requestAnimationFrame!=='function'||rafId||document?.hidden||(!playing&&!listening))return;
 rafId=requestAnimationFrame(()=>{rafId=0;advancePlayback();if((playing||listening)&&!document?.hidden)scheduleTick()});
}
setInterval(()=>{if(document?.hidden||typeof requestAnimationFrame!=='function')advancePlayback()},250);
function modal(title,body,actions=[]){
 let d=$('dialog');$('dialogContent').innerHTML='<div class="dialog-inner"><div class="dialog-head"><h2 class="section-title">'+esc(title)+'</h2><button class="icon-btn" id="closeDialog" aria-label="Close">'+icon('close')+'</button></div>'+body+'<div class="dialog-actions" id="dialogActions"></div></div>';
 $('closeDialog').onclick=()=>d.close();
 for(let [label,fn,primary] of actions){let b=document.createElement('button');b.className=primary?'primary':'soft';b.textContent=label;b.onclick=()=>fn(b);$('dialogActions').appendChild(b)}
 if(!d.open)d.showModal();else $('closeDialog').focus?.();
}
const close=()=>$('dialog').close();
function trackMenu(){modal('Track options','<p class="muted">'+esc(track.title)+' · '+esc(track.artist)+'</p><button class="soft" id="menuLyrics">Add or edit timed lyrics</button><button class="soft" id="menuSave">Save to current session</button><button class="soft" id="menuArtist">Save artist</button><p class="stream-label">Open in music</p>'+streams(track,true));$('menuLyrics').onclick=editLyrics;$('menuSave').onclick=()=>{if(!session){sessionDialog(track);return}let added=addToSession(track);close();toast(added?'Track added to session':'Track is already the latest session song')};$('menuArtist').onclick=()=>{let added=addArtist(track.artist);close();toast(added?'Artist saved':track.artist?'Artist is already saved':'Track has no artist name')}}
function parseTimedLyrics(text){
 let parsed=[];
 for(let raw of text.split('\n')){
  let row=raw.trim();if(!row)continue;
  if(/^\[(ar|ti|al|au|by|offset|re|ve|length):[^\]]*\]$/i.test(row))continue;
  let times=[],rest=row,m;
  while((m=rest.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)$/))){
   if(Number(m[2])>=60)throw Error('Use [mm:ss] before each line, with seconds below 60.');
   times.push(Number(m[1])*60+Number(m[2]));rest=m[3];
  }
  if(!times.length)throw Error('Use [mm:ss] before each line, with seconds below 60.');
  if(rest)for(let t of times)parsed.push([t,rest]);
 }
 return parsed.sort((a,b)=>a[0]-b[0]);
}
function formatLyricTime(t){let ms=Math.round(t*1000),minutes=Math.floor(ms/60000),seconds=(ms%60000)/1000;return String(minutes).padStart(2,'0')+':'+(seconds<10?'0':'')+String(seconds)}
function editLyrics(){
 let existing=(lyrics[key(track)]?.length?lyrics[key(track)]:track.lines)||[];
 let text=existing.map(([t,s])=>'['+formatLyricTime(t)+'] '+s).join('\n');
 modal('Timed lyrics','<p class="muted">Paste lyrics you have permission to use. Add a time like [00:12] before each line.</p><button class="soft" id="fetchLyricsBtn">Fetch synced lyrics online</button><label class="field">Lyrics<textarea id="lyricInput">'+esc(text)+'</textarea></label>',[['Cancel',close],['Save lyrics',()=>{let parsed;try{parsed=parseTimedLyrics($('lyricInput').value)}catch(e){toast(e.message);return}lyrics[key(track)]=parsed.sort((a,b)=>a[0]-b[0]);save('lyrics',lyrics);close();render();toast('Lyrics saved locally')},true]]);
 $('fetchLyricsBtn').onclick=async()=>{
  if(!track.title||!track.artist){toast('Track needs title and artist.');return}
  $('fetchLyricsBtn').disabled=true;$('fetchLyricsBtn').textContent='Searching…';
  try{$('lyricInput').value=await fetchOnlineLyrics(track.title,track.artist);toast('Synced lyrics loaded — review and save')}
  catch(e){toast(e.message||'Could not fetch lyrics')}
  finally{if($('fetchLyricsBtn')){$('fetchLyricsBtn').disabled=false;$('fetchLyricsBtn').textContent='Fetch synced lyrics online'}}
 };
}
function sessionDialog(firstTrack=null){modal('Start concert session','<label class="field">Concert name<input id="sessionName" placeholder="e.g. Friday night concert" maxlength="70"></label><p class="status-note">Your detected tracks will be saved in order on this device.</p>',[['Cancel',close],['Start session',()=>{session={id:Date.now(),name:$('sessionName').value.trim()||'Concert '+new Date().toLocaleDateString(),started:Date.now(),tracks:[]};save('active-session',session);if(firstTrack)addToSession(firstTrack);close();render();toast('Concert session started')},true]])}
function addToSession(t){if(!session)return false;let prev=session.tracks.at(-1);if(prev&&key(prev)===key(t))return false;session.tracks.push({title:t.title,artist:t.artist,album:t.album||'',art:safeArtUrl(t.art),detected:Date.now()});save('active-session',session);return true}
function finishSession(){if(!session)return;recaps.unshift(session);save('recaps',recaps);session=null;save('active-session',null);go('recaps')}
function addArtist(name){name=String(name??'').trim();if(!name||artists.some(a=>String(a).toLowerCase()===name.toLowerCase()))return false;artists.push(name);save('artists',artists);return true}
function recapsPage(){
 $('content').innerHTML=heading('Concert recaps','Your nights, saved in song order.')+(recaps.length?'<div class="list">'+recaps.map((r,i)=>'<button class="list-item glass" data-recap="'+i+'"><img src="'+esc(safeArtUrl(r.tracks?.find(t=>t.art&&t.art!=='/cover.svg'&&t.art!=='./cover.svg')?.art))+'" alt=""><div class="grow" style="text-align:left"><h3>'+esc(r.name)+'</h3><p>'+r.tracks.length+' '+(r.tracks.length===1?'track':'tracks')+' · '+new Date(r.started).toLocaleDateString()+'</p></div>'+icon('list')+'</button>').join('')+'</div>':'<section class="glass empty"><div class="session-icon">'+icon('calendar')+'</div><h2>No recaps yet</h2><p>Start a concert session in Live room to collect your setlist.</p><button class="primary" id="backLive">Go to live room</button></section>');
 if($('backLive'))$('backLive').onclick=()=>go('live');
 document.querySelectorAll('[data-recap]').forEach(b=>b.onclick=()=>recapDetail(+b.dataset.recap));
}
function moveRecapTrack(i,j,dir){
 let r=recaps[i];if(!r)return;
 let k=j+dir;if(j<0||k<0||j>=r.tracks.length||k>=r.tracks.length)return;
 [r.tracks[j],r.tracks[k]]=[r.tracks[k],r.tracks[j]];
 save('recaps',recaps);recapDetail(i);
}
function removeRecapTrack(i,j){
 let r=recaps[i];if(!r||j<0||j>=r.tracks.length)return;
 r.tracks.splice(j,1);save('recaps',recaps);recapDetail(i);
}
function recapDetail(i){
 let r=recaps[i];if(!r){recapsPage();return}
 let choices=[...packs,...setlist];
 let renameForm=renameRecapOpen?'<form class="inline-form" id="renameRecapForm"><input id="recapNameInput" maxlength="70" value="'+esc(r.name)+'"><button class="primary" type="submit">Save</button><button class="soft" type="button" id="cancelRenameRecap">Cancel</button></form>':'';
 let picker=choices.length?'<label class="field">Quick pick from library<select id="recapPick"><option value="">Custom song…</option>'+choices.map((c,idx)=>'<option value="'+idx+'">'+esc(c.title)+' — '+esc(c.artist)+'</option>').join('')+'</select></label>':'';
 let addForm=addRecapOpen?'<div class="inline-panel">'+picker+'<label class="field">Song title<input id="recapSongTitle" maxlength="150"></label><label class="field">Artist<input id="recapSongArtist" maxlength="150"></label><p class="inline-error" id="recapAddErr" role="alert"></p><div class="pack-actions"><button class="primary" id="saveRecapSong">Add song</button><button class="soft" id="cancelRecapSong">Cancel</button></div></div>':'';
 $('content').innerHTML=heading('Concert recap','Your saved setlist.','<button class="soft" id="backRecaps">All recaps</button>')+
 '<section class="glass recap-hero"><p class="eyebrow">Your concert story</p><h2>'+esc(r.name)+'</h2>'+renameForm+'<p class="subtitle">'+r.tracks.length+' tracks · '+new Date(r.started).toLocaleDateString()+'</p><div class="spacer"></div><div class="recap-actions"><button class="primary" id="shareRecap">'+icon('share')+' Export share card</button><button class="soft" id="copyRecap">Copy setlist</button><button class="soft" id="addRecapSong">'+icon('plus')+' Add song</button><button class="soft" id="renameRecap">Rename</button><button class="soft" id="deleteRecap">Delete</button></div>'+addForm+'<p class="inline-error" id="recapHeroErr" role="alert"></p>'+(r.aiSummary?'<p class="status-note">'+esc(r.aiSummary)+'</p>':'')+'</section><div class="list">'+r.tracks.map((t,j)=>editRecapIdx===j?'<div class="inline-panel"><label class="field">Song title<input id="editTrackTitle" maxlength="150" value="'+esc(t.title)+'"></label><label class="field">Artist<input id="editTrackArtist" maxlength="150" value="'+esc(t.artist)+'"></label><p class="inline-error" id="editTrackErr" role="alert"></p><div class="pack-actions"><button class="primary" id="saveTrackEdit">Save</button><button class="soft" id="cancelTrackEdit">Cancel</button></div></div>':'<div class="list-item"><img src="'+esc(safeArtUrl(t.art))+'" alt=""><div class="grow"><h3>'+(j+1)+'. '+esc(t.title)+'</h3><p>'+esc(t.artist)+' · '+new Date(t.detected||r.started).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})+'</p></div><div class="list-item-actions"><button class="soft sync-btn" data-recapedit="'+j+'" aria-label="Edit track">Edit</button><button class="soft sync-btn" data-recapup="'+j+'"'+(j===0?' disabled':'')+' aria-label="Move up">↑</button><button class="soft sync-btn" data-recapdown="'+j+'"'+(j===r.tracks.length-1?' disabled':'')+' aria-label="Move down">↓</button><button class="soft sync-btn" data-recapdel="'+j+'" aria-label="Remove track">✕</button><a class="icon-btn" target="_blank" rel="noopener" href="https://open.spotify.com/search/'+encodeURIComponent(t.title+' '+t.artist)+'" aria-label="Open in Spotify">'+icon('external')+'</a></div></div>').join('')+'</div>';
 $('backRecaps').onclick=()=>{renameRecapOpen=false;addRecapOpen=false;editRecapIdx=-1;recapsPage()};
 $('shareRecap').onclick=()=>shareCard(r);
 $('copyRecap').onclick=async()=>{try{await navigator.clipboard?.writeText(formatSetlistText(r));$('copyRecap').textContent='Copied ✓';setTimeout(()=>{if($('copyRecap'))$('copyRecap').textContent='Copy setlist'},1500)}catch{}};
 $('renameRecap').onclick=()=>{renameRecapOpen=!renameRecapOpen;recapDetail(i)};
 if($('renameRecapForm'))$('renameRecapForm').onsubmit=e=>{e.preventDefault();let v=$('recapNameInput').value.trim();if(!v)return;r.name=v;save('recaps',recaps);renameRecapOpen=false;recapDetail(i)};
 if($('cancelRenameRecap'))$('cancelRenameRecap').onclick=()=>{renameRecapOpen=false;recapDetail(i)};
 $('addRecapSong').onclick=()=>{addRecapOpen=!addRecapOpen;recapDetail(i)};
 if($('recapPick'))$('recapPick').onchange=e=>{let c=choices[+e.target.value];if(c){$('recapSongTitle').value=c.title;$('recapSongArtist').value=c.artist}};
 if($('cancelRecapSong'))$('cancelRecapSong').onclick=()=>{addRecapOpen=false;recapDetail(i)};
 if($('saveRecapSong'))$('saveRecapSong').onclick=()=>{let title=$('recapSongTitle').value.trim(),artist=$('recapSongArtist').value.trim();if(!title||!artist){$('recapAddErr').textContent='Enter a title and artist.';return}r.tracks.push({title,artist,album:'Concert recap',art:'./cover.svg',detected:Date.now()});save('recaps',recaps);addRecapOpen=false;recapDetail(i)};
 bindConfirm($('deleteRecap'),'Delete',()=>{recaps.splice(i,1);save('recaps',recaps);recapsPage()});
 document.querySelectorAll('[data-recapedit]').forEach(b=>b.onclick=()=>{editRecapIdx=+b.dataset.recapedit;recapDetail(i)});
 if($('cancelTrackEdit'))$('cancelTrackEdit').onclick=()=>{editRecapIdx=-1;recapDetail(i)};
 if($('saveTrackEdit'))$('saveTrackEdit').onclick=()=>{let t=r.tracks[editRecapIdx];if(!t)return;let title=$('editTrackTitle').value.trim(),artist=$('editTrackArtist').value.trim();if(!title||!artist){$('editTrackErr').textContent='Enter a title and artist.';return}t.title=title;t.artist=artist;save('recaps',recaps);editRecapIdx=-1;recapDetail(i)};
 document.querySelectorAll('[data-recapup]').forEach(b=>b.onclick=()=>moveRecapTrack(i,+b.dataset.recapup,-1));
 document.querySelectorAll('[data-recapdown]').forEach(b=>b.onclick=()=>moveRecapTrack(i,+b.dataset.recapdown,1));
 document.querySelectorAll('[data-recapdel]').forEach(b=>b.onclick=()=>removeRecapTrack(i,+b.dataset.recapdel));
 if(hasLlm()&&r.tracks.length){
  $('addRecapSong').insertAdjacentHTML('afterend','<button class="soft" id="aiRecap">Write AI recap</button>');
  $('aiRecap').onclick=async()=>{
   let btn=$('aiRecap');btn.disabled=true;btn.textContent='Generating…';$('recapHeroErr').textContent='';
   try{
    let headers={'content-type':'application/json'};
    if(byok.llmProvider==='OpenRouter'&&byok.llmKey)headers['x-openrouter-key']=byok.llmKey;
    else if(byok.llmProvider==='Gemini'&&byok.llmKey)headers['x-gemini-key']=byok.llmKey;
    if(isStaticHost()&&byok.llmKey){
     let prompt='Write a short, warm 2-sentence concert recap for this setlist: '+r.tracks.map(t=>t.title+' by '+t.artist).join(', ');
     if(byok.llmProvider==='Gemini'){
      let gRes=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key='+encodeURIComponent(byok.llmKey),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:prompt}]}]})});
      let gData=await readJsonSafe(gRes);
      if(!gRes.ok){apiKeyModal('AI API key failed',gData?.error?.message||'Check your Gemini key in Settings.');throw Error(gData?.error?.message||'Could not generate recap.')}
      r.aiSummary=gData?.candidates?.[0]?.content?.parts?.[0]?.text?.trim()||'';save('recaps',recaps);recapDetail(i);return;
     }
     if(byok.llmProvider==='OpenRouter'){
      let oRes=await fetch('https://openrouter.ai/api/v1/chat/completions',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+byok.llmKey},body:JSON.stringify({model:'openrouter/free',messages:[{role:'user',content:prompt}]})});
      let oData=await readJsonSafe(oRes);
      if(!oRes.ok){apiKeyModal('AI API key failed',oData?.error?.message||'Check your OpenRouter key in Settings.');throw Error(oData?.error?.message||'Could not generate recap.')}
      r.aiSummary=oData?.choices?.[0]?.message?.content?.trim()||'';save('recaps',recaps);recapDetail(i);return;
     }
    }
    let response=await fetch(api('/api/recap-summary'),{method:'POST',headers,body:JSON.stringify({tracks:r.tracks.map(({title,artist})=>({title,artist}))})});
    let data=await readJsonSafe(response);
    if(!response.ok){
     if(response.status===401||response.status===403||response.status===503||/key|token|quota|auth/i.test(data?.error||''))apiKeyModal('AI API key failed',data?.error||'Check your OpenRouter or Gemini key in Settings.');
     throw Error(data?.error||'Could not generate recap.');
    }
    r.aiSummary=data?.summary||'';save('recaps',recaps);recapDetail(i);
   }catch(e){if($('aiRecap')){$('aiRecap').disabled=false;$('aiRecap').textContent='Write AI recap'}if($('recapHeroErr'))$('recapHeroErr').textContent=e.message}
  };
 }
}
function fitText(x,text,maxW){
 if(x.measureText(text).width<=maxW)return text;
 let s=text;while(s.length>1&&x.measureText(s+'…').width>maxW)s=s.slice(0,-1);return s+'…';
}
function shareCard(r){
 let twoCol=r.tracks.length>12,rows=twoCol?Math.ceil(r.tracks.length/2):r.tracks.length;
 let c=document.createElement('canvas');c.width=1080;c.height=Math.max(1080,440+rows*64);
 let x=c.getContext('2d'),g=x.createLinearGradient(0,0,1080,c.height);
 g.addColorStop(0,'#874878');g.addColorStop(.4,'#41295e');g.addColorStop(1,'#151126');x.fillStyle=g;x.fillRect(0,0,c.width,c.height);
 x.save();x.globalAlpha=.45;for(let i=0;i<18;i++){x.beginPath();x.arc(1010,65,40+i*16,0,Math.PI*2);x.strokeStyle='#ffabd8';x.lineWidth=2;x.stroke()}x.restore();
 x.fillStyle='#f7a8d1';x.font='bold 30px sans-serif';x.fillText('L I V E L I N E S',70,85);
 x.fillStyle='#fff1fa';x.font='bold 52px sans-serif';x.fillText(fitText(x,r.name,940),70,175);
 x.font='30px sans-serif';x.fillStyle='#e0c9e8';x.fillText(new Date(r.started).toLocaleDateString()+'  ·  '+r.tracks.length+' tracks',70,232);
 x.fillStyle='#ffffff33';x.fillRect(70,268,940,2);
 r.tracks.forEach((t,i)=>{
  let col=twoCol&&i>=rows?1:0,row=twoCol&&i>=rows?i-rows:i;
  let x0=col?560:70,maxW=col?385:845,y=325+row*64;
  x.fillStyle='#f3a4cd';x.font='bold 24px sans-serif';x.fillText(String(i+1).padStart(2,'0'),x0,y);
  x.fillStyle='#fff2fa';x.font='bold 26px sans-serif';x.fillText(fitText(x,t.title+' — '+t.artist,maxW),x0+56,y);
 });
 x.fillStyle='#f3a4cd';x.font='24px sans-serif';x.fillText('A night to remember  •  LiveLines',70,c.height-45);
 c.toBlob(async blob=>{
  if(!blob)return;
  if(window.Capacitor?.isNativePlatform?.()){
   try{
    let fs=window.Capacitor.registerPlugin('Filesystem'),share=window.Capacitor.registerPlugin('Share');
    let data=await new Promise((resolve,reject)=>{let reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob)});
    let file=await fs.writeFile({path:'livelines-concert.png',data,directory:'CACHE'});
    await share.share({title:r.name,files:[file.uri],dialogTitle:'Share concert recap'});
   }catch(e){toast('Sharing was cancelled or unavailable.')}return;
  }
  let fname='livelines-'+(r.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,32)||'concert')+'.png';
  if(navigator.canShare&&typeof File!=='undefined'){
   try{let f=new File([blob],fname,{type:'image/png'});if(navigator.canShare({files:[f]})){await navigator.share({title:r.name,files:[f]});return}}catch(e){if(e?.name==='AbortError')return}
  }
  let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=fname;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);toast('Share card downloaded');
 },'image/png');
}

function render(){nav();if(page==='live')live();else if(page==='recaps')recapsPage();else if(page==='artists')artistsPage();else settingsPage()}
async function startListening(){
 if(starting||listening)return;
 if(!navigator.mediaDevices?.getUserMedia){stageNote='Microphone needs localhost or HTTPS.';if(page==='live')render();return}
 starting=true;stageNote='';apiKeyErrorShown=false;
 try{
  try{
   stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
  }catch(err){
   if(err&&(err.name==='OverconstrainedError'||err.name==='ConstraintNotSatisfiedError'||err.name==='NotReadableError')){
    stream=await navigator.mediaDevices.getUserMedia({audio:true});
   }else throw err;
  }
 prefs.consented=true;save('prefs',prefs);ctx=new AudioContext();await ctx.resume();let source=ctx.createMediaStreamSource(stream);
 // Capture short samples for recognition while keeping microphone audio out of speakers.
 let proc=ctx.createScriptProcessor(4096,1,1), silent=ctx.createGain();silent.gain.value=0;source.connect(proc);proc.connect(silent);silent.connect(ctx.destination);procNode=proc;
 let chunks=[],count=0,seconds=localRefs.length?3:4;listening=true;generation++;let current=generation;
 syncWakeLock();
 proc.onaudioprocess=e=>{if(!listening||generation!==current)return;let input=e.inputBuffer.getChannelData(0),sum=0;for(let v of input)sum+=v*v;let rms=Math.min(100,Math.sqrt(sum/input.length)*500);document.documentElement?.style?.setProperty('--mic-rms',(rms/100).toFixed(3));let meter=$('inputLevel');if(meter)meter.style.width=rms+'%';let bars=$('micBars');if(bars)bars.dataset.level=rms>25?'3':rms>8?'2':'1';if(!localRefs.length&&(!hasRemoteRecog()||!navigator.onLine))return;let data=new Float32Array(input);chunks.push(data);count+=data.length;let winSec=(localRefs.length||(!track.pending&&!track.idle&&!track.saved))?3:seconds;if(count>=ctx.sampleRate*winSec){let all=new Float32Array(count),pos=0,peak=0;for(let a of chunks){all.set(a,pos);pos+=a.length}for(let i=0;i<all.length;i+=64){let av=Math.abs(all[i]);if(av>peak)peak=av}chunks=[];count=0;if(peak<0.002)return;let sampleAt=Date.now();if(!busy)processSample(all,ctx.sampleRate,current,sampleAt)}};
 previousTrack=track;playing=false;track={title:'Listening for music',artist:'Waiting for a match',album:'Live session',lines:[],pending:true};elapsed=0;lastTick=Date.now();page='live';render();
 }catch(e){stageNote=window.Capacitor?.isNativePlatform?.()?'Microphone access was denied. Allow Microphone in App Settings and tap Start listening.':'Microphone access was unavailable. Check browser permissions.';stopListening(false)}finally{starting=false}
}
function stopListening(){listening=false;busy=false;generation++;document.documentElement?.style?.setProperty('--mic-rms','0');if(procNode){try{procNode.disconnect()}catch{}procNode=null}if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;if(ctx)ctx.close().catch(()=>{});ctx=null;candidate='';hits=0;matchHint='';syncWakeLock();if(track.pending){track=previousTrack||idleTrack;playing=false;elapsed=0;lastTick=Date.now()}if(page==='live')render()}
function wav(samples,rate){
 let target=16000,ratio=rate/target,len=Math.floor(samples.length/ratio),buf=new ArrayBuffer(44+len*2),v=new DataView(buf);
 const str=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
 str(0,'RIFF');v.setUint32(4,36+len*2,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,target,true);v.setUint32(28,target*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,len*2,true);
 for(let i=0;i<len;i++){let s=Math.max(-1,Math.min(1,samples[Math.floor(i*ratio)]));v.setInt16(44+i*2,s<0?s*32768:s*32767,true)}return new Blob([buf],{type:'audio/wav'});
}
// Convert a provider position in the captured clip to the position at capture end.
function acrPositionAtEnd(m, duration=0){
 if(!m)return null;
 let end=Number.isFinite(duration)?Math.max(0,duration):0;
 if(Number.isFinite(m.db_end_time_offset_ms)&&Number.isFinite(m.sample_end_time_offset_ms)){
  return Math.max(0,m.db_end_time_offset_ms/1000+end-m.sample_end_time_offset_ms/1000);
 }
 if(Number.isFinite(m.db_begin_time_offset_ms)&&Number.isFinite(m.sample_begin_time_offset_ms)){
  return Math.max(0,m.db_begin_time_offset_ms/1000+end-m.sample_begin_time_offset_ms/1000);
 }
 return Number.isFinite(m.play_offset_ms)?Math.max(0,m.play_offset_ms/1000):null;
}
function auddPositionAtEnd(timecode,duration=0){
 if(typeof timecode!=='string')return null;
 let parts=timecode.trim().split(':');
 if(parts.length<2||parts.length>3||parts.some(p=>!/^\d+(?:\.\d+)?$/.test(p)))return null;
 let seconds=parts.reduce((n,p)=>n*60+Number(p),0);
 return Number.isFinite(seconds)?seconds+Math.max(0,duration||0):null;
}
async function processSample(samples,rate,gen,sampleAt=Date.now()){
 busy=true;
 try{
  if(localRefs.length&&typeof LocalCatalog!=='undefined'&&typeof LiveFingerprint!=='undefined'){
   let found=LocalCatalog.matchSample?await LocalCatalog.matchSample(samples.slice(),rate):LiveFingerprint.match(await LocalCatalog.analyze(samples.slice(),rate),localRefs);
   if(!listening||gen!==generation)return;
   let ref=found&&localRefs.find(r=>r.id===found.id);
   if(ref){acceptMatch({...ref,score:Number.isFinite(found.score)?found.score:95,position:Math.max(0,found.offset+samples.length/rate),local:true},sampleAt);return}
  }
  if(hasRemoteRecog()&&navigator.onLine&&(!localRefs.length||prefs.cloudFallback)){await recognize(wav(samples,rate),gen,sampleAt,samples.length/rate);return}
  candidate='';hits=0;matchHint='unsure';updateSyncUI();
 }catch(e){if(listening&&gen===generation){matchHint='unsure';updateSyncUI()}}
 finally{busy=false}
}
function acceptMatch(m,sampleAt=Date.now()){
 let minScore=artists.length?(matchesPreferredArtist(m?.artist)?70:92):55;
 if(!m||!m.title||!Number.isFinite(Number(m.score))||Number(m.score)<minScore){candidate='';hits=0;matchHint='unsure';updateSyncUI();return}
 let k=key(m),alreadyLocked=key(track)===k&&!track.pending;
 hits=candidate===k?hits+1:(alreadyLocked?2:1);candidate=k;
 if(!alreadyLocked&&hits===1){matchHint='checking';if(track.pending){track.artist='Confirming: '+m.title;if(page==='live')updateSyncUI()}else updateSyncUI();return}
 matchHint='';
 let latency=sampleAt?Math.max(0,(Date.now()-sampleAt)/1000):0;
 let hasPos=m.position!==null&&m.position!==undefined&&Number.isFinite(Number(m.position));
 if(hits>=2&&key(track)!==k){
  if(!session){session={id:Date.now(),name:m.artist+' · '+new Date().toLocaleDateString(),started:Date.now(),tracks:[]}}
  setlistIndex=setlist.findIndex(s=>key(s)===k);
  let savedArt=packs.find(p=>key(p)===k)?.art;
  track={title:m.title,artist:m.artist,album:m.album,duration:Number.isFinite(Number(m.duration))?Number(m.duration):0,art:safeArtUrl(savedArt),lines:m.lines||[]};
  elapsed=hasPos?Math.max(0,Number(m.position)+latency):0;lastTick=Date.now();addToSession(track);
  if(navigator.userActivation?.hasBeenActive)try{navigator.vibrate?.(40)}catch{}
  updateMediaSession(track);
  if(!m.local||track.art==='./cover.svg')loadArtwork(track);
  if(!lyrics[k]?.length&&!track.lines?.length)loadLyrics(track);
  if(page==='live')render();
 }else if(alreadyLocked&&hasPos){
  let targetPos=Math.max(0,Number(m.position)+latency),drift=targetPos-elapsed,abs=Math.abs(drift);
  if(abs>1.2)elapsed=targetPos;
  else if(abs>0.15)elapsed+=drift*0.75;
  lastTick=Date.now();updateLyrics();
 }
 if(hits>=2&&session&&key(track)===k)addToSession(track);
 updateSyncUI();
}
async function recognize(blob,gen,sampleAt=Date.now(),sampleDuration=0){
 busy=true;try{
  let headers={};
  if(byok.provider==='audd'&&byok.auddToken)headers['x-audd-token']=byok.auddToken;
  else if(byok.provider==='acr'&&byok.acrHost&&byok.acrKey&&byok.acrSecret){headers['x-acr-host']=byok.acrHost;headers['x-acr-key']=byok.acrKey;headers['x-acr-secret']=byok.acrSecret}
  else if(byok.llmProvider==='Gemini'&&byok.llmKey)headers['x-gemini-key']=byok.llmKey;
  if(artists.length)headers['x-preferred-artists']=artists.slice(0,12).join(',');
  if(isStaticHost()&&byok.provider==='acr'&&byok.acrHost&&byok.acrKey&&byok.acrSecret){
   let ab=blob&&typeof blob.arrayBuffer==='function'?await blob.arrayBuffer():blob;
   let ts=String(Math.floor(Date.now()/1000)),enc=new TextEncoder();
   let ck=await crypto.subtle.importKey('raw',enc.encode(byok.acrSecret),{name:'HMAC',hash:'SHA-1'},false,['sign']);
   let sigBuf=await crypto.subtle.sign('HMAC',ck,enc.encode(['POST','/v1/identify',byok.acrKey,'audio','1',ts].join('\n')));
   let sign=btoa(String.fromCharCode(...new Uint8Array(sigBuf)));
   let form=new FormData();
   for(let [k,v] of Object.entries({access_key:byok.acrKey,data_type:'audio',signature_version:'1',signature:sign,timestamp:ts,sample_bytes:String(ab.byteLength)}))form.append(k,v);
   form.append('sample',new Blob([ab],{type:'audio/wav'}),'sample.wav');
   let ar=await fetch('https://'+byok.acrHost+'/v1/identify',{method:'POST',body:form}),ad=await readJsonSafe(ar);
   if(!listening||gen!==generation)return;
   if(ar.status===401||ar.status===403||[3001,3002,3003,3014,3015].includes(ad?.status?.code)){stopListening();apiKeyModal('ACRCloud key error',ad?.status?.msg||'Check your ACRCloud Host, Access Key, and Secret.');return}
   if(!ar.ok||!ad||(ad.status?.code!==0&&ad.status?.code!==1001)){candidate='';hits=0;matchHint='unsure';if(page==='live')updateSyncUI();return}
   let cands=ad.metadata?.music||[];
   let entry=(artists.length&&cands.find(c=>matchesPreferredArtist((c?.result||c).artists?.map(a=>a.name).join(', ')||'')))||cands[0];
   let m=entry?.result||entry;
   if(m&&m.title)acceptMatch({title:m.title,artist:m.artists?.map(a=>a.name).join(', ')||'Unknown artist',album:m.album?.name||'',duration:Number.isFinite(m.duration_ms)?m.duration_ms/1000:0,score:m.score??90,position:acrPositionAtEnd(m,sampleDuration)},sampleAt);
   else{candidate='';hits=0;matchHint='unsure';if(page==='live')updateSyncUI()}
   return;
  }
  if(isStaticHost()&&byok.provider==='audd'&&byok.auddToken){
   let fd=new FormData();fd.append('api_token',byok.auddToken);fd.append('file',blob instanceof Blob?blob:new Blob([blob],{type:'audio/wav'}),'clip.wav');
   let ar=await fetch('https://api.audd.io/',{method:'POST',body:fd}),ad=await readJsonSafe(ar);
   if(!listening||gen!==generation)return;
   if(ar.status===401||ar.status===403||[900,901].includes(ad?.error?.error_code)){let msg=ad?.error?.error_message||'AudD token error';stopListening();apiKeyModal('Recognition API key failed',msg);return}
   if(!ar.ok||!ad||ad.status==='error'){candidate='';hits=0;matchHint='unsure';if(page==='live')updateSyncUI();return}
   let res=ad.result;
   if(res&&res.title)acceptMatch({title:res.title,artist:res.artist||'',album:res.album||'',score:95,position:auddPositionAtEnd(res.timecode,sampleDuration)},sampleAt);
   else{candidate='';hits=0;matchHint='unsure';if(page==='live')updateSyncUI()}
   return;
  }
  if(isStaticHost()&&byok.llmProvider==='Gemini'&&byok.llmKey){
   let ab=blob&&typeof blob.arrayBuffer==='function'?await blob.arrayBuffer():blob;
   let bytes=new Uint8Array(ab),bin='';for(let i=0;i<bytes.length;i+=8192)bin+=String.fromCharCode(...bytes.subarray(i,i+8192));
   let prompt='Identify the song in this short audio clip. Return ONLY valid JSON: {"title":"...","artist":"...","album":"..."} or {"title":""} if unknown.';
   let gr=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key='+encodeURIComponent(byok.llmKey),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:prompt},{inline_data:{mime_type:'audio/wav',data:btoa(bin)}}]}]})});
   let gd=await readJsonSafe(gr);
   if(!listening||gen!==generation)return;
   if(gr.status===401||gr.status===403||(gr.status===400&&/key|auth|api/i.test(gd?.error?.message||''))){stopListening();apiKeyModal('Recognition API key failed',gd?.error?.message||'Gemini key error');return}
   if(!gr.ok){candidate='';hits=0;matchHint='unsure';if(page==='live')updateSyncUI();return}
   let raw=gd?.candidates?.[0]?.content?.parts?.[0]?.text||'';
   let m=raw.match(/\{[\s\S]*\}/),parsed=null;try{parsed=m?JSON.parse(m[0]):null}catch{}
   if(parsed?.title)acceptMatch({title:parsed.title,artist:parsed.artist||'',album:parsed.album||'',score:88},sampleAt);
   else{candidate='';hits=0;matchHint='unsure';if(page==='live')updateSyncUI()}
   return;
  }
  let body=blob&&typeof blob.arrayBuffer==='function'?await blob.arrayBuffer():blob;
  let r=await fetch(api('/api/recognize'),{method:'POST',headers,body}),data=await readJsonSafe(r);
  if(!listening||gen!==generation)return;
  if(!r.ok){
   let err=data?.error||'Recognition unavailable';
   if(r.status===401||r.status===403||/token|key|authorization|subscription|trial|credential/i.test(err)){
    stopListening();
    apiKeyModal('Recognition API key failed',err);
    return;
   }
   throw Error(err);
  }
  if(!listening||gen!==generation)return;
  let match=data.match;
  if(match?.acrTiming)match={...match,position:acrPositionAtEnd(match.acrTiming,sampleDuration)};
  else if(match?.auddTimecode)match={...match,position:auddPositionAtEnd(match.auddTimecode,sampleDuration)};
  acceptMatch(match,sampleAt);
 }catch(e){if(listening&&gen===generation){matchHint='unsure';updateSyncUI()}}finally{busy=false}
}
function online(){let el=$('connection');el.innerHTML='<i></i> '+(navigator.onLine?'Online':'Offline')}
window.addEventListener('online',online);window.addEventListener('offline',online);
window.addEventListener('beforeunload',()=>{if(stream)stream.getTracks().forEach(t=>t.stop())});
let initial=location.hash.slice(1);if(navItems.some(x=>x[0]===initial))page=initial;
online();render();
if('serviceWorker' in navigator&&!window.Capacitor?.isNativePlatform?.())navigator.serviceWorker.register('./sw.js').catch(()=>{});
document.addEventListener?.('visibilitychange',()=>{if(!document.hidden){if(listening||playing)syncWakeLock();advancePlayback();scheduleTick()}});
document.addEventListener?.('keydown',e=>{
 if(page!=='live'||/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName||''))return;
 resetControlsIdle();
 if(e.key==='Escape'&&concertMode){toggleConcertMode(false);return}
 if(e.key==='f'||e.key==='F'){toggleConcertMode();return}
 if(e.key===' '&&$('previewToggle')){e.preventDefault();$('previewToggle').click();return}
 if(e.key==='ArrowLeft'&&setlistIndex>0)playSetlistAt(setlistIndex-1,true);
 else if(e.key==='ArrowRight'&&setlist.length&&setlistIndex<setlist.length-1)playSetlistAt(setlistIndex<0?0:setlistIndex+1,true);
 else if(e.key==='ArrowUp'){e.preventDefault();nudgeOffset(0.5)}
 else if(e.key==='ArrowDown'){e.preventDefault();nudgeOffset(-0.5)}
});
async function loadLyrics(t){
 if(!t?.title||!t?.artist||!navigator.onLine)return;
 let k=key(t);
 if(lyrics[k]?.length||t.lines?.length||lyricsFetched.has(k))return;
 lyricsFetched.add(k);
 try{
  let raw=await fetchOnlineLyrics(t.title,t.artist,t.duration||0);
  let parsed=parseTimedLyrics(raw);
  if(parsed.length){
   lyrics[k]=parsed;save('lyrics',lyrics);
   if(page==='live'&&key(track)===k)live();
  }
 }catch(e){if(e?.message!=='No synced lyrics found for this track.')lyricsFetched.delete(k)}
}
async function loadArtwork(t){
 try{
  let artUrl=null;
  if(hasApiServer||prefs.apiBase||shouldProbeApi()){
   try{const r=await fetch(api('/api/artwork?q='+encodeURIComponent(t.title+' '+t.artist)));if(r.ok){const d=await readJsonSafe(r);artUrl=d?.art}}catch{}
  }
  if(!artUrl&&!hasApiServer&&!prefs.apiBase){
   const r=await fetch('https://itunes.apple.com/search?term='+encodeURIComponent(t.title+' '+t.artist)+'&entity=song&limit=1');
   if(r.ok){const d=await readJsonSafe(r);artUrl=d?.results?.[0]?.artworkUrl100?.replace('100x100bb','600x600bb')||null}
  }
  let art=safeHttpsUrl(artUrl);
  if(art){
   t.art=art;
   let k=key(t),changed=false;
   packs.forEach(p=>{if(key(p)===k&&p.art!==art){p.art=art;changed=true}});
   if(changed)save('packs',packs);
   if(page==='live'&&key(track)===k){
    document.querySelectorAll('.mini-cover,.stage-art img').forEach(img=>img.src=art);
    let glow=$('stageArtGlow');if(glow)glow.style.setProperty('--stage-art','url('+art+')');
   }
  }
 }catch{}
}
async function predictSetlistFor(artist){
 if(!artist)return 0;
 let songs=[];
 if(isStaticHost()&&byok.llmKey){
  let prompt='List the 10 most likely live concert setlist song titles for '+artist+'. Return ONLY a JSON array of song title strings.';
  let raw='';
  if(byok.llmProvider==='Gemini'){
   let r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key='+encodeURIComponent(byok.llmKey),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:prompt}]}]})});
   let d=await readJsonSafe(r);if(!r.ok)throw Error(d?.error?.message||'Could not predict setlist.');
   raw=d?.candidates?.[0]?.content?.parts?.[0]?.text||'';
  }else if(byok.llmProvider==='OpenRouter'){
   let r=await fetch('https://openrouter.ai/api/v1/chat/completions',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+byok.llmKey},body:JSON.stringify({model:'openrouter/free',messages:[{role:'user',content:prompt}]})});
   let d=await readJsonSafe(r);if(!r.ok)throw Error(d?.error?.message||'Could not predict setlist.');
   raw=d?.choices?.[0]?.message?.content||'';
  }
  let m=raw.match(/\[[\s\S]*\]/);songs=m?JSON.parse(m[0]):[];
 }else{
  let headers={'content-type':'application/json'};
  if(byok.llmProvider==='Gemini'&&byok.llmKey)headers['x-gemini-key']=byok.llmKey;
  else if(byok.llmProvider==='OpenRouter'&&byok.llmKey)headers['x-openrouter-key']=byok.llmKey;
  let r=await fetch(api('/api/predict-setlist'),{method:'POST',headers,body:JSON.stringify({artist})});
  let d=await readJsonSafe(r);
  if(!r.ok)throw Error(d?.error||'Could not predict setlist.');
  songs=d?.songs||[];
 }
 let added=0;
 for(let title of songs){if(typeof title==='string'&&title.trim()&&!setlist.some(s=>key(s)===key({title:title.trim(),artist}))){addToSetlist({title:title.trim(),artist});added++}}
 return added;
}
function artistsPage(){
 let addSongPanel=addSongOpen?'<div class="inline-panel"><label class="field">Song title<input id="packTitle" maxlength="150"></label><label class="field">Artist<input id="packArtist" maxlength="150"></label><button class="soft" id="fetchPackLyrics">Fetch synced lyrics online</button><label class="field">Timed lyrics you can use<textarea id="packLines" placeholder="[00:12] Your lyric line"></textarea></label><p class="inline-error" id="addSongErr" role="alert"></p><div class="pack-actions"><button class="primary" id="savePackBtn">Save song</button><button class="soft" id="cancelAddPack">Cancel</button></div></div>':'';
 let importAudioPanel=importAudioOpen?'<div class="inline-panel"><label class="field">Song title<input id="refTitle" maxlength="150"></label><label class="field">Artist<input id="refArtist" maxlength="150"></label><label class="field">Audio file<input id="refFile" type="file" accept="audio/*"></label><label class="field">Timed lyrics you can use<textarea id="refLines" placeholder="[00:12] Your lyric line"></textarea></label><p class="status-note" id="importStatus">Choose a file between 5 seconds and 20 minutes.</p><div class="pack-actions"><button class="primary" id="importAudioSubmit">Import reference</button><button class="soft" id="cancelImportAudio">Cancel</button></div></div>':'';
 $('content').innerHTML=heading('Artist library','Keep songs and timed lyrics available on this device.','<div class="pack-actions"><button class="primary" id="addPack">'+icon('plus')+' Add song</button><button class="soft" id="exportPackBtn">Export pack</button><button class="soft" id="importPackBtn">Import pack</button><input id="packFile" type="file" accept=".json,application/json" hidden></div>')+
 addSongPanel+'<p class="inline-error" id="packErr" role="alert"></p>'+
 (packs.length?'<div class="list">'+packs.map((t,i)=>'<div class="list-item"><img src="'+esc(safeArtUrl(t.art))+'" alt=""><div class="grow"><h3>'+esc(t.title)+'</h3><p>'+esc(t.artist)+' · '+(lyrics[key(t)]?.length||0)+' lyric lines</p></div><div class="list-item-actions"><button class="soft" data-openpack="'+i+'">Open</button><button class="soft" data-setlistpack="'+i+'">+ Setlist</button><button class="soft" data-deletepack="'+i+'">Remove</button></div></div>').join('')+'</div>':'<section class="glass empty"><div class="session-icon">'+icon('music')+'</div><h2>No songs saved</h2><p>Add a song and authorized timed lyrics to use them offline. Recognition of new audio still needs a connection.</p></section>')+
 '<div class="spacer"></div><section class="glass form-panel"><div class="setlist-panel-head"><h2 class="section-title">Concert setlist</h2>'+(setlist.length?'<div class="setlist-nav"><button class="primary" id="playSetlist">'+icon('play')+' Open in Live Room</button><button class="soft" id="clearSetlist">Clear</button></div>':'')+'</div>'+(setlist.length?setlist.map((s,i)=>'<div class="artist-entry"><span>'+(i+1)+'. '+esc(s.title)+' · '+esc(s.artist)+'</span><div class="setlist-nav"><button class="soft sync-btn" data-moveup="'+i+'"'+(i===0?' disabled':'')+' aria-label="Move up">↑</button><button class="soft sync-btn" data-movedown="'+i+'"'+(i===setlist.length-1?' disabled':'')+' aria-label="Move down">↓</button><button class="soft" data-removeset="'+i+'">Remove</button></div></div>').join(''):'<p>Arrange expected concert songs from your saved songs or audio references for one-tap switching in Live Room.</p>')+'</section>'+
 '<div class="spacer"></div><section class="glass form-panel"><h2 class="section-title">Preferred artists</h2><p class="status-note">Saved artists are prioritized during song recognition to reduce wrong matches.</p>'+(artists.length?artists.map((a,i)=>'<div class="artist-entry"><span>'+esc(a)+'</span><div class="setlist-nav">'+(hasLlm()?'<button class="soft" data-predictartist="'+i+'">Predict setlist</button>':'')+'<button class="soft" data-removeartist="'+i+'">Remove</button></div></div>').join(''):'<p>Save artists you follow or tap a popular artist below.</p>')+'<form class="inline-form" id="addArtistForm"><input id="artistName" maxlength="100" placeholder="Type artist name for suggestions…"><button class="soft" type="submit">Add artist</button></form><div class="artist-chips" id="artistSuggestions"></div><div class="artist-chips" id="popularArtists">'+POPULAR_ARTISTS.filter(p=>!artists.some(a=>String(a).toLowerCase()===p.toLowerCase())).map(p=>'<button type="button" class="setlist-chip" data-popartist="'+esc(p)+'">+ '+esc(p)+'</button>').join('')+'</div></section>';
 $('content').insertAdjacentHTML('beforeend','<div class="spacer"></div><section class="glass form-panel"><h2 class="section-title">Audio references</h2><p>Import a song file you own for on-device recognition. Audio stays on this device during analysis. Only its fingerprints and details are saved.</p><button class="primary" id="importAudio">'+(importAudioOpen?'Hide importer':'Import audio reference')+'</button>'+importAudioPanel+localRefs.map((r,i)=>'<div class="artist-entry"><span>'+esc(r.title)+' · '+esc(r.artist)+'</span><div class="setlist-nav"><button class="soft" data-openref="'+i+'">Open</button><button class="soft" data-setlistref="'+i+'">+ Setlist</button><button class="soft" data-removeref="'+i+'">Remove</button></div></div>').join('')+'</section>');
 $('importAudio').onclick=()=>{importAudioOpen=!importAudioOpen;artistsPage()};
 if($('cancelImportAudio'))$('cancelImportAudio').onclick=()=>{importAudioOpen=false;artistsPage()};
 if($('importAudioSubmit'))$('importAudioSubmit').onclick=async()=>{
  let btn=$('importAudioSubmit'),title=$('refTitle').value.trim(),artist=$('refArtist').value.trim(),file=$('refFile').files[0];
  if(!title||!artist||!file){$('importStatus').textContent='Enter a title, artist and audio file.';return}
  let lines;try{lines=parseTimedLyrics($('refLines').value)}catch(e){$('importStatus').textContent=e.message;return}
  btn.disabled=true;$('importStatus').textContent='Analyzing audio on this device…';
  try{await LocalCatalog.importFile(file,{id:key({title,artist}),title,artist,album:'Audio reference',lines});apiKeyErrorShown=false;importAudioOpen=false;await refreshLocalRefs();render()}
  catch(e){btn.disabled=false;if($('importStatus'))$('importStatus').textContent=e.message||'Import failed.'}
 };
 document.querySelectorAll('[data-openref]').forEach(b=>b.onclick=()=>{let r=localRefs[+b.dataset.openref];if(!r)return;setlistIndex=-1;track={title:r.title,artist:r.artist,album:r.album,lines:r.lines,saved:true};elapsed=0;playing=false;lastTick=Date.now();if(navigator.onLine)loadArtwork(track);go('live')});
 document.querySelectorAll('[data-setlistref]').forEach(b=>b.onclick=()=>{let r=localRefs[+b.dataset.setlistref];if(!r)return;addToSetlist(r);render()});
 document.querySelectorAll('[data-removeref]').forEach(b=>bindConfirm(b,'Remove',async()=>{let r=localRefs[+b.dataset.removeref];if(!r)return;try{await LocalCatalog.remove(r.id);await refreshLocalRefs();render()}catch(e){$('packErr').textContent=e.message}}));
 $('exportPackBtn').onclick=()=>{if(!packs.length&&!setlist.length&&!artists.length){$('packErr').textContent='Add at least one song or artist first.';return}exportPack()};
 $('importPackBtn').onclick=()=>$('packFile').click();
 $('packFile').onchange=async()=>{
  let file=$('packFile').files[0];if(!file)return;
  try{let data=JSON.parse(await file.text());importPackData(data);render()}
  catch(e){$('packErr').textContent=e.message||'Could not read pack file.'}
 };
 $('addPack').onclick=()=>{addSongOpen=!addSongOpen;artistsPage()};
 if($('cancelAddPack'))$('cancelAddPack').onclick=()=>{addSongOpen=false;artistsPage()};
 if($('savePackBtn'))$('savePackBtn').onclick=()=>{
  let title=$('packTitle').value.trim(),artist=$('packArtist').value.trim();if(!title||!artist){$('addSongErr').textContent='Enter a title and artist.';return}
  let parsed;try{parsed=parseTimedLyrics($('packLines').value)}catch(e){$('addSongErr').textContent=e.message;return}
  let t={title,artist,album:'Saved song',art:'./cover.svg'},nextPacks=packs.filter(p=>key(p)!==key(t)).concat(t),nextLyrics={...lyrics,[key(t)]:parsed},nextArtists=artists.some(a=>String(a).toLowerCase()===artist.toLowerCase())?artists:[...artists,artist];
  if(!saveLibrary(nextPacks,nextLyrics,nextArtists))return;
  packs=nextPacks;lyrics=nextLyrics;artists=nextArtists;addSongOpen=false;render();
 };
 if($('fetchPackLyrics'))$('fetchPackLyrics').onclick=async()=>{
  let title=$('packTitle').value.trim(),artist=$('packArtist').value.trim();if(!title||!artist){$('addSongErr').textContent='Enter a title and artist first.';return}
  $('fetchPackLyrics').disabled=true;$('fetchPackLyrics').textContent='Searching…';$('addSongErr').textContent='';
  try{$('packLines').value=await fetchOnlineLyrics(title,artist)}
  catch(e){$('addSongErr').textContent=e.message||'Could not fetch lyrics'}
  finally{if($('fetchPackLyrics')){$('fetchPackLyrics').disabled=false;$('fetchPackLyrics').textContent='Fetch synced lyrics online'}}
 };
 $('addArtistForm').onsubmit=e=>{e.preventDefault();let a=$('artistName').value.trim();if(!a)return;addArtist(a);render()};
 document.querySelectorAll('[data-popartist]').forEach(b=>b.onclick=()=>{addArtist(b.dataset.popartist);render()});
 let artistSuggestTimer=null;
 if($('artistName'))$('artistName').oninput=e=>{
  clearTimeout(artistSuggestTimer);
  let q=e.target.value.trim();
  if(q.length<2){if($('artistSuggestions'))$('artistSuggestions').innerHTML='';return}
  artistSuggestTimer=setTimeout(async()=>{
   try{
    let list=[];
    if(hasApiServer||prefs.apiBase||shouldProbeApi()){
     try{let r=await fetch(api('/api/artists?q='+encodeURIComponent(q)));if(r.ok){let d=await readJsonSafe(r);list=d?.artists||[]}}catch{}
    }
    if(!list.length&&!hasApiServer&&!prefs.apiBase){
     let r=await fetch('https://itunes.apple.com/search?term='+encodeURIComponent(q)+'&entity=musicArtist&limit=6');
     if(r.ok){let d=await readJsonSafe(r);list=(d?.results||[]).map(x=>({name:x.artistName,genre:x.primaryGenreName||''}))}
    }
    let box=$('artistSuggestions');if(!box)return;
    let items=list.filter(a=>!artists.some(s=>String(s).toLowerCase()===a.name.toLowerCase())).slice(0,6);
    box.innerHTML=items.map(a=>'<button type="button" class="setlist-chip" data-suggestartist="'+esc(a.name)+'">+ '+esc(a.name)+(a.genre?' · '+esc(a.genre):'')+'</button>').join('');
    box.querySelectorAll('[data-suggestartist]').forEach(btn=>btn.onclick=()=>{addArtist(btn.dataset.suggestartist);render()});
   }catch{}
  },250);
 };
 document.querySelectorAll('[data-predictartist]').forEach(b=>b.onclick=async()=>{let a=artists[+b.dataset.predictartist];if(!a)return;b.disabled=true;b.textContent='Predicting…';try{await predictSetlistFor(a);render()}catch(e){b.disabled=false;b.textContent='Predict setlist';if($('packErr'))$('packErr').textContent=e.message}});
 document.querySelectorAll('[data-removeartist]').forEach(b=>bindConfirm(b,'Remove',()=>{artists.splice(+b.dataset.removeartist,1);save('artists',artists);render()}));
 document.querySelectorAll('[data-openpack]').forEach(b=>b.onclick=()=>{setlistIndex=-1;track={...packs[+b.dataset.openpack],saved:true};elapsed=0;lastTick=Date.now();playing=false;if((!track.art||track.art==='/cover.svg'||track.art==='./cover.svg')&&navigator.onLine)loadArtwork(track);go('live')});
 document.querySelectorAll('[data-setlistpack]').forEach(b=>b.onclick=()=>{let t=packs[+b.dataset.setlistpack];if(!t)return;addToSetlist({...t,lines:lyrics[key(t)]||[]});render()});
 document.querySelectorAll('[data-deletepack]').forEach(b=>bindConfirm(b,'Remove',()=>{let i=+b.dataset.deletepack,t=packs[i];if(!t)return;let nextPacks=packs.filter((_,j)=>j!==i),nextLyrics={...lyrics};delete nextLyrics[key(t)];if(!saveLibrary(nextPacks,nextLyrics,artists))return;packs=nextPacks;lyrics=nextLyrics;render()}));
 if($('playSetlist'))$('playSetlist').onclick=()=>playSetlistAt(0,true);
 if($('clearSetlist'))$('clearSetlist').onclick=()=>{setlist=[];setlistIndex=-1;save('setlist',setlist);render()};
 document.querySelectorAll('[data-moveup]').forEach(b=>b.onclick=()=>moveSetlist(+b.dataset.moveup,-1));
 document.querySelectorAll('[data-movedown]').forEach(b=>b.onclick=()=>moveSetlist(+b.dataset.movedown,1));
 document.querySelectorAll('[data-removeset]').forEach(b=>b.onclick=()=>removeSetlist(+b.dataset.removeset));
}

async function refreshLocalRefs(){
 if(typeof LocalCatalog==='undefined')return;
 try{localRefs=await LocalCatalog.list();await LocalCatalog.syncIndex?.(localRefs);if(page==='artists'||(page==='live'&&track.idle))render()}catch{}
}
async function clearAllData(){
 if(listening)stopListening();lyricsFetched.clear();
 playing=false;elapsed=0;concertMode=false;apiKeyErrorShown=false;stageNote='';lyricsEditOpen=false;streamsOpen=false;syncOpen=false;addSongOpen=false;importAudioOpen=false;renameRecapOpen=false;addRecapOpen=false;editRecapIdx=-1;
 for(let k of ['recaps','artists','packs','lyrics','setlist','active-session','offsets','prefs','byok'])localStorage.removeItem('ll-'+k);
 recaps=[];artists=[];packs=[];lyrics={};setlist=[];setlistIndex=-1;session=null;offsets={};prefs={auto:true,cloudFallback:false};byok={provider:'none',acrHost:'',acrKey:'',acrSecret:'',auddToken:'',llmProvider:'none',llmKey:''};localRefs=[];track=idleTrack;
 if(typeof LocalCatalog!=='undefined'&&LocalCatalog.clear)try{await LocalCatalog.clear()}catch{}
 render();
}
async function resumeListening(){
 if(!canRecognize()||!prefs.auto||listening)return;
 try{
  if(!navigator.permissions?.query)return;
  let permission=await navigator.permissions.query({name:'microphone'});
  if(permission.state==='granted')startListening();
 }catch{}
}
window.addEventListener('ll-mic-granted',()=>{stageNote='';resumeListening()});
window.addEventListener('load',()=>{if(shouldProbeApi())fetch(api('/api/status')).then(r=>{if(!r.ok)throw 0;return r.json()}).then(s=>{hasApiServer=true;configured=!!s.recognition;llmConfigured=!!s.llm;llmProvider=s.llmProvider||'AI';if(page==='settings'||page==='recaps')render();resumeListening()}).catch(()=>{})});
if(typeof LocalCatalog!=='undefined')refreshLocalRefs().then(resumeListening);
function settingsPage(){
 $('content').innerHTML=heading('Settings','Listening, BYOK keys, privacy and preferences.')+
 '<section class="glass form-panel"><h2 class="section-title">Bring Your Own Key (BYOK)</h2><p>'+(hasRemoteRecog()?'Recognition is ready.':'Add your own free-tier API key below for live catalog matching, or use offline local references.')+'</p>'+
 '<details class="inline-guide"><summary>Setup guide: get free keys</summary><p>Keys you enter stay on this device and are only sent to your configured server when you identify songs or generate recaps.</p><p><strong>1. AudD (easiest, 1 token):</strong> dashboard.audd.io</p><p><strong>2. ACRCloud (14-day trial):</strong> console.acrcloud.com (Host, Access Key, Access Secret)</p><p><strong>3. AI Recaps (free tier):</strong> openrouter.ai/keys or aistudio.google.com</p></details>'+
 '<label class="field">Recognition provider<select id="byokProvider"><option value="none"'+(byok.provider==='none'?' selected':'')+'>None (Local references only)</option><option value="audd"'+(byok.provider==='audd'?' selected':'')+'>AudD (1 API token)</option><option value="acr"'+(byok.provider==='acr'?' selected':'')+'>ACRCloud (Host + Key + Secret)</option></select></label>'+
 '<div id="auddFields" style="'+(byok.provider==='audd'?'':'display:none')+'"><label class="field">AudD API token<input id="byokAuddToken" type="password" autocomplete="off" placeholder="Paste AudD token" value="'+esc(byok.auddToken||'')+'"></label></div>'+
 '<div id="acrFields" style="'+(byok.provider==='acr'?'':'display:none')+'"><label class="field">ACRCloud Host<input id="byokAcrHost" placeholder="identify-us-west-2.acrcloud.com" value="'+esc(byok.acrHost||'')+'"></label><label class="field">ACRCloud Access Key<input id="byokAcrKey" autocomplete="off" value="'+esc(byok.acrKey||'')+'"></label><label class="field">ACRCloud Access Secret<input id="byokAcrSecret" type="password" autocomplete="off" value="'+esc(byok.acrSecret||'')+'"></label></div>'+
 '<label class="field">AI recap provider<select id="byokLlmProvider"><option value="none"'+(byok.llmProvider==='none'?' selected':'')+'>None</option><option value="OpenRouter"'+(byok.llmProvider==='OpenRouter'?' selected':'')+'>OpenRouter (free tier)</option><option value="Gemini"'+(byok.llmProvider==='Gemini'?' selected':'')+'>Gemini (also enables audio fallback)</option></select></label>'+
 '<div id="llmKeyWrap" style="'+(byok.llmProvider==='none'?'display:none':'')+'"><label class="field">AI API key<input id="byokLlmKey" type="password" autocomplete="off" placeholder="Paste OpenRouter or Gemini key" value="'+esc(byok.llmKey||'')+'"></label></div>'+
 '<p class="inline-status" id="byokStatus"></p>'+
 '<div class="pack-actions"><button class="primary" id="saveByokBtn">Save API keys</button><button class="soft" id="testByokBtn">Test key</button><button class="soft" id="clearByokBtn">Clear keys</button></div>'+
 '<div class="divider"></div><h2 class="section-title">Server &amp; preferences</h2><label class="field">Recognition server address<input id="apiBase" type="url" placeholder="https://your-server.example" value="'+esc(prefs.apiBase||'')+'"></label><div class="pack-actions"><button class="soft" id="saveServer">Save server address</button><span class="inline-status" id="serverStatus"></span></div><div class="divider"></div><label class="switchline">Auto-listen when I return<input type="checkbox" id="prefAuto" '+(prefs.auto?'checked':'')+'></label><label class="switchline">Allow cloud fallback on local miss<input type="checkbox" id="prefCloudFallback" '+(prefs.cloudFallback?'checked':'')+'></label><div class="divider"></div><h2 class="section-title">Privacy &amp; data</h2><p class="status-note">Local songs, lyrics, setlists, recaps, keys and fingerprints stay on this device. Optional online lookups send track names to iTunes (artwork) or LRCLIB (lyrics), and unmatched audio to your selected recognition provider only when enabled.</p><button class="soft" id="clearAllDataBtn">Delete all local data</button></section>';
 $('byokProvider').onchange=e=>{let v=e.target.value;$('auddFields').style.display=v==='audd'?'':'none';$('acrFields').style.display=v==='acr'?'':'none'};
 $('byokLlmProvider').onchange=e=>{$('llmKeyWrap').style.display=e.target.value==='none'?'none':''};
 $('testByokBtn').onclick=async()=>{
  let st=$('byokStatus'),p=$('byokProvider').value,lp=$('byokLlmProvider').value,lk=$('byokLlmKey').value.trim();
  st.textContent='Testing key…';
  try{
   if(p==='acr'){
    let host=$('byokAcrHost').value.trim().replace(/^https?:\/\//i,'').replace(/\/.*$/,''),ak=$('byokAcrKey').value.trim(),as=$('byokAcrSecret').value.trim();
    if(!host||!ak||!as){st.textContent='Enter ACRCloud Host, Access Key, and Secret first.';return}
    let wav=encodeWav(new Float32Array(16000),16000),ab=await wav.arrayBuffer(),ts=String(Math.floor(Date.now()/1000)),enc=new TextEncoder();
    let ck=await crypto.subtle.importKey('raw',enc.encode(as),{name:'HMAC',hash:'SHA-1'},false,['sign']);
    let sig=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC',ck,enc.encode(['POST','/v1/identify',ak,'audio','1',ts].join('\n'))))));
    let form=new FormData();
    for(let [k,v] of Object.entries({access_key:ak,data_type:'audio',signature_version:'1',signature:sig,timestamp:ts,sample_bytes:String(ab.byteLength)}))form.append(k,v);
    form.append('sample',new Blob([ab],{type:'audio/wav'}),'test.wav');
    let r=await fetch('https://'+host+'/v1/identify',{method:'POST',body:form}),d=await readJsonSafe(r);
    st.textContent=(r.ok&&(d?.status?.code===0||d?.status?.code===1001))?'ACRCloud connected ✓':'ACRCloud error: '+(d?.status?.msg||r.status);
   }else if(p==='audd'){
    let tok=$('byokAuddToken').value.trim();if(!tok){st.textContent='Enter an AudD token first.';return}
    let fd=new FormData();fd.append('api_token',tok);fd.append('file',encodeWav(new Float32Array(16000),16000),'test.wav');
    let r=await fetch('https://api.audd.io/',{method:'POST',body:fd}),d=await readJsonSafe(r);
    st.textContent=(r.ok&&d&&d.status!=='error')?'AudD connected ✓':'AudD error: '+(d?.error?.error_message||r.status);
   }else if(lp==='Gemini'&&lk){
    let r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite?key='+encodeURIComponent(lk));
    st.textContent=r.ok?'Gemini connected ✓':'Gemini error: HTTP '+r.status;
   }else{st.textContent='Select a provider and enter a key to test.'}
  }catch(e){st.textContent='Test failed: '+(e?.message||'Network error')}
 };
 $('saveByokBtn').onclick=()=>{
  let host=$('byokAcrHost').value.trim().replace(/^https?:\/\//i,'').replace(/\/.*$/,'');
  if($('byokProvider').value==='acr'&&host&&!/^[a-z0-9.-]+$/i.test(host)){$('byokStatus').textContent='Enter a valid ACRCloud host without https://';return}
  byok={provider:$('byokProvider').value,auddToken:$('byokAuddToken').value.trim(),acrHost:host,acrKey:$('byokAcrKey').value.trim(),acrSecret:$('byokAcrSecret').value.trim(),llmProvider:$('byokLlmProvider').value,llmKey:$('byokLlmKey').value.trim()};
  apiKeyErrorShown=false;save('byok',byok);render();$('byokStatus').textContent='Saved ✓';
 };
 $('clearByokBtn').onclick=()=>{byok={provider:'none',acrHost:'',acrKey:'',acrSecret:'',auddToken:'',llmProvider:'none',llmKey:''};apiKeyErrorShown=false;save('byok',byok);render()};
 $('saveServer').onclick=async()=>{
  let raw=$('apiBase').value.trim().replace(/\/$/,''),v=raw?safeHttpsUrl(raw):'';
  if(raw&&!v){$('serverStatus').textContent='Enter a valid HTTPS server address.';return}
  v=v?v.replace(/\/$/,''):'';
  prefs.apiBase=v;prefs.consented=false;save('prefs',prefs);apiKeyErrorShown=false;
  try{let r=await fetch(api('/api/status')),d=await readJsonSafe(r);if(!r.ok||!d)throw 0;hasApiServer=true;configured=!!d.recognition;llmConfigured=!!d.llm;llmProvider=d.llmProvider||'AI';render();$('serverStatus').textContent='Connected ✓'}catch{hasApiServer=false;configured=false;llmConfigured=false;$('serverStatus').textContent='Could not reach server'}
 };
 $('prefAuto').onchange=e=>{prefs.auto=e.target.checked;save('prefs',prefs)};
 $('prefCloudFallback').onchange=e=>{prefs.cloudFallback=e.target.checked;save('prefs',prefs)};
 bindConfirm($('clearAllDataBtn'),'Delete all local data',()=>clearAllData());
}
