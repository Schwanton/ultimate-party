/**
 * Bilder des Erklär-Films: Die Schafe laufen ein Beispielrennen, die Mitspieler sind nur als Handys zu sehen.
 * Jedes Bild hängt nur von Szene und Zeit ab, deshalb lassen sich Pause und „Von vorn“ einfach über die Uhr lösen.
 */

import { CREAM, GOLD, img, INK, KEYS, offsets, poseFor, SIGNS, SOUNDS, WOOL } from './figuren';
import { BET_VALUES, TIP_VALUES } from './rules';
import { size, stone } from './tv';

const [R,B,G,Y,W]=[0,1,2,3,4];

interface Words { names: string[]; leg: string; turn: string; ring: string; tip: string; tile: string; bet: string; wrong: string; winner: string; last: string; done: string; go: string }
const WORDS: Record<string,Words>={
 de:{names:['Rosi','Bert','Gerti','Goldie','Wolke'],leg:'Etappe',turn:'Du bist dran',ring:'Glocke läuten +1',tip:'Etappentipp',tile:'Klee oder Matsch',bet:'Rennwette',wrong:'falsch −1',winner:'Sieger',last:'Letzter',done:'Etappe geschafft!',go:'Los geht’s!'},
 en:{names:['Rosie','Bert','Gertie','Goldie','Cloud'],leg:'Leg',turn:'Your turn',ring:'Ring the bell +1',tip:'Leg tip',tile:'Clover or mud',bet:'Race bet',wrong:'wrong −1',winner:'Winner',last:'Last',done:'Leg finished!',go:'Let’s go!'},
};
/** Sprache des Bildes, das gerade gezeichnet wird */
let w=WORDS.de;

/** Feste Vorlagen: Die Bilder liegen einmal im Dokument, jedes Einzelbild verweist nur darauf und nichts lädt neu. */
const image=(name: string,x: number,y: number,wide: number,high: number)=>`<image id="wk-${name}" x="${x}" y="${y}" width="${wide}" height="${high}" href="${img(name)}"/>`;
export const FILM_DEFS=`<style>@font-face{font-family:'Lilita One';src:url(/game/wollkenkratzer/schriften/lilita-one.woff2) format('woff2')}</style>`
 +['fest','buehne','ziel'].map(n=>image(n,0,0,1280,720)).join('')+['klee','matsch'].map(n=>image(n,-124,-56,248,112)).join('')+image('glocke',-120,-10,240,260)
 +KEYS.flatMap(k=>['steh','last','staun','sitz','sitzlast','sitzstaun','lauf'].map(q=>image(`${k}-${q}`,-118,-215,260,235))).join('')
 +`<g id="wk-blatt"><path d="M2 6Q4 18 12 26" stroke="${INK}" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M2 6Q4 18 12 26" stroke="#2E9B57" stroke-width="4.5" fill="none" stroke-linecap="round"/>${[45,135,225,315].map(a=>`<path d="M0 0C-20-6-20-26-8-26Q-2-26 0-20Q2-26 8-26C20-26 20-6 0 0Z" transform="rotate(${a}) scale(.85)" fill="#5BE08A" stroke="${INK}" stroke-width="4.5" stroke-linejoin="round"/>`).join('')}<circle r="4" fill="#B9FFC9"/></g>`;

/** Leise unter der Stimme, deshalb nur an den wichtigen Stellen */
export const FILM_SOUNDS=[
 {scene:1,at:1.4,play:SOUNDS.hop},{scene:1,at:2.05,play:SOUNDS.hop},{scene:1,at:5.6,play:SOUNDS.hop},
 {scene:2,at:3.55,play:SOUNDS.bell},{scene:2,at:6.55,play:SOUNDS.hop},{scene:2,at:7.1,play:SOUNDS.hop},
 {scene:4,at:2.85,play:SOUNDS.boing},{scene:4,at:5.17,play:SOUNDS.splat},{scene:4,at:6.6,play:SOUNDS.pay},
 {scene:6,at:2.7,play:SOUNDS.bell},{scene:6,at:4.1,play:SOUNDS.pay},{scene:7,at:1.7,play:'ding'},
];

