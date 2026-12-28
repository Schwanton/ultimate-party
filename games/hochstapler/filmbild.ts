/**
 * Bilder des Erklär-Films: vier Figuren am Tisch spielen die Regeln vor.
 * Jedes Bild hängt nur von Szene und Zeit ab, deshalb lassen sich Pause und „Von vorn“ einfach über die Uhr lösen.
 */

import type { FilmData } from './film';

const INK='#241038',CREAM='#fff3dc',GOLD='#ffc53d',PUR='#9b7bff';
const lim=(x: number,a=0,b=1)=>Math.min(b,Math.max(a,x));
const ez=(x: number)=>x*x*(3-2*x);
const p=(t: number,a: number,d: number)=>ez(lim((t-a)/d));                       // weicher Übergang ab a, Dauer d
const pop=(t: number,a: number)=>{const x=lim((t-a)/.4);return x<=0?0:x>=1?1:1+2.2*(x-1)**3+1.2*(x-1)**2};
const mix=(a: number,b: number,k: number)=>a+(b-a)*k;
const g=(x: number,y: number,s: number,inner: string)=>`<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(3)})">${inner}</g>`;
const txt=(x: number,y: number,s: number,str: string|number,fill=INK,w=800,anchor='middle')=>`<text x="${x}" y="${y}" font-size="${s}" font-weight="${w}" text-anchor="${anchor}" fill="${fill}">${str}</text>`;

