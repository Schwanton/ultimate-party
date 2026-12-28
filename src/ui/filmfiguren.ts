/** Figuren und Zeichen-Helfer für die Erklär-Filme (Alma, Bert, Otto, Emil). Alles liefert fertigen SVG-Text und hängt nur von den Werten ab. */

export const INK='#241038',CREAM='#fff3dc',GOLD='#ffc53d';
export const lim=(x: number,a=0,b=1)=>Math.min(b,Math.max(a,x));
const ez=(x: number)=>x*x*(3-2*x);
export const p=(t: number,a: number,d: number)=>ez(lim((t-a)/d));                       // weicher Übergang ab a, Dauer d
export const pop=(t: number,a: number)=>{const x=lim((t-a)/.4);return x<=0?0:x>=1?1:1+2.2*(x-1)**3+1.2*(x-1)**2};
export const mix=(a: number,b: number,k: number)=>a+(b-a)*k;
export const g=(x: number,y: number,s: number,inner: string)=>`<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(3)})">${inner}</g>`;
export const txt=(x: number,y: number,s: number,str: string|number,fill=INK,w=800,anchor='middle')=>`<text x="${x}" y="${y}" font-size="${s}" font-weight="${w}" text-anchor="${anchor}" fill="${fill}">${str}</text>`;