const lim=(x:number,a=0,b=1)=>Math.min(b,Math.max(a,x));
const ez=(x:number)=>x*x*(3-2*x);
const p=(t:number,a:number,d:number)=>ez(lim((t-a)/d));
const pop=(t:number,a:number)=>{const x=lim((t-a)/.45);return x<=0?0:1+2.2*Math.pow(x-1,3)+1.2*Math.pow(x-1,2)};
const mix=(a:number,b:number,k:number)=>a+(b-a)*k;
const g=(x:number,y:number,s:number,inner:string,rot=0)=>s<=0?'':`<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})${rot?` rotate(${rot.toFixed(1)})`:''}${s!==1?` scale(${s.toFixed(3)})`:''}">${inner}</g>`;
const txt=(x:number,y:number,s:number,str:string|number,fill=INK,edge=0,anchor='middle')=>`<text x="${x}" y="${y}" font-size="${s}" fill="${fill}" text-anchor="${anchor}"${edge?` stroke="${INK}" stroke-width="${edge}" stroke-linejoin="round" paint-order="stroke"`:''}>${str}</text>`;
const pic=(id:string,x:number,y:number,sx=1,sy=sx,rot=0)=>`<use href="#wk-${id}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)})"/>`;
const klee=(x:number,y:number,s:number,rot=0)=>pic('blatt',x,y,s,s,rot);
const badge=(i:number,x:number,y:number,r:number)=>g(x,y,1,`<circle r="${r}" fill="${WOOL[i]}" stroke="${INK}" stroke-width="3"/><path d="${SIGNS[i]}" fill="${INK}" transform="scale(${r/24})"/>`);
const wood=(x:number,y:number,w:number,h:number)=>`<rect x="${x}" y="${y+5}" width="${w}" height="${h}" rx="16" fill="#140828" opacity=".55"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16" fill="#8f5a33" stroke="${INK}" stroke-width="4"/><rect x="${x+5}" y="${y+4}" width="${w-10}" height="5" rx="2.500" fill="#FFE2AA" opacity=".4"/>`;
/** Flug von a nach b mit Bogen; nichts vor dem Start und nach der Ankunft */
type Point=[number,number];
const fly=(t:number,at:number,d:number,a:Point,b:Point,arc:number,draw:(x:number,y:number,k:number)=>string)=>{const x=(t-at)/d;if(x<=0||x>=1)return'';const k=ez(x);return draw(mix(a[0],b[0],k),mix(a[1],b[1],k)-Math.sin(x*Math.PI)*arc,k)};

/* ---------- Schafe ---------- */
type Stacks=Record<number,number[]>;
interface Place { x:number; y:number; s:number; ox:number; oy:number; level:number; count:number }
interface Step { at:number; d:number; group:number[]; a:Place[]; b:Place[] }
interface Course { first:Place[]; steps:Step[] }
/** Beginn, Dauer, Schaf, Zielfeld; true = schiebt sich unter den Turm */
type Move=[number,number,number,number,true?];
const layout=(stacks:Stacks)=>{const out:Place[]=[];for(const[f,st]of Object.entries(stacks))offsets(st).forEach((o,l)=>out[st[l]]={x:stone(+f)[0],y:stone(+f)[1]-2,s:size(+f),ox:o.x,oy:o.y,level:l,count:st.length});return out};
/** Rennverlauf aus Zügen vorab ausrechnen */
function course(start:Stacks,moves:Move[]):Course{
 const st:Stacks=structuredClone(start),steps:Step[]=[];
 for(const[at,d,s,to,under]of moves){
  const a=layout(st),from=Number(Object.keys(st).find(f=>st[+f].includes(s))),i=st[from].indexOf(s),group=st[from].splice(i);
  if(!st[from].length)delete st[from];
  st[to]=under?[...group,...(st[to]||[])]:[...(st[to]||[]),...group];
  steps.push({at,d,group,a,b:layout(st)});
 }
 return{first:layout(start),steps};
}
function flock(pl:Course,t:number,T:number,o:{wow?:number[];duck?:number[]}={}){
 let i=pl.steps.length-1;while(i>=0&&pl.steps[i].at>t)i--;
 const m:Step|undefined=pl.steps[i],x=m?lim((t-m.at)/m.d):1,k=ez(x),moving=m&&x<1,b=m?m.b:pl.first;
 const list=b.map((e,s)=>{
  const a=m&&moving?m.a[s]:e,run=!!(m&&moving&&m.group.includes(s)),v=(n:'x'|'y'|'s'|'ox'|'oy')=>mix(a[n],e[n],k);
  return{s,run,x:v('x'),y:v('y'),sc:v('s'),ox:v('ox'),oy:v('oy'),lift:run?Math.sin(x*Math.PI)*52:0,level:run?m!.a[s].level-Math.min(...m!.group.map(q=>m!.a[q].level)):e.level,count:run?m!.group.length:e.count,top:run?1:0,base:e.level};
 }).sort((a,b)=>a.top-b.top||b.base-a.base);
 const shade=list.filter(e=>e.level===0).map(e=>`<ellipse cx="${e.x.toFixed(1)}" cy="${(e.y+1).toFixed(1)}" rx="${88*e.sc}" ry="${11*e.sc}" fill="#12082b" opacity=".45"/>`).join('');
 return shade+list.map(e=>{
  const breathe=Math.sin(T*2.6+e.s*1.7)*.012,q=e.run?(x<.12||x>.88?.1:-.05):0,duck=(o.duck||[]).includes(e.s)?.16:0,sway=e.count>2&&e.level?Math.sin(T*2.8)*e.level*2.2:0;
  return pic(`${KEYS[e.s]}-${poseFor(e.run?e.level:e.base,e.count,{run:e.run,wow:(o.wow||[]).includes(e.s)})}`,e.x+(e.ox+sway)*e.sc,e.y+e.oy*e.sc-e.lift*e.sc*1.5+duck*30,e.sc*(1+q+duck),e.sc*(1-q-duck+breathe));
 }).join('');
}
const spotOf=(pl:Course,s:number):Point=>{const e=(pl.steps.at(-1)?.b||pl.first)[s];return[e.x+e.ox*e.s,e.y+e.oy*e.s]};

