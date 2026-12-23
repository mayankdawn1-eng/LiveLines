(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.LiveFingerprint=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 const RATE=11025,N=2048,HOP=256;
 const BANDS=[[16,85],[85,190],[190,350],[350,590]];
 const HANN=new Float64Array(N),BITREV=new Uint16Array(N),RE=new Float64Array(N),IM=new Float64Array(N),MAG=new Float64Array(600);
 for(let i=0;i<N;i++){HANN[i]=.5-.5*Math.cos(2*Math.PI*i/(N-1));let x=i,r=0;for(let b=0;b<11;b++){r=(r<<1)|(x&1);x>>=1}BITREV[i]=r}
 const TWIDDLE=[];
 for(let size=2;size<=N;size*=2){let half=size/2,c=new Float64Array(half),s=new Float64Array(half),angle=-2*Math.PI/size;for(let j=0;j<half;j++){c[j]=Math.cos(angle*j);s[j]=Math.sin(angle*j)}TWIDDLE.push([size,c,s])}
 function lowpass(input,rate){
  if(rate<=RATE)return input;
  let w0=2*Math.PI*Math.min(4800,RATE*0.44)/rate,cos=Math.cos(w0),alpha=Math.sin(w0)/(2*Math.SQRT1_2);
  let a0=1+alpha,b0=(1-cos)/(2*a0),b1=(1-cos)/a0,b2=b0,a1=(-2*cos)/a0,a2=(1-alpha)/a0;
  let out=new Float32Array(input.length),x1=0,x2=0,y1=0,y2=0;
  for(let i=0;i<input.length;i++){let x=input[i],y=b0*x+b1*x1+b2*x2-a1*y1-a2*y2;out[i]=y;x2=x1;x1=x;y2=y1;y1=y}
  return out;
 }
 function resample(input,rate){
  if(!Number.isFinite(rate)||rate<=0)return new Float32Array();
  if(rate===RATE)return input;
  let src=lowpass(input,rate),out=new Float32Array(Math.floor(src.length*RATE/rate)),ratio=rate/RATE;
  for(let i=0;i<out.length;i++){let p=i*ratio,j=Math.floor(p),f=p-j;out[i]=(src[j]||0)*(1-f)+(src[j+1]||0)*f}return out;
 }
 function spectrum(samples,start){
  for(let i=0;i<N;i++){let j=BITREV[i];RE[j]=(samples[start+i]||0)*HANN[i];IM[j]=0}
  for(let [size,c,s] of TWIDDLE){let half=size/2;
   for(let i=0;i<N;i+=size)for(let j=0;j<half;j++){let a=i+j,b=a+half,wr=c[j],wi=s[j],tr=wr*RE[b]-wi*IM[b],ti=wr*IM[b]+wi*RE[b];RE[b]=RE[a]-tr;IM[b]=IM[a]-ti;RE[a]+=tr;IM[a]+=ti}
  }
  for(let i=0;i<600;i++)MAG[i]=Math.hypot(RE[i],IM[i]);
  return MAG;
 }
 function fingerprint(input,rate){
  let samples=resample(input,rate),peaks=[],points=[];
  for(let start=0;start+N<=samples.length;start+=HOP){
   let mag=spectrum(samples,start),candidates=[];
   for(let [lo,hi] of BANDS){
    let sum=0;for(let k=lo;k<hi;k++)sum+=mag[k];
    let floor=Math.max(1e-5,(sum/(hi-lo))*1.8),bestK=-1,bestV=floor;
    for(let k=lo;k<hi;k++)if(mag[k]>bestV&&mag[k]>=mag[k-1]&&mag[k]>mag[k+1]){bestV=mag[k];bestK=k}
    if(bestK>0)candidates.push([bestK,bestV]);
   }
   candidates.sort((a,b)=>b[1]-a[1]);let chosen=[];
   for(let [k] of candidates){if(chosen.every(v=>Math.abs(v-k)>5))chosen.push(k);if(chosen.length===2)break}
   peaks.push(chosen.map(k=>Math.round(k/2)));
  }
  for(let t=0;t<peaks.length;t+=2)for(let dt of [4,8]){
   if(!peaks[t+dt])continue;
   for(let a of peaks[t])for(let b of peaks[t+dt])points.push([((a*512+b)*16+dt),t]);
  }
  return points;
 }
 function buildIndex(references){
  let index=new Map();
  for(let r=0;r<references.length;r++){
   for(let [h,t] of references[r].points||[]){
    let bucket=index.get(h);if(!bucket){bucket=[];index.set(h,bucket)}
    bucket.push(r,t);
   }
  }
  return index;
 }
 function matchWithIndex(query,index,references){
  if(!query.length||!references.length)return null;
  let queryHashes=new Set(query.map(p=>p[0])),queryFrames=new Set(query.map(p=>p[1]));
  if(queryHashes.size<12||queryFrames.size<6)return null;
  let perRef=references.map(()=>new Map());
  for(let [h,t] of query){
   let bucket=index.get(h);if(!bucket)continue;
   for(let i=0;i<bucket.length;i+=2){
    let r=bucket[i],rt=bucket[i+1],bin=Math.round((rt-t)/3),votes=perRef[r];
    let set=votes.get(bin);if(!set){set=new Set();votes.set(bin,set)}
    set.add(t);
   }
  }
  let ranked=[];
  for(let r=0;r<references.length;r++){
   let votes=perRef[r];if(!votes.size)continue;
   let best=0,bestBin=0,bestSpan=0;
   for(let [bin] of votes){
    let anchors=new Set(),minT=Infinity,maxT=-Infinity;
    for(let b=bin-1;b<=bin+1;b++)for(let t of votes.get(b)||[]){anchors.add(t);if(t<minT)minT=t;if(t>maxT)maxT=t}
    if(anchors.size>best){best=anchors.size;bestBin=bin;bestSpan=maxT-minT}
   }
   ranked.push({id:references[r].id,offset:bestBin*3*HOP/RATE,rawScore:best,span:bestSpan,score:Math.min(100,Math.round(60+(best/Math.max(1,queryFrames.size))*40))});
  }
  ranked.sort((a,b)=>b.rawScore-a.rawScore);let best=ranked[0],second=ranked[1];
  if(!best||best.rawScore<16||best.span<4||(best.rawScore/queryFrames.size)<0.30||(second&&best.rawScore<second.rawScore*1.4))return null;
  return best;
 }
 function match(query,references){return matchWithIndex(query,buildIndex(references),references)}
 return {fingerprint,match,buildIndex,matchWithIndex,RATE};
});