const WHO=[
 {n:'Alma',x:250,vest:'#ff4f86',skin:'#f3bd94',hair:'#7a2f1d'},
 {n:'Bert',x:510,vest:'#2fc4e6',skin:'#c98a5e',hair:'#2a1a16'},
 {n:'Otto',x:770,vest:'#ffb52e',skin:'#f6c9a2',hair:'#4b2a1a'},
 {n:'Emil',x:1030,vest:'#45d796',skin:'#8f5a3c',hair:'#1c1210'},
];
const TASH='M0 0C-9-13-32-12-40-3c-4 5-10 5-14 0 0 13 14 19 26 16C-16 11-6 9 0 5 6 9 16 11 28 13c12 3 26-3 26-16-4 5-10 5-14 0C32-12 9-13 0 0Z';
const HAIR: ((c: string)=>string)[]=[
 c=>`<g fill="${c}"><circle cx="-44" cy="-168" r="24"/><circle cx="-24" cy="-196" r="26"/><circle cx="6" cy="-204" r="27"/><circle cx="34" cy="-190" r="25"/><circle cx="48" cy="-164" r="21"/><circle cx="-54" cy="-142" r="17"/><circle cx="55" cy="-140" r="16"/></g>`,
 c=>`<path d="M-56-146C-62-200-24-216 6-212c34 0 56 24 50 66-10-26-22-34-40-36-26 4-52 0-60 12-6 8-6 14-12 24Z" fill="${c}"/>`,
 c=>`<path d="M-57-140C-70-190-40-222-6-206c14-16 48-8 54 16 14 10 14 34 8 50-6-22-14-34-28-40-22 12-50 8-66 6-10 8-14 20-19 34Z" fill="${c}"/>`,
 c=>`<path d="M-54-138c-4-10-4-22 0-32l108 0c4 10 4 22 0 32l-9-16h-90Z" fill="${c}"/><path d="M-42-172c-2-52 86-52 84 0Z" fill="#3a1a5e"/><path d="M-42-182h84v12h-84Z" fill="${GOLD}"/><rect x="-68" y="-176" width="136" height="13" rx="6.5" fill="#2b1148"/>`,
];
interface Pose { look?: number; lookY?: number; lid?: number; brow?: number; up?: number; mouth?: string; sweat?: number; tilt?: number; fall?: number; x?: number; y?: number; l?: number; r?: number; fingers?: number; aim?: number; aimK?: number }
function eyes(o: Pose){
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
function person(i: number,o: Pose={}){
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

const PIC: Record<string,string>={
 hands:'<rect x="17" y="10" width="7" height="30" rx="3.5"/><rect x="25.5" y="5" width="7" height="34" rx="3.5"/><rect x="34" y="7" width="7" height="32" rx="3.5"/><rect x="42.5" y="13" width="7" height="27" rx="3.5"/><rect x="6" y="30" width="7" height="20" rx="3.5" transform="rotate(-38 9.5 40)"/><rect x="16" y="29" width="34" height="27" rx="12"/>',
 number:'<rect x="21" y="6" width="7" height="32" rx="3.5" transform="rotate(-8 24.5 22)"/><rect x="30" y="5" width="7" height="33" rx="3.5" transform="rotate(6 33.5 21)"/><rect x="39" y="10" width="7" height="30" rx="3.5" transform="rotate(14 42.5 25)"/><rect x="14" y="30" width="34" height="26" rx="12"/><rect x="9" y="34" width="12" height="7" rx="3.5"/>',
 point:'<rect x="26" y="22" width="34" height="9" rx="4.5"/><rect x="6" y="20" width="27" height="30" rx="11"/><rect x="12" y="13" width="7" height="14" rx="3.5" transform="rotate(-20 15.5 20)"/><rect x="22" y="33" width="14" height="7" rx="3.5"/><rect x="22" y="41" width="13" height="7" rx="3.5"/>',
};
const COLOR: Record<string,string>={hands:'#ffd447',number:'#36d6f5',point:'#4be3a1'};
const pic=(k: string,x: number,y: number,s: number)=>`<g transform="translate(${x-32*s} ${y-32*s}) scale(${s})" fill="${INK}">${PIC[k]}</g>`;

interface Words {
 yourTask: string; faker: string[]; fakerSize: number; phone: Record<string,string[]>; board: Record<string,string[]>; was: string; cats: Record<string,string[]>;
 now: string; late: string; cramp: string; soso: string; odd: string; votes: string; half: string; caught: string; noMajority: string; nobody: string;
 round: (n: number,of: number)=>string; inRound: (n: number)=>string; go: string; games: (n: number)=>string; redraw: string; firstGame: string;
}
const WORDS: Record<string,Words>={
 de:{yourTask:'Deine Aufgabe',faker:['Du bist','der Hoch-','stapler!'],fakerSize:25,
  phone:{hands:['Hand hoch,','wenn du','Ananas auf','Pizza magst.'],number:['Wie viele','Geschwister','hast du?'],point:['Wer kommt','am ehesten','zu spät?']},
  board:{hands:['Hand hoch, wenn du','Ananas auf Pizza magst.'],number:['Zeig mit den Fingern:','Wie viele Geschwister hast du?'],point:['Zeig auf die Person, die','am ehesten zu spät kommt.']},
  was:'Die Aufgabe war',cats:{hands:['Hand heben'],number:['Finger zeigen'],point:['Auf jemanden','zeigen']},
  now:'JETZT!',late:'Otto war spät dran!',cramp:'Krampf im Arm!',soso:'Soso …',odd:'Verdächtig!',votes:'Stimmen für Otto',half:'mehr als die Hälfte',caught:'Erwischt!',noMajority:'Keine Mehrheit',nobody:'Niemand wird angeklagt',
  round:(n,of)=>`Runde ${n} von ${of}`,inRound:(n)=>`in Runde ${n}`,go:'Los geht’s!',games:(n)=>`${n} Spiele`,redraw:'Jedes Mal neu ausgelost',firstGame:'Spiel 1'},
 en:{yourTask:'Your task',faker:['You’re','under-','cover!'],fakerSize:27,
  phone:{hands:['Hand up if','you like','pineapple','on pizza.'],number:['How many','siblings do','you have?'],point:['Who is most','likely to','be late?']},
  board:{hands:['Raise your hand if you','like pineapple on pizza.'],number:['Show with your fingers:','How many siblings do you have?'],point:['Point at the person','most likely to be late.']},
  was:'The task was',cats:{hands:['Raise hand'],number:['Show fingers'],point:['Point at','someone']},
  now:'NOW!',late:'Otto was late!',cramp:'My arm cramped!',soso:'Hmm …',odd:'Suspicious!',votes:'Votes for Otto',half:'more than half',caught:'Caught!',noMajority:'No majority',nobody:'Nobody is accused',
  round:(n,of)=>`Round ${n} of ${of}`,inRound:(n)=>`in round ${n}`,go:'Let’s go!',games:(n)=>`${n} games`,redraw:'New roles every time',firstGame:'Game 1'},
};

/* ---------- Bühne ---------- */
const curtain=[0,1,2,3].map(i=>`<path d="M${i*36} 0h36c6 200-4 420-${10+i*16} 640h-${36-i*4}C${i*30} 420 ${i*36} 200 ${i*36} 0Z" fill="${i%2?'#6a1b95':'#8527b4'}"/>`).join('')+`<path d="M0 372c50 20 100 14 142-6l-4 18c-46 22-92 24-138 8Z" fill="${GOLD}"/>`;
const swag=[0,1,2].map(i=>{const x=i*427;return `<path d="M${x-10}-10h447c-30 74-120 100-223 100S${x+20} 64 ${x-10}-10Z" fill="${i%2?'#7a21a8':'#8a2bba'}"/><path d="M${x-6} 2C${x+30} 66 ${x+110} 88 ${x+214} 88S${x+400} 66 ${x+433} 2" fill="none" stroke="${GOLD}" stroke-width="8" stroke-dasharray="3 3"/>`}).join('');
const DEFS=`<defs><linearGradient id="hs-bg" x2="0" y2="1"><stop stop-color="#3d1266"/><stop offset="1" stop-color="#6a2a9e"/></linearGradient><linearGradient id="hs-ray" x2="0" y2="1"><stop stop-color="#ffd566" stop-opacity=".62"/><stop offset="1" stop-color="#ffd566" stop-opacity="0"/></linearGradient><linearGradient id="hs-cl" x2="0" y2="1"><stop stop-color="#5d1a88"/><stop offset="1" stop-color="#38104f"/></linearGradient></defs>`;
const rays=(a: number)=>`<g opacity="${a}">${[340,640,940].map((x,i)=>`<path d="M${x-30} 20h60l${150-(i-1)*40} 540h-${360}Z" fill="url(#hs-ray)"/>`).join('')}</g>`;
const table=(who: number[][])=>`<path d="M0 556h1280v164H0Z" fill="url(#hs-cl)"/><path d="M0 548h1280v16H0Z" fill="#9a43c9"/><path d="M0 566h1280" stroke="${GOLD}" stroke-width="7" stroke-dasharray="4 3"/>`+who.map(([i,x])=>`<rect x="${x-46}" y="576" width="92" height="27" rx="6" fill="${GOLD}"/>`+txt(x,596,18,WHO[i].n)).join('');
const STILL=`<rect width="1280" height="720" fill="url(#hs-bg)"/>`;
const FRONT=`${curtain}<g transform="translate(1280 0) scale(-1 1)">${curtain}</g>${swag}`;

function phone(x: number,y: number,s: number,flip: number,faker: boolean,w: Words,task: string){
 const front=flip>.5,wide=Math.abs(1-2*flip);
 const face=faker?w.faker.map((r,i)=>txt(0,-34+i*29,w.fakerSize,r)).join('')+`<path d="${TASH}" transform="translate(0 62) scale(.9)" fill="${INK}"/>`
  :txt(0,-62,14,w.yourTask,INK,700)+w.phone[task].map((r,i)=>txt(0,-28+i*26,20,r)).join('');
 const back=`<rect x="-70" y="-110" width="140" height="220" rx="14" fill="#3a1a5e"/><path d="M0-44l30 44-30 44-30-44Z" fill="${GOLD}"/>`;
 return g(x,y,s,`<g transform="scale(${Math.max(.02,wide).toFixed(3)} 1)"><rect x="-82" y="-124" width="164" height="248" rx="24" fill="#0b0518"/><rect x="-82" y="-124" width="164" height="248" rx="24" fill="none" stroke="#6b5a8c" stroke-width="3"/>${front?`<rect x="-70" y="-110" width="140" height="220" rx="14" fill="${faker?PUR:COLOR[task]}"/>${face}`:back}</g>`);
}
function bubble(x: number,y: number,s: number,str: string){
 const c='#fff';if(s<=0)return'';const w=str.length*11.5+44;
 return g(x,y,s,`<path d="M-12-6l12 24 14-24Z" fill="${c}"/><rect x="${-w/2}" y="-56" width="${w}" height="54" rx="22" fill="${c}"/>`+txt(0,-21,22,str,INK,700));
}
const board=(y: number,w: number,inner: string)=>g(640,y,1,`<path d="M${-w/3}-300v220M${w/3}-300v220" stroke="#d9a441" stroke-width="6"/><rect x="${-w/2}" y="-84" width="${w}" height="168" rx="20" fill="#0b0518"/><rect x="${-w/2+11}" y="-73" width="${w-22}" height="146" rx="12" fill="#fff"/>${inner}`);

const idle=(T: number,i: number)=>({y:Math.sin(T*2.1+i*1.7)*2});
const tags=[[0,250],[1,510],[2,770],[3,1030]];

/* ---------- Szenen: t = Szenen-Uhr, T = Filmzeit, F = Hochstapler ---------- */
interface Shot { t: number; T: number; d: FilmData; w: Words; task: string; F: number[] }
interface Picture { main: string; front?: string; top?: string; dark?: number; tint?: number; tags?: number[][] }
const DRAW: ((s: Shot)=>Picture)[]=[
({t,T,d,w,task,F})=>{
 const dark=p(t,1.2,.25)*(1-p(t,3.7,.35)),hop=Math.floor((t-1.6)/.42)%4;
 const st=(i: number): Pose=>({...idle(T,i),look:t<1.2?Math.sin(T*1.3+i*2)*.5:Math.sin(T*3.2+i*1.9),brow:t>3.7?1:.3,mouth:t<1.2?'smile':'flat',lid:t>3.7?.7:0});
 return {main:[0,1,2,3].map(i=>person(i,st(i))).join(''),dark,
  top:dark>.05?`<g opacity="${dark}">${WHO.map((w,i)=>g(w.x,560+(st(i).y??0),1,eyes({...st(i),lid:.2}))).join('')}${t>1.6&&hop>=0?(d.two?[0,1]:[0]).map(n=>g(WHO[[1,3,0,2][(hop+n)%4]].x,330+Math.sin(t*15)*4,1,txt(0,0,96,'?',GOLD))).join(''):''}</g>`:''};
},
({t,T,d,w,task,F})=>{
 const zoom=p(t,4.7,.7),flip=(i: number)=>p(t,[.9,1.2,3,1.5][i],.45),out=1-p(t,9.5,.45);
 const ph=[0,1,3].map(i=>phone(WHO[i].x,mix(660,190,p(t,.1+i*.1,.6))-zoom*330,.96,flip(i),F.includes(i),w,task)).join('');
 const o=phone(mix(770,330,zoom),mix(mix(660,190,p(t,.3,.6)),184,zoom)-(1-out)*400,mix(.96,1.02,zoom),flip(2),true,w,task);
 const list=d.category==='all'?['hands','number','point']:[d.category];
 const cards=list.map((k,i)=>{const a=pop(t,6.1+i*1.05)*out,n=w.cats[k];return a>0?g(list.length>1?555+i*205:640,196,a,`<rect x="-92" y="-92" width="184" height="184" rx="26" fill="${COLOR[k]}"/>`+pic(k,0,-20,1.55)+(n.length>1?txt(0,56,19,n[0])+txt(0,77,19,n[1]):txt(0,64,21,n[0]))):''}).join('');
 return {main:[0,1,2,3].map(i=>{const seen=flip(i)>.6,fk=F.includes(i);return person(i,{...idle(T,i),lookY:t<4.7?-1:0,look:fk&&t>4.7?-1:t>4.7?Math.sin(T+i)*.6:0,mouth:seen?(fk?'grit':'smile'):'flat',up:fk&&seen?1:0,sweat:fk&&seen?.05+(T*.8%1)*.9:0})}).join(''),front:ph+o+cards};
},
({t,T,d,w,task,F})=>{
 const n=3-Math.floor(t/.5),go=t>=1.5,ot=p(t,3.7,1.3),down=1-p(t,7.1,.35);
 const big=!go?g(640,250,1.25-.35*lim((t%.5)/.2),txt(0,0,190,n,GOLD)):g(640,215,pop(t,1.5)*(t>4.6?mix(1,.7,p(t,4.6,.4)):1)*Math.max(.01,down),`<g transform="rotate(-3)"><rect x="-250" y="-100" width="500" height="142" rx="30" fill="#ffd447"/><rect x="-250" y="30" width="500" height="14" rx="7" fill="#c79e1a"/>${txt(0,12,118,w.now)}</g>`);
 const up=(a: number)=>pop(t,a)*down;
 // je nach Aufgabenart: Hand heben, Finger zeigen oder auf jemanden zeigen
 const act=(i: number,k: number): Pose=>task==='point'?{aim:i===0?1:-1,aimK:k}:task==='number'?{[i===0?'r':'l']:k,fingers:[2,1,2,3][i]}:i===1?{}:{[i===0?'r':'l']:k};
 const late=(i: number): Pose=>({...idle(T,i),...act(i,ot*down),look:t<1.7?0:t<3.7?Math.sin((t-1.7)*4.7+i-2):t<5?-.8:.9*Math.sin(t*1.4+i),lookY:t>5.2?-.8:0,mouth:t<1.6?'flat':t<5?'grit':'o',up:1,sweat:go&&t<5.2?.05+(T*.9%1)*.9:0});
 return {main:person(0,{...idle(T,0),...act(0,up(1.6)),mouth:go?'smile':'flat',look:go?0:.4})
  +person(1,{...idle(T,1),...act(1,up(1.65)),mouth:'flat',lid:.5,brow:-.6,look:t>4.6?.9:0})
  +person(2,late(2))
  +person(3,d.two?late(3):{...idle(T,3),...act(3,up(1.7)),mouth:go?'laugh':'flat',look:t>4.6?-.8:0}),
  front:big+(t>5.3?`<g opacity="${lim((t-5.3)*3)*down}">${[0,1].map(i=>{const a=(t*.7+i*.5)%1;return `<g transform="translate(${835+a*46} ${450-a*70+Math.sin(a*9)*6}) scale(${.8+a*.4})" opacity="${1-a}"><ellipse cx="0" cy="0" rx="8" ry="6" fill="#fff"/><path d="M7 0v-28q10 2 12 12" fill="none" stroke="#fff" stroke-width="4"/></g>`}).join('')}</g>`:''),tint:go?p(t,1.5,.15)*.34*down:0};
},
({t,T,d,w,task,F})=>{
 const out=p(t,6.55,.4),y=mix(-130,172,pop(t,.15))-out*330;
 const b: [number,string,number][]=[[0,w.late,2.7],[2,w.cramp,3.6],[3,w.soso,4.5],[1,w.odd,5.3]];
 return {main:[0,1,2,3].map(i=>person(i,{...idle(T,i),look:t<2.4?(1.5-i)*.5:i==2?Math.sin(T*3):i<2?.9:-.9,lookY:t<2.4?-1:0,brow:t>2.4&&i!=2?1:0,lid:t>2.4&&i!=2?.4:0,up:i==2?1:0,mouth:t<2.4?'o':i==2?'grit':(t>b.find(e=>e[0]==i)![2]&&Math.sin(T*16+i)>0?'o':'flat'),r:i==0?p(t,2.7,.3)*.45*(1-out):0,sweat:i==2&&t>2.5?.05+(T*.9%1)*.9:0})).join(''),
  front:board(y,720,txt(0,-30,22,w.was,'#6e4a8c',700)+txt(0,10,34,w.board[task][0])+txt(0,50,34,w.board[task][1]))+b.map(([i,s,a])=>bubble(WHO[i].x+(i==0?20:i==3?-10:0),338,pop(t,a)*(1-out),s)).join('')};
},
({t,T,d,w,task,F})=>{
 const caught=t>3.9&&t<6.3,next=p(t,6.1,.3),tg=[2,2,1,2],slot=[0,1,0,2];
 const v=[0,1,2,3].map(i=>{const k=p(t,.7+i*.45,.7);if(k<=0||next>=1)return'';const a=WHO[i].x,to=WHO[tg[i]].x+(tg[i]==2?(slot[i]-1)*62:0);
  return g(mix(a,to,k),mix(520,302,k)-Math.sin(k*Math.PI)*90,1-next,`<circle r="28" fill="${WHO[i].vest}" stroke="#fff" stroke-width="5"/><path d="M-11 0l8 9 14-17" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`)}).join('');
 const bar=`<g opacity="${p(t,.4,.3)*(1-next)}">${g(640,150,1,`<rect x="-300" y="-52" width="600" height="104" rx="24" fill="#14062a"/>`+[0,1,2,3].map(i=>`<rect x="${-272+i*138}" y="-6" width="130" height="36" rx="10" fill="${t>1.4+[0,.45,1.35,99][i]?GOLD:'#4b2a78'}"/>`).join('')+`<path d="M1-40v78" stroke="#fff" stroke-width="5" stroke-dasharray="8 6"/>`+txt(-272,-20,20,w.votes,'#fff',700,'start')+txt(272,-20,20,w.half,'#fff',700,'end'))}</g>`;
 const st=pop(t,3.9)*(1-next);
 const stamp=st>0?g(640,160,st,`<g transform="rotate(-5)"><rect x="-270" y="-76" width="540" height="140" rx="26" fill="#4be3a1"/><rect x="-270" y="52" width="540" height="14" rx="7" fill="#23a872"/>${txt(0,30,100,w.caught)}</g>`):'';
 // Gegenbeispiel: jeder tippt auf jemand anderen, daraus werden Fragezeichen
 const fl=p(t,10.9,.45),tg2=[2,3,0,1],fz=p(t,8.9,.5),v2=[0,1,2,3].map(i=>{const k=p(t,6.7+i*.3,.6);if(k<=0||t>11.4)return'';const a=WHO[i].x,to=WHO[tg2[i]].x;
  return g(mix(a,to,k),mix(520,302,k)-Math.sin(k*Math.PI)*70+(fz>.5?Math.sin(T*5+i)*4:0),Math.max(.01,Math.abs(1-2*fz))*(1-p(t,10.9,.4)),fz>.5?txt(0,26,76,'?',GOLD):`<circle r="28" fill="${WHO[i].vest}" stroke="#fff" stroke-width="5"/><path d="M-11 0l8 9 14-17" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`)}).join('');
 const bo=next>0?v2+board(mix(-120,168,pop(t,6.15))-p(t,d.rounds===1?10.4:12.1,.35)*330,600,`<g transform="scale(1 ${Math.max(.02,Math.abs(1-2*fl)).toFixed(2)})">${fl>.5?txt(0,20,58,w.round(2,d.rounds)):txt(0,-6,50,w.noMajority)+txt(0,40,28,w.nobody,'#6e4a8c',700)}</g>`):'';
 return {main:[0,1,2,3].map(i=>person(i,{...idle(T,i),look:i==2?(caught?0:Math.sin(T*2)):next>.5?Math.sin(T*2.4+i*2):i<2?.9:-.9,mouth:caught?(i==2?'o':'laugh'):next>.5&&i==2?'smile':fz>.5&&t<11?'o':'flat',up:i==2&&!next?1:0,brow:i!=2&&!caught&&fz<.5?.8:0,l:caught&&i!=2?.95*pop(t,4+i*.1)*(1-next):0,r:caught&&i!=2?.95*pop(t,4.1+i*.1)*(1-next):0,fall:i==2?p(t,4.2,.8)*(1-next):0,sweat:i==2&&t<4?.05+(T*.9%1)*.9:0})).join(''),
  front:v+(st>0?'':bar)+stamp+bo};
},
({t,T,d,w,task,F})=>{
 const nt=p(t,3.2,.5),xs=[200,430,0,660];
 const b=(d.rounds===1?[]:d.bonus.slice(0,d.rounds)).map((n,i)=>{const h=n/d.bonus[0]*150,k=pop(t,.35+i*.7);return k>0?`<g opacity="${1-nt*.55}">${g(230+i*200,300,1,`<rect x="-80" y="${-h*k}" width="160" height="${h*k}" rx="16" fill="${['#ffd447','#ffb52e','#ff8f4a'][i]}"/>`+(k>.8?txt(0,-h/2+4,38,'+'+n)+txt(0,-14,18,w.inRound(i+1),INK,700):''))}</g>`:''}).join('');
 const ox=mix(905,1125,lim((t-3.4)/2.9)),step=Math.abs(Math.sin(t*6))*9;
 const left=[0,1,3].filter(i=>!F.includes(i)),away=F.map((i,n)=>[i,ox-n*200]);
 const who=left.map(i=>person(i,{...idle(T,i),x:xs[i],y:-Math.abs(Math.sin(T*6+i))*9*(1-nt),l:.95*(1-nt),r:.95*(1-nt),mouth:nt>.5?'o':'laugh',look:nt>.5?.9:0,up:nt})).join('');
 return {main:who+(nt>0?`<g opacity="${nt}"><path d="M790 0h490v560H730Z" fill="#160b3d"/><circle cx="1080" cy="190" r="50" fill="#ffe9ae"/><circle cx="1100" cy="178" r="44" fill="#160b3d"/>${[[850,170],[930,240],[980,140],[1150,280]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3.5" fill="#fff"/>`).join('')}</g>`+away.map(([i,x])=>x<790?'':g(x,560-step,nt,`<g transform="translate(-120 -96)"><path d="M-12-66q12 14 24 0l10 16H-22Z" fill="#b98035"/><path d="M-22-50C-70-10-62 62 0 62S70-10 22-50Z" fill="#d9a04a"/><path d="M22-50C70-10 62 62 0 62c44-22 42-72 22-112Z" fill="${INK}" opacity=".18"/><path d="M-22-50h44" stroke="${INK}" stroke-width="6"/>${txt(-14,20,25,'+'+d.escaped)}</g>`)+person(i,{x,y:-step,look:-.9,mouth:'smile',brow:.5,l:.12})).join(''):''),front:b,tags:left.map(i=>[i,xs[i]]).concat(nt>.5?away.filter(([,x])=>x>=790):[])};
},
({t,T,d,w})=>{
 const hop=Math.floor(t/.38)%4;
 return {main:[0,1,2,3].map(i=>person(i,{...idle(T,i),look:Math.sin(T*3+i*1.9),mouth:'smile',brow:.6})).join(''),
  front:board(mix(-130,168,pop(t,.05))-p(t,4.1,.35)*330,620,txt(0,-4,54,w.games(d.games))+txt(0,42,28,w.redraw,'#6e4a8c',700))+(t<4.1?(d.two?[0,1]:[0]).map(n=>g(WHO[[1,3,0,2][(hop+n)%4]].x,334+Math.sin(t*15)*4,1,txt(0,0,76,'?',GOLD))).join(''):'')};
},
];

export const FILM_SOUNDS=[{scene:2,at:0.01,play:'beep'},{scene:2,at:.5,play:'beep'},{scene:2,at:1,play:'beep'},{scene:2,at:1.5,play:'go'},{scene:3,at:.15,play:'whoosh'},{scene:4,at:3.9,play:'stamp'},{scene:4,at:10.9,play:'whoosh'}];

export function drawFilm({scene,at,clock,outro,data,lang}: {scene: number;at: number;clock: number;outro: number;data: FilmData;lang: string}){
 const w=WORDS[lang]??WORDS.en,task=data.category==='all'?'hands':data.category;
 const r=DRAW[scene]({t:at,T:clock,d:data,w,task,F:data.two?[2,3]:[2]});
 const close=p(outro,0,.7),L=mix(-660,0,close),R=mix(1280,640,close);
 const drop=close>0?`<rect x="${L}" width="660" height="720" fill="#7a21a8"/><rect x="${R}" width="660" height="720" fill="#8a2bba"/>${[0,1,2,3,4,5,6].map(k=>`<rect x="${L+k*94}" width="34" height="720" fill="#5d1a88"/><rect x="${R+k*94}" width="34" height="720" fill="#6a1b95"/>`).join('')}`
  +(outro>.5?g(640,360,pop(outro,.5),txt(0,-10,92,w.go,GOLD)+txt(0,56,36,(data.games>1?`${w.firstGame} · `:'')+w.round(1,data.rounds),'#fff',700)):''):'';
 return `<svg viewBox="0 0 1280 720" width="100%" height="100%" style="display:block" font-family="'Bricolage Grotesque','Arial Rounded MT Bold','Trebuchet MS',sans-serif">${DEFS}${STILL}${rays(r.dark?1-r.dark:1)}${r.tint?`<rect width="1280" height="720" fill="#ffd447" opacity="${r.tint}"/>`:''}${r.main}${table(r.tags||tags)}${FRONT}${r.dark?`<rect width="1280" height="720" fill="#0c0418" opacity="${(r.dark*.95).toFixed(2)}"/>`:''}${r.top||''}${r.front||''}${drop}</svg>`;
}