/* ---------- Welt mit Kamera ---------- */
const cam=(cx:number,z:number,gy=556)=>({at:(x:number,y:number):Point=>[640+(x-cx)*z,gy+(y-604)*z],wrap:(s:string)=>`<rect width="1280" height="720" fill="#1d4a45"/><g transform="translate(${640-cx*z} ${gy-604*z}) scale(${z})"><use href="#wk-fest"/>${s}</g>`});
const tile=(kind:string,f:number,s:number,who:number,sign:number)=>{if(s<=0)return'';const[x,y]=stone(f),w=172*size(f);return pic(kind,x,y,w/248*s,w/248*s)+g(x+w*.42,y-14,Math.min(1,sign),`<rect x="-3" y="-38" width="7" height="46" fill="#B5753F" stroke="${INK}" stroke-width="2"/>`+face(who,0,-46,15))};
const splash=(t:number,at:number,x:number,y:number,kind:string)=>{const k=(t-at)/.8;if(k<=0||k>=1)return'';return Array.from({length:16},(_,i)=>{const a=i/16*Math.PI*2,r=(60+(i%4)*26)*ez(k),px=x+Math.cos(a)*r,py=y-Math.sin(k*Math.PI)*(50+(i*7%5)*18)+Math.sin(a)*r*.3;return kind==='klee'?klee(px,py,.28*(1-k*.5),i*50+k*200):`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${(6+i%4*3)*(1-k*.4)}" fill="${i%3?'#6B4028':'#8A5636'}" stroke="${INK}" stroke-width="2.500"/>`}).join('')};

/* ---------- Mitspieler: nur als Handys ---------- */
const WHO=[{n:'Alma',c:'#FF9BE0'},{n:'Otto',c:'#7FE3FF'},{n:'Emil',c:'#C6F26B'}],CARD:Point[]=[[420,104],[680,104],[940,104]];
const face=(i:number,x:number,y:number,r:number)=>g(x,y,1,`<circle r="${r}" fill="${WHO[i].c}" stroke="${INK}" stroke-width="3"/>`+txt(0,r*.4,r*1.15,WHO[i].n[0]));
const slip=(s:number,x:number,y:number,label:number,o=1,bad=false)=>g(x,y,o,`<rect x="-35" y="-17" width="70" height="34" rx="6" fill="${bad?'#D9CDBA':WOOL[s]}" stroke="${INK}" stroke-width="3"/><path d="${SIGNS[s]}" transform="translate(-16 0) scale(.72)" fill="${INK}"/>`+txt(14,9,24,label));
const bellChip=(x:number,y:number,o=1)=>g(x,y,o,pic('glocke',-16,-18,.15)+txt(14,9,24,'+1',CREAM));
/** Handy im Querformat: Name, Kleeblätter, darunter was in dieser Etappe offen ist */
const handy=(i:number,money:number,chips='',o:{y?:number;s?:number;glow?:boolean}={})=>{const[x,y]=CARD[i];return g(x,y+(o.y||0),o.s??1,`<rect x="-116" y="-78" width="232" height="156" rx="24" fill="#0b0518"/><rect x="-116" y="-78" width="232" height="156" rx="24" fill="none" stroke="${o.glow?GOLD:'#6b5a9c'}" stroke-width="${o.glow?6:3}"/><rect x="-104" y="-66" width="208" height="132" rx="14" fill="#33246E"/>`+face(i,-76,-34,20)+txt(-49,-26,25,WHO[i].n,'#fff',0,'start')+txt(60,-22,34,money,GOLD,0,'end')+klee(80,-35,.55)+chips)};
/** Schild mit der Etappe und den fünf Köpfen */
const legSign=(x:number,y:number,s:number,n:number,ticks:number[],title='')=>g(x,y,s,wood(-118,-62,236,124)+txt(0,-22,title?25:31,title||w.leg+' '+n,CREAM)+[0,1,2,3,4].map(i=>{const k=ticks[i]||0;return badge(i,-88+i*44,22,18)+(k?g(-88+i*44+9,34,k,`<circle r="12" fill="#2fae5e" stroke="${INK}" stroke-width="3"/><path d="M-5 0l4 4 7-8" fill="none" stroke="#fff" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round"/>`):'')}).join(''));
const crown=(x:number,y:number,s:number)=>g(x,y,s,`<path d="M-30 14L-36-20L-15-4L0-28L15-4L36-20L30 14Z" fill="${GOLD}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><circle cy="4" r="5" fill="#EC4B55"/>`);
/** Abreißblock für den Etappentipp */
const page=(s:number,v:number)=>`<rect x="-78" y="-96" width="156" height="192" rx="6" fill="${CREAM}" stroke="${INK}" stroke-width="4"/><rect x="-76" y="-94" width="152" height="104" fill="${WOOL[s]}"/><path d="M-76 11H76" stroke="${INK}" stroke-width="4" stroke-dasharray="10 7"/>`+pic(KEYS[s]+'-steh',-6,4,.42)+txt(0,36,24,w.names[s])+txt(-14,82,44,v)+klee(26,67,.62);
const pad=(x:number,y:number,o:number,s:number,values:number[])=>o<=0?'':g(x,mix(-260,y,o),1,wood(-94,-114,188,228)+values.map((v,i)=>g(i*4-4,i*5-4,1,page(s,v))).reverse().join('')+`<rect x="-94" y="-118" width="188" height="26" rx="9" fill="#6a48b4" stroke="${INK}" stroke-width="4"/>`);
const secret=(x:number,y:number,s:number,rot=0)=>g(x,y,s,`<rect x="-42" y="-55" width="84" height="110" rx="10" fill="#6A48B4" stroke="${INK}" stroke-width="5"/><rect x="-34" y="-47" width="68" height="94" rx="6" fill="none" stroke="${CREAM}" stroke-width="4"/>`+txt(0,20,58,'?',GOLD,7),rot);
const finger=(x:number,y:number,s:number)=>g(x,y,s,`<path d="M-10 0V46Q-30 34-36 46Q-26 78-8 96H34Q48 74 44 40Q40 30 32 36Q28 26 20 32Q14 24 10 30V0A10 10 0 0 0-10 0Z" fill="#e0a878" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`);

