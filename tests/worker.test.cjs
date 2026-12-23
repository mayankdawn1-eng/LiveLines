const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
test('service worker parses and completes installation and activation',async()=>{
 const src=fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8'),handlers={},calls=[];
 const caches={open:async name=>({addAll:async assets=>calls.push(['assets',assets.length])}),keys:async()=>['old','livelines-v3'],delete:async key=>calls.push(['delete',key])};
 const self={addEventListener:(name,fn)=>handlers[name]=fn,skipWaiting:async()=>calls.push(['skip']),clients:{claim:async()=>calls.push(['claim'])}};
 vm.runInNewContext(src,{self,caches,URL,location:{origin:'http://localhost'}});
 for(let event of ['install','activate']){let done;handlers[event]({waitUntil:p=>done=p});await done}
 assert.ok(calls.some(c=>c[0]==='assets'&&c[1]===10));assert.ok(calls.some(c=>c[0]==='delete'&&c[1]==='old'));assert.ok(calls.some(c=>c[0]==='claim'));
});
