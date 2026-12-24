import {copyFile,mkdir} from 'node:fs/promises';
const files=['index.html','app.js','fingerprint.js','fingerprint-worker.js','local-catalog.js','style.css','cover.svg','icon.svg','logo.png','logo-512.png','manifest.webmanifest','sw.js'];
for(const dir of ['./www/','./android/app/src/main/assets/public/','./ios/App/App/public/']){
 await mkdir(new URL(dir,import.meta.url),{recursive:true});
 for(const f of files)await copyFile(new URL('../'+f,import.meta.url),new URL(dir+f,import.meta.url));
}