/* ---------- Rennverlauf (mit den echten Regeln durchgerechnet) ---------- */
const P2=course({1:[W],3:[Y,B],4:[R],5:[G]},[[.9,.5,B,4],[1.45,.6,B,5],[4.9,.7,G,6]]);
const P3=course({1:[W],3:[Y],4:[R],6:[G,B]},[[6.1,.45,Y,4],[6.6,.5,Y,5]]);
const P4=course({1:[W],4:[R],5:[Y],6:[G,B]},[]);
const P5=course({1:[W],4:[R],5:[Y],6:[G,B]},[[2.4,.45,W,2],[3.15,.6,W,3],[3.95,.38,R,5],[4.35,.38,R,6],[4.75,.42,R,7],[5.4,.65,R,6,true]]);
const P7=course({3:[W],5:[Y],6:[R,G,B]},[]);
const TICK3=[0,1,1,1,0];
const chipA=(k=1)=>slip(B,-60,34,TIP_VALUES[0],k),chipO=(k=1)=>slip(B,-60,34,TIP_VALUES[1],k),chipE=(k=1)=>slip(W,-60,34,TIP_VALUES[0],k);

/* ---------- Szenen: t = Szenen-Uhr, T = Filmzeit ---------- */
const DRAW:((t:number,T:number)=>string)[]=[
(t,T)=>{
 const xs=[136,381,626,871,1116];
 const sheep=[4,3,2,1,0].map(i=>{const a=.1+(4-i)*.22,x=lim((t-a)/1.15),run=x<1,wow=t>2.6&&t<4.4,X=mix(-160,xs[i],x<1?1-(1-x)*(1-x):1);
  const hop=run?Math.abs(Math.sin(x*Math.PI*4))*34:t>4.9?Math.abs(Math.sin(t*5+i))*14*p(t,4.9,.5):0;
  return`<ellipse cx="${X}" cy="590" rx="92" ry="12" fill="#12082b" opacity=".4"/>`+pic(`${KEYS[i]}-${run?'lauf':wow?'staun':'steh'}`,X,590-hop,1.02,1.02*(1+Math.sin(T*2.6+i)*.012))}).join('');
 const tag=1-p(t,2.2,.3);
 const tags=xs.map((x,i)=>{const k=pop(t,1.2+(4-i)*.13)*tag;return k>0?g(x,338,k,`<rect x="-68" y="-27" width="136" height="50" rx="14" fill="${CREAM}" stroke="${INK}" stroke-width="4"/>`+badge(i,-44,-2,16)+txt(18,8,26,w.names[i])):''}).join('');
 const rain=t>4.5?Array.from({length:26},(_,i)=>{const a=4.5+i*.075,x=(t-a)/.8;if(x<=0||x>=1)return'';const w=i%5<2?0:i%5<4?1:2;return klee(CARD[w][0]+80+Math.sin(i*9)*150*(1-x),-40+x*x*110,.55*(1-x*.4),i*40+x*260)}).join(''):'';
 const c=p(t,5,1.7),money=[mix(3,31,c),mix(3,24,c),mix(3,17,c)].map(Math.round);
 return'<use href="#wk-buehne"/>'+sheep+tags+[0,1,2].map(i=>handy(i,money[i],'',{y:-220*(1-p(t,2.4+i*.12,.5)),glow:i===0&&t>6.7,s:i===0?1+.08*pop(t,6.7):1})).join('')+rain+(t>6.7?crown(CARD[0][0]-76,CARD[0][1]-72,pop(t,6.8)*.8):'');
},
(t,T)=>{
 const c=cam(620,mix(1.4,1.55,p(t,.2,3)));
 const wow=t<1.4?[]:t<2.6?[G]:t>5.6&&t<6.6?[B]:[];
 const top=c.at(...spotOf(P2,B)),low=c.at(...spotOf(P2,G));
 const rank=(n:string,x:number,y:number,k:number,col:string)=>g(x,y,k,`<rect x="-34" y="-26" width="68" height="52" rx="14" fill="${col}" stroke="${INK}" stroke-width="4"/>`+txt(0,13,36,n));
 return c.wrap(flock(P2,t,T,{wow,duck:t>2.05&&t<2.35?[G]:[]}))+(t>7.3?crown(top[0]+26,top[1]-178,pop(t,7.5))+rank('1.',top[0]+158,top[1]-70,pop(t,7.8),GOLD)+rank('2.',low[0]+158,low[1]-46,pop(t,8.2),CREAM):'');
},
(t,T)=>{
 const c=cam(514,1.35),hot=t<.5?-1:t<2.7?Math.min(3,Math.floor((t-.5)/.55)):0,press=t>3.5&&t<3.75;
 const row=(i:number,y:number,icon:string,name:string)=>g(0,y,hot===i?1.05:1,`<rect x="-126" y="-34" width="252" height="68" rx="12" fill="${CREAM}" stroke="${hot===i?GOLD:INK}" stroke-width="${hot===i?7:4}"/><path d="M-66-32V32" stroke="${INK}" stroke-width="4" stroke-dasharray="8 6"/>${icon}`+txt(-54,8,23,name,INK,0,'start'));
 const swing=t>3.55&&t<5?Math.sin((t-3.55)*11)*24*(1-(t-3.55)/1.45):0;
 const phone=g(186,mix(900,312,p(t,0,.5)),1,`<rect x="-152" y="-292" width="304" height="584" rx="38" fill="#0b0518" stroke="#6b5a9c" stroke-width="3"/><rect x="-138" y="-278" width="276" height="556" rx="26" fill="#33246E"/>`+txt(-122,-236,27,w.turn,'#fff',0,'start')+txt(98,-234,32,3,GOLD,0,'end')+klee(116,-246,.5)
  +g(0,-100,(hot===0?1.05:1)*(press?.93:1),`<circle r="104" fill="#FFBE50" opacity="${hot===0?.45:.18}"/>`+pic('glocke',0,-122,.62,.62,swing)+`<rect x="-122" y="52" width="244" height="54" rx="27" fill="${GOLD}" stroke="${INK}" stroke-width="${hot===0?6:4}"/>`+txt(-14,88,25,w.ring)+klee(101,79,.38))
  +row(1,58,slip(B,-96,0,5,.72),w.tip)+row(2,138,klee(-96,0,.72),w.tile)+row(3,218,g(-96,0,.44,`<rect x="-42" y="-55" width="84" height="110" rx="10" fill="#6A48B4" stroke="${INK}" stroke-width="6"/>`+txt(0,20,58,'?',GOLD,7)),w.bet));
 const show=p(t,3.7,.3)*(1-p(t,5.9,.3));
 const bell=show>0?`<rect x="352" width="928" height="720" fill="#0c0426" opacity="${show*.6}"/>`+(t<4.85?g(830,190,show,pic('glocke',0,0,1.15,1.15,swing*1.1)):'')
  +(t>4.75?g(740,300,pop(t,4.75)*show,`<rect x="-75" y="-75" width="150" height="150" rx="30" fill="${INK}"/><rect x="-67" y="-67" width="134" height="134" rx="24" fill="${WOOL[Y]}"/><path d="${SIGNS[Y]}" fill="${INK}" transform="translate(0 3) scale(2.600)"/>`,(1-p(t,4.75,.5))*200)+g(930,300,pop(t,5.05)*show,`<rect x="-75" y="-75" width="150" height="150" rx="30" fill="${INK}"/><rect x="-67" y="-67" width="134" height="134" rx="24" fill="${WOOL[Y]}"/><circle cx="-30" cy="-30" r="16" fill="${INK}"/><circle cx="30" cy="30" r="16" fill="${INK}"/>`,(1-p(t,5.05,.5))*-260):''):'';
 const y=c.at(...spotOf(P3,Y));
 return c.wrap(flock(P3,t,T,{wow:t>4.9&&t<6.1?[Y]:t>3.6&&t<4.6?[R,Y,W]:[]}))+bell+phone+(t>2.9&&t<4.3?finger(196,mix(560,300,p(t,3,.45))+(press?-8:0)+p(t,3.9,.4)*300,1):'')
  +fly(t,7.1,.75,[y[0],y[1]-120],[286,66],90,(X,Y2,k)=>klee(X,Y2,1.1-k*.5,k*360))+(t>7.8?g(292,70,pop(t,7.8),`<circle r="36" fill="${GOLD}" stroke="${INK}" stroke-width="5"/>`+txt(0,12,34,'+1')):'');
},
(t,T)=>{
 const c=cam(560,1.25,560),out=p(t,6.6,.4);
 const a=t<1.7,o=t<4.1;
 const values=TIP_VALUES.slice(a?0:o?1:2);
 const rip=(at:number,from:Point,to:Point,s:number,v:number)=>fly(t,at,.8,from,to,60,(X,Y2,k)=>g(X,Y2,mix(1,.26,k),page(s,v),mix(-4,-12,k)));
 const at=(i:number):Point=>[CARD[i][0]-60,CARD[i][1]+34];
 return c.wrap(flock(P4,t,T,{wow:t>1&&t<2.4?[B]:t>5.3?[W]:[]}))+legSign(146,86,1,1,TICK3)
  +handy(0,3,(t>2.5?chipA(pop(t,2.45)):'')+bellChip(34,34),{glow:t>.8&&t<2.7})+handy(1,3,t>4.9?chipO(pop(t,4.85)):'',{glow:t>3.5&&t<5})+handy(2,3,t>6?chipE(pop(t,5.95)):'',{glow:t>5.1})
  +pad(730,330,p(t,.2,.45)-out,B,values)+pad(430,330,p(t,4.5,.4)-out,W,TIP_VALUES.slice(t<5.2?0:1))
  +rip(1.7,[726,326],at(0),B,TIP_VALUES[0])+rip(4.1,[726,326],at(1),B,TIP_VALUES[1])+rip(5.2,[426,326],at(2),W,TIP_VALUES[0])
  +(t>6.1?g(CARD[2][0]+40,CARD[2][1]+66,pop(t,6.1),`<rect x="-82" y="-24" width="164" height="48" rx="12" fill="#EC4B55" stroke="${INK}" stroke-width="4"/>`+txt(0,11,28,w.wrong,'#fff'),-5):'');
},
(t,T)=>{
 const c=cam(580,1.35),kl=c.at(...stone(2)),ma=c.at(...stone(7));
 const tick=[p(t,5.2,.2),1,1,1,p(t,2.9,.2)];
 const kSpring=t>2.85&&t<3.2?1.15:1,duck=t>2.85&&t<3.15?[W]:t>5.17&&t<5.4?[R]:[];
 return c.wrap(tile('klee',2,pop(t,1)*kSpring,0,pop(t,1.2))+tile('matsch',7,pop(t,1.8),1,pop(t,2))+flock(P5,t,T,{duck,wow:t>2.8&&t<3.8?[W]:t>5&&t<6?[R]:[]})+splash(t,1,...stone(2),'klee')+splash(t,3.15,...stone(2),'klee')+splash(t,1.8,...stone(7),'matsch')+splash(t,5.17,...stone(7),'matsch'))
  +legSign(146,86,1,1,tick)
  +handy(0,t>6.6?4:3,chipA()+bellChip(34,34),{glow:t<1.1||(t>5.8&&t<7.2)})+handy(1,t>7?4:3,chipO(),{glow:(t>1&&t<1.9)||(t>6.2&&t<7.6)})+handy(2,3,chipE())
  +fly(t,.3,.75,CARD[0],kl,40,(X,Y2,k)=>klee(X,Y2,mix(.8,1.6,Math.sin(k*3)),k*700))
  +fly(t,1.05,.8,CARD[1],ma,40,(X,Y2,k)=>g(X,Y2,mix(.5,1,k),`<path d="M-40-20Q-20-48 14-40Q46-30 42 4Q38 40 0 40Q-44 38-40-20Z" fill="#6B4028" stroke="${INK}" stroke-width="5"/><circle cx="-10" cy="-14" r="9" fill="#A9724A"/>`,k*400))
  +fly(t,5.8,.8,kl,[CARD[0][0]+80,CARD[0][1]-35],50,(X,Y2,k)=>klee(X,Y2,1.3-k*.7,k*540))+fly(t,6.2,.8,ma,[CARD[1][0]+80,CARD[1][1]-35],50,(X,Y2,k)=>klee(X,Y2,1.3-k*.7,k*540))
  +(t>6.6?g(CARD[0][0]+116,CARD[0][1]-60,pop(t,6.6),`<circle r="27" fill="${GOLD}" stroke="${INK}" stroke-width="4"/>`+txt(0,10,27,'+1')):'')+(t>7?g(CARD[1][0]+116,CARD[1][1]-60,pop(t,7),`<circle r="27" fill="${GOLD}" stroke="${INK}" stroke-width="4"/>`+txt(0,10,27,'+1')):'');
},
(t,T)=>{
 const L:Point=[360,322],Rr:Point=[920,322],bets:[number,number,Point][]=[[.9,0,L],[2.2,1,L],[3.4,2,Rr]];
 const pile=(P:Point,name:string,k:number)=>g(P[0],P[1],pop(t,k),`<rect x="-56" y="-70" width="112" height="140" rx="14" fill="none" stroke="${CREAM}" stroke-width="4" stroke-dasharray="12 9" opacity=".7"/>`+g(0,104,1,wood(-82,-24,164,48)+txt(0,11,30,name,CREAM)));
 const done=bets.filter(b=>t>=b[0]+.9);
 return`<use href="#wk-buehne"/><rect width="1280" height="720" fill="#0c0426" opacity="${.62*p(t,0,.6)}"/>`
  +[0,1,2,3,4].map(i=>pic(`${KEYS[i]}-${t>.9?'staun':'steh'}`,176+i*232,600-Math.abs(Math.sin(T*1.7+i*1.3))*8,.8*(i<(t<3.2?1:t<4.7?4:2)?1:-1),.8)).join('')
  +pile(L,w.winner,.2)+pile(Rr,w.last,.35)
  +[0,1,2].map(i=>handy(i,i<2?4:3,i===0?chipA()+bellChip(34,34):i===1?chipO():chipE(),{glow:t>bets[i][0]-.3&&t<bets[i][0]+.9})).join('')
  +done.map((b,i)=>secret(b[2][0]+(b[1]===1?7:0),b[2][1]-(b[1]===1?6:0),1,b[1]===1?6:-3)).join('')
  +bets.map(b=>fly(t,b[0],.9,CARD[b[1]],b[2],30,(X,Y2,k)=>secret(X,Y2,mix(.4,1,k),k*360))).join('')
  +BET_VALUES.map((v,i)=>{const k=pop(t,4.8+i*.22),r=[46,37,31,27,24][i],x=[502,591,665,729,786][i];return g(x,322,k,`<circle r="${r}" fill="${i?CREAM:GOLD}" stroke="${INK}" stroke-width="5"/>`+txt(0,r*.36,r*1.05,v))}).join('');
},
(t,T)=>{
 const c=cam(580,1.35),kl=c.at(...stone(2)),ma=c.at(...stone(7));
 const big=p(t,.1,.45)*(1-p(t,3.5,.45)),two=p(t,7.9,.5),flip=Math.abs(1-2*two);
 const tick=[0,1,2,3,4].map(i=>two>.5?0:t<.1?1:pop(t,.7+i*.36));
 const X=mix(146,520,big),Y1=mix(86,316,big),S=mix(1,1.9,big);
 const pay=(i:number,at:number,str:string,dx:number,bad=false)=>{const k=pop(t,at)*(1-p(t,at+1.5,.3));return k>0?g(CARD[i][0]+dx,CARD[i][1]+112,k,`<rect x="-40" y="-25" width="80" height="50" rx="14" fill="${bad?'#EC4B55':GOLD}" stroke="${INK}" stroke-width="4"/>`+txt(0,12,33,str,bad?'#fff':INK)):''};
 const money=[t<4.15?4:t<4.5?9:10,t<4.3?4:7,t<4.6?3:2],off=1-p(t,5.4,.3);
 const sign=g(X,Y1,1,`<g transform="scale(${Math.max(.03,t>7.8?flip:1)} 1)">${legSign(0,0,S*(1+.12*(t>8.2&&t<8.9?Math.sin((t-8.2)*4.5):0)),two>.5?2:1,tick,t>2.7&&t<3.7?w.done:'')}</g>`);
 const swing=t>2.7&&t<3.8?Math.sin((t-2.7)*12)*22*(1-(t-2.7)/1.1):0;
 return c.wrap(tile('klee',2,1-p(t,5.6,.25),0,1-p(t,5.6,.25))+tile('matsch',7,1-p(t,6,.25),1,1-p(t,6,.25))+flock(P7,t,T,{wow:t>2.7&&t<3.7?[W,Y,B]:t>8?[W,Y,B]:[]}))
  +handy(0,money[0],off>0?chipA(off)+bellChip(34,34,off):t>6.6?klee(-60,34,pop(t,6.6)*.9):'',{glow:t>3.9&&t<5.2})+handy(1,money[1],off>0?chipO(off):t>7?g(-60,34,pop(t,7)*.42,`<path d="M-40-20Q-20-48 14-40Q46-30 42 4Q38 40 0 40Q-44 38-40-20Z" fill="#6B4028" stroke="${CREAM}" stroke-width="6"/>`):'',{glow:t>3.9&&t<5.2})+handy(2,money[2],off>0?slip(W,-60,34,TIP_VALUES[0],off,t>4.5):'')
  +sign+(big>.5&&t>2.6?pic('glocke',800,210,.7*pop(t,2.6),.7*pop(t,2.6),swing):'')
  +pay(0,4,'+5',-44)+pay(0,4.4,'+1',50)+pay(1,4.2,'+3',0)+pay(2,4.5,'−1',0,true)
  +fly(t,5.7,.9,kl,[CARD[0][0]-60,CARD[0][1]+34],50,(x,y,k)=>klee(x,y,mix(1.6,.9,k),k*540))
  +fly(t,6.1,.9,ma,[CARD[1][0]-60,CARD[1][1]+34],50,(x,y,k)=>g(x,y,mix(1,.42,k),`<path d="M-40-20Q-20-48 14-40Q46-30 42 4Q38 40 0 40Q-44 38-40-20Z" fill="#6B4028" stroke="${INK}" stroke-width="5"/>`,k*400));
},
(t,T)=>{
 const x=lim((t-.1)/1.5),X=mix(1330,396,x),hop=Math.abs(Math.sin(x*Math.PI*3))*56,home=t>1.6;
 const st=offsets([G,W]),win=pop(t,1.7);
 const others=[R,B,Y].map((s,i)=>{const k=p(t,2.9+i*.12,.5),px=740+i*175;return`<ellipse cx="${px}" cy="${592+260*(1-k)}" rx="80" ry="10" fill="#12082b" opacity=".4"/>`+pic(`${KEYS[s]}-${Math.sin(T*2+i*2)>-.2?'steh':'staun'}`,px,590+280*(1-k),.86,.86*(1+Math.sin(T*2.6+i)*.014))+g(px+20,360-(i%2)*16+Math.sin(T*3+i)*6,pop(t,4+i*.18),txt(0,0,76,'?',GOLD,10))}).join('');
 const conf=home?Array.from({length:44},(_,i)=>{const k=(t-1.6)*(.42+(i%5)*.06),y=-30+k*620+(i%7)*18;return y>640?'':`<rect x="${(110+(i*137)%620+Math.sin(T*2+i)*16).toFixed(1)}" y="${y.toFixed(1)}" width="13" height="19" rx="3" fill="${[...WOOL,GOLD][i%6]}" transform="rotate(${(i*47+t*160)%360} ${110+(i*137)%620} ${y.toFixed(1)})"/>`}).join(''):'';
 const f=p(t,1.9,.5),card=t>1.2?g(960,mix(-150,250,p(t,1.2,.45))-p(t,2.75,.4)*500,1,`<g transform="scale(${Math.max(.03,Math.abs(1-2*f))} 1)">${f<.5?secret(0,0,1.7):`<rect x="-72" y="-94" width="144" height="188" rx="16" fill="${CREAM}" stroke="${INK}" stroke-width="6"/>`+txt(0,-56,28,w.winner)+pic('wolke-steh',-8,36,.52)+txt(0,78,28,w.names[W])}</g>`+face(0,-106,-86,26)+g(112,-70,pop(t,2.25),`<circle r="50" fill="${GOLD}" stroke="${INK}" stroke-width="6"/>`+txt(0,18,48,'+'+BET_VALUES[0]))):'';
 return`<rect width="1280" height="720" fill="#17364a"/><g transform="translate(0 -180) scale(1.2)"><use href="#wk-ziel"/></g>`+pic('wolke-'+'sitzstaun',X+st[1].x*1.05,590-hop+st[1].y*1.05,1.05)+pic('gerti-'+(home?'last':'lauf'),X,590-hop,1.05,1.05*(home?1+Math.sin(T*9)*.02:1))
  +crown(X+34,590+st[1].y*1.05-190,win)+conf+card+others;
},
];

