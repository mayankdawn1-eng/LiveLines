import {copyFile,mkdir} from 'node:fs/promises';
await mkdir(new URL('./www/',import.meta.url),{recursive:true});
for(const f of ['index.html','app.js','fingerprint.js','fingerprint-worker.js','local-catalog.js','style.css','cover.svg','icon.svg','manifest.webmanifest','sw.js'])await copyFile(new URL('../'+f,import.meta.url),new URL('./www/'+f,import.meta.url));
