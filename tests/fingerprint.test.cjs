const test=require('node:test'),assert=require('node:assert/strict');
const {fingerprint,match,buildIndex,matchWithIndex}=require('../fingerprint.js');
function tune(seed,seconds=18,rate=11025){
 let state=seed,rand=()=>((state=(state*1664525+1013904223)>>>0)/4294967296);
 let notes=Array.from({length:seconds*4+2},()=>[180+Math.floor(rand()*35)*13,330+Math.floor(rand()*40)*17]);
 let out=new Float32Array(seconds*rate);
 for(let i=0;i<out.length;i++){let t=i/rate,n=notes[Math.floor(t*4)],phase=t*4%1,env=Math.min(1,phase*12,(1-phase)*12);out[i]=env*(.5*Math.sin(2*Math.PI*n[0]*t)+.3*Math.sin(2*Math.PI*n[1]*t)+.15*Math.sin(4*Math.PI*n[0]*t))}
 return out;
}
test('matches a noisy excerpt to its reference and rejects unrelated audio',()=>{
 let rate=11025,a=tune(13),b=tune(92),refs=[{id:'a',points:fingerprint(a,rate)},{id:'b',points:fingerprint(b,rate)}];
 let clip=a.slice(rate*4,rate*10);for(let i=0;i<clip.length;i++)clip[i]+=(Math.random()-.5)*.035;
 let result=match(fingerprint(clip,rate),refs);
 assert.equal(result?.id,'a');assert.ok(Math.abs(result.offset-4)<.6);
 assert.ok(result.score>=80&&result.score<=100);
 assert.equal(match(fingerprint(new Float32Array(rate*6),rate),refs),null);
 let unrelated=tune(501).slice(rate*3,rate*9);
 assert.equal(match(fingerprint(unrelated,rate),refs),null);
 assert.equal(match(fingerprint(unrelated,rate),[refs[0]]),null);
 let idx=buildIndex(refs);
 assert.equal(matchWithIndex(fingerprint(clip,rate),idx,refs)?.id,'a');
});