export const WHO=[
 {n:'Alma',x:250,vest:'#ff4f86',skin:'#f3bd94',hair:'#7a2f1d'},
 {n:'Bert',x:510,vest:'#2fc4e6',skin:'#c98a5e',hair:'#2a1a16'},
 {n:'Otto',x:770,vest:'#ffb52e',skin:'#f6c9a2',hair:'#4b2a1a'},
 {n:'Emil',x:1030,vest:'#45d796',skin:'#8f5a3c',hair:'#1c1210'},
];
export const TASH='M0 0C-9-13-32-12-40-3c-4 5-10 5-14 0 0 13 14 19 26 16C-16 11-6 9 0 5 6 9 16 11 28 13c12 3 26-3 26-16-4 5-10 5-14 0C32-12 9-13 0 0Z';
const HAIR: ((c: string)=>string)[]=[
 c=>`<g fill="${c}"><circle cx="-44" cy="-168" r="24"/><circle cx="-24" cy="-196" r="26"/><circle cx="6" cy="-204" r="27"/><circle cx="34" cy="-190" r="25"/><circle cx="48" cy="-164" r="21"/><circle cx="-54" cy="-142" r="17"/><circle cx="55" cy="-140" r="16"/></g>`,
 c=>`<path d="M-56-146C-62-200-24-216 6-212c34 0 56 24 50 66-10-26-22-34-40-36-26 4-52 0-60 12-6 8-6 14-12 24Z" fill="${c}"/>`,
 c=>`<path d="M-57-140C-70-190-40-222-6-206c14-16 48-8 54 16 14 10 14 34 8 50-6-22-14-34-28-40-22 12-50 8-66 6-10 8-14 20-19 34Z" fill="${c}"/>`,
 c=>`<path d="M-54-138c-4-10-4-22 0-32l108 0c4 10 4 22 0 32l-9-16h-90Z" fill="${c}"/><path d="M-42-172c-2-52 86-52 84 0Z" fill="#3a1a5e"/><path d="M-42-182h84v12h-84Z" fill="${GOLD}"/><rect x="-68" y="-176" width="136" height="13" rx="6.5" fill="#2b1148"/>`,
];
export interface Pose { look?: number; lookY?: number; lid?: number; brow?: number; up?: number; mouth?: string; sweat?: number; tilt?: number; fall?: number; x?: number; y?: number; l?: number; r?: number; fingers?: number; aim?: number; aimK?: number }
export function eyes(o: Pose){
 const lx=(o.look||0)*6,ly=(o.lookY||0)*5,h=11*(1-(o.lid||0)*.55);
 return [-20,20].map(x=>`<ellipse cx="${x}" cy="-150" rx="12" ry="${h}" fill="#fff"/><circle cx="${x+lx}" cy="${-150+ly}" r="5.6" fill="#1c0d2c"/><circle cx="${x+lx+2}" cy="${-152+ly}" r="1.8" fill="#fff"/>`).join('');
}
function arm(side: number,up: number,skin: string,fingers: number,aim: number){
 // up 0 = Hand liegt auf dem Tisch, 1 = Hand oben. aim > 0 = Arm zeigt zur Seite
 const ex=side*(aim?mix(100,86,aim):mix(100,104,up)),ey=aim?mix(-26,-62,aim):mix(-26,-122,up),hx=side*(aim?mix(48,122,aim):mix(48,88,up)),hy=aim?mix(-12,-104,aim):mix(-12,-232,up);
 const d=`M${side*56}-74Q${ex} ${ey} ${hx} ${hy}`;
 const line=(x: string)=>`<path d="${x}" stroke="${skin}" stroke-width="7.5" stroke-linecap="round"/>`;
 let f='';
 if(aim>.4)f=line(`M${hx} ${hy-4}h${side*34}`);
 else if(up>.45){
  const show=fingers>=4?[-9,-3,3,9]:[[0],[-5,5],[-7,0,7]][fingers-1];
  f=show.map((a,i)=>line(`M${hx+a} ${hy-6}l${a*(fingers<4?.9:.5)} ${-20-(i%3?5:0)}`)).join('')+(fingers===5?line(`M${hx-side*12} ${hy}l${-side*11}-9`):'');
 }
 return `<path d="${d}" fill="none" stroke="#cdb7d8" stroke-width="37" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${CREAM}" stroke-width="31" stroke-linecap="round"/>${f}<circle cx="${hx}" cy="${hy}" r="16.5" fill="${skin}"/>`;
}
export function person(i: number,o: Pose={}){
 const w=WHO[i],br=o.brow||0;
 const mouths: Record<string,string>={flat:'<path d="M-9-108h18" stroke="#5b2030" stroke-width="4" stroke-linecap="round"/>',
  smile:'<path d="M-15-112q15 17 30 0Z" fill="#5b2030" stroke="#5b2030" stroke-width="3" stroke-linejoin="round"/>',
  laugh:'<path d="M-19-114q19 34 38 0Z" fill="#5b2030"/><path d="M-13-103q13 10 26 0q-13-8-26 0Z" fill="#ff7c8f"/>',
  o:'<ellipse cx="0" cy="-104" rx="8" ry="10" fill="#5b2030"/>',
  grit:'<rect x="-18" y="-114" width="36" height="13" rx="6" fill="#fff" stroke="#5b2030" stroke-width="3"/><path d="M-9-113v11M0-113v11M9-113v11" stroke="#5b2030" stroke-width="1.6"/>'};
 const mouth=mouths[o.mouth||'flat'];
 const fall=o.fall||0;
 const brows=[-1,1].map(s=>`<path d="M${s*31} ${-172-br*3-(o.up||0)*7}L${s*9} ${-170+br*7-(o.up||0)*5}" stroke="${w.hair}" stroke-width="7" stroke-linecap="round"/>`).join('');
 const sweat=o.sweat?`<path d="M62 ${-186+o.sweat*22}c9 13 9 22 0 23s-10-9 0-23Z" fill="#7fdcff" opacity="${(1-o.sweat*.6).toFixed(2)}"/>`:'';
 const body=`<path d="M-76 4C-80-60-56-90-22-94h44C56-90 80-60 76 4Z" fill="${CREAM}"/><path d="M-50 4C-54-54-44-82-24-92L0-34l24-58C44-82 54-54 50 4Z" fill="${w.vest}"/><path d="M0-34V4H50C54-54 44-82 24-92Z" fill="${INK}" opacity=".14"/><path d="M-18-96L0-52l18-44Z" fill="${CREAM}"/><path d="M-4-66l-18-9v18Zm8 0l18-9v18Z" fill="${INK}"/><circle cy="-66" r="5" fill="${INK}"/><circle cy="-20" r="4" fill="${GOLD}"/>`;
 const head=`<rect x="-15" y="-112" width="30" height="28" rx="10" fill="${w.skin}"/><path d="M-15-96q15 12 30 0v-8h-30Z" fill="${INK}" opacity=".2"/><g transform="rotate(${((o.tilt||0)*7).toFixed(1)} 0 -100)"><circle cx="-55" cy="-140" r="11" fill="${w.skin}"/><circle cx="55" cy="-140" r="11" fill="${w.skin}"/><path d="M-54-150C-54-196 54-196 54-150C54-112 30-88 0-88S-54-112-54-150Z" fill="${w.skin}"/><path d="M20-186C44-180 54-168 54-150C54-112 30-88 0-88c30-14 40-56 20-98Z" fill="${INK}" opacity=".1"/><ellipse cx="-34" cy="-122" rx="10" ry="6" fill="#ff6a6a" opacity=".3"/><ellipse cx="34" cy="-122" rx="10" ry="6" fill="#ff6a6a" opacity=".3"/>${HAIR[i](w.hair)}${eyes(o)}${brows}${mouth}<g transform="translate(${fall*34} ${-122+fall*106}) rotate(${fall*150}) scale(.82)"><path d="${TASH}" fill="${w.hair}"/></g><ellipse cx="0" cy="-132" rx="9" ry="7" fill="${w.skin}"/><ellipse cx="0" cy="-129" rx="9" ry="5" fill="${INK}" opacity=".12"/>${sweat}</g>`;
 const a=o.aim||0,k=o.aimK||0;
 return g(o.x??w.x,(o.y||0)+560,1,body+head+arm(-1,o.l||0,w.skin,o.fingers??5,a<0?k:0)+arm(1,o.r||0,w.skin,o.fingers??5,a>0?k:0));
}
