import {writeFileSync} from 'node:fs';
let seed=41; function rand(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
let s=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">'];
s.push(`<defs>
<linearGradient id="sky" x2=".8" y2="1"><stop stop-color="#160d36"/><stop offset=".35" stop-color="#60245e"/><stop offset=".67" stop-color="#fa605d"/><stop offset="1" stop-color="#160d38"/></linearGradient>
<radialGradient id="halo"><stop stop-color="#ffbd7c" stop-opacity=".85"/><stop offset="1" stop-color="#ff597e" stop-opacity="0"/></radialGradient>
<linearGradient id="sun" x2=".3" y2="1"><stop stop-color="#fff1a9"/><stop offset=".48" stop-color="#ff9a69"/><stop offset="1" stop-color="#ee3c83"/></linearGradient>
<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".68" numOctaves="3" stitchTiles="stitch"/></filter>
<clipPath id="disk"><circle cx="310" cy="252" r="119"/></clipPath>
</defs><path fill="url(#sky)" d="M0 0h600v600H0z"/><ellipse cx="310" cy="255" rx="290" ry="250" fill="url(#halo)"/><circle cx="310" cy="252" r="119" fill="url(#sun)"/><g clip-path="url(#disk)" stroke="#a9476d" opacity=".6">`);
for(let y=275;y<375;y+=7)s.push(`<path d="M175 ${y}h270" stroke-width="${(y-265)/32}"/>`);
s.push('</g>');
for(let l=0;l<6;l++){
 let base=325+l*32, pts=[];
 function yy(x){return base+Math.sin(x/(36+l*7)+l)*(12+l*3)+Math.sin(x/17+l)*5}
 for(let x=-10;x<=620;x+=5)pts.push(x+','+(yy(x)+(rand()-.5)*6).toFixed(1));
 s.push(`<polygon points="-10,600 ${pts.join(' ')} 620,600" fill="${['#713465','#59265d','#41224f','#301b47','#20183c','#14132f'][l]}"/>`);
 for(let k=0;k<6;k++){let p=[];for(let x=-10;x<=620;x+=5)p.push(x+','+(yy(x)+8+k*4).toFixed(1));s.push(`<polyline points="${p.join(' ')}" fill="none" stroke="#f77c9b" stroke-opacity="${.27-l*.027}" stroke-width=".8"/>`)}
}
for(let i=0;i<460;i++)s.push(`<circle cx="${Math.floor(rand()*600)}" cy="${Math.floor(rand()*340)}" r="${.4+rand()*.9}" fill="#ffe0b7" opacity="${.12+rand()*.53}"/>`);
s.push('<path d="M0 0h600v600H0z" filter="url(#grain)" opacity=".12" style="mix-blend-mode:soft-light"/></svg>');
writeFileSync(new URL('./cover.svg',import.meta.url),s.join(''));