export function drawFilm({scene,at,clock,outro,lang}:{scene:number;at:number;clock:number;outro:number;lang:string}){
 w=WORDS[lang]??WORDS.en;
 const body=DRAW[scene](at,clock);let end='';
 if(outro>0){const k=p(outro,0,.7);
  end=`<rect width="1280" height="720" fill="#efe7fa" opacity="${p(outro,.35,.35)}"/>`+Array.from({length:12},(_,i)=>{const l=i%2,y=(i>>1)*140+10;return`<circle cx="${mix(l?-260:1540,l?170:1110,k)+Math.sin(i*5)*50}" cy="${y}" r="190" fill="${i%3?'#F6F1FC':'#e6dcf4'}"/>`}).join('')+Array.from({length:12},(_,i)=>`<circle cx="${mix(i%2?-300:1580,i%2?470:810,k)}" cy="${(i>>1)*140+30}" r="200" fill="${i%3?'#fff':'#efe7fa'}"/>`).join('')
  +(outro>.5?g(640,340,pop(outro,.5),txt(0,0,120,w.go,GOLD,18)+txt(0,72,44,w.leg+' 1',INK)):'')}
 return`<svg viewBox="0 0 1280 720" width="100%" height="100%" style="display:block" font-family="'Lilita One','Arial Rounded MT Bold','Trebuchet MS',sans-serif">${body}${end}</svg>`;
}
