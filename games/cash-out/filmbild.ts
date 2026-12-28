/**
 * Bilder des Erklär-Films: ein echter Kursverlauf, daneben Alma, Otto und Emil mit ihren Handys.
 * Jedes Bild hängt nur von Szene und Zeit ab. Runde 1 bis 3 des Beispiels sind mit curve.ts gerechnet.
 */

import { WHO, g, lim, mix, p, person, pop, txt, type Pose } from '@up/ui';
import { floor2, heatAt, multAt } from './curve';
import { SPLIT, SPLIT_AT, STRETCH, type FilmData } from './film';

const WORDS={
 de:{dot:',',sep:'.',at:'bei ',out:'AUSSTEIGEN',pot:'Dein Topf',money:'Dein Geld',cashed:'Ausgestiegen',points:'Punkte',crashed:'Gecrasht',betGone:'Einsatz weg',potGone:'Topf weg',secret:'Geheim!',
  round2:'Runde 2',free:['200 Punkte liegen','gratis im Topf'],less:'kracht seltener',more:'kracht öfter',last:'Letzte Runde',double:'Doppelte Punkte!',count:'Die Auszählung',wins:'Alma gewinnt!',
  always:'geht immer',used:'aufgebraucht',left:(n: number)=>`noch ${n}×`,someone:'Jemand ist ausgestiegen!',go:'Los geht’s!',round1:(n: number)=>`Runde 1 von ${n}`},
 en:{dot:'.',sep:',',at:'at ',out:'CASH OUT',pot:'Your pot',money:'Your money',cashed:'Cashed out',points:'points',crashed:'Crashed',betGone:'Bet gone',potGone:'Pot gone',secret:'Secret!',
  round2:'Round 2',free:['200 free points','in the pot'],less:'crashes less often',more:'crashes more often',last:'Last round',double:'Double points!',count:'The final count',wins:'Alma wins!',
  always:'always allowed',used:'used up',left:(n: number)=>`${n}× left`,someone:'Someone cashed out!',go:'Let’s go!',round1:(n: number)=>`Round 1 of ${n}`},
};
/** Texte der Raumsprache, drawFilm setzt sie vor jedem Bild */
let w=WORDS.de;

const PINK='#FF4F7B',PINK_D='#B8274E',YEL='#FFD447',NIGHT='#15102E',DARK='#110D24',SOFT='#D6D1EC',RED='#FF3B4E',GREEN='#3DDC84';
/** Ausstiegs-Punkte und Gesichter auf der Kurve gibt es nur, wenn man sehen darf, wer aussteigt */
const open=<X,>(o: FilmData,list: X[])=>o.mode==='open'?list:[];
const F="'Bricolage Grotesque','Arial Rounded MT Bold','Trebuchet MS',sans-serif";
const num=(n: number)=>String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g,w.sep);
const kurs=(m: number)=>floor2(m).toFixed(2).replace('.',w.dot)+'×';
/** Stützpunkte [Filmzeit, Kurszeit] */
const path=(t: number,k: number[][])=>{if(t<=k[0][0])return k[0][1];for(let i=1;i<k.length;i++)if(t<k[i][0])return mix(k[i-1][1],k[i][1],(t-k[i-1][0])/(k[i][0]-k[i-1][0]));return k[k.length-1][1]};
const rgb=(h: string)=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const blend=(a: string,b: string,k: number)=>{const x=rgb(a),y=rgb(b);return'#'+x.map((v,i)=>Math.round(mix(v,y[i],lim(k))).toString(16).padStart(2,'0')).join('')};
const ramp=(c: string[],h: number)=>{const f=lim(h)*3,i=Math.min(2,Math.floor(f));return blend(c[i],c[i+1],f-i)};
const HOT=[GREEN,YEL,'#FF9F43',RED],heatC=(h: number)=>ramp(HOT,h),heatD=(h: number)=>ramp(['#0B2B27','#2C2410','#351C10','#3B0F1C'],h);
const R1=9244,R2=15906,R3=13123,DOUBLE=(()=>{let t=0;while(multAt(R1,t)<2)t+=.005;return t})();
const COL=[[0,745],[2,951],[3,1157]];               // Figur, Spalte: Alma, Otto, Emil
const FULL={L:110,R:1150,G:590,H:400},SMALL={L:92,R:575,G:590,H:370};
const boxMix=(k: number): typeof FULL=>({L:mix(FULL.L,SMALL.L,k),R:mix(FULL.R,SMALL.R,k),G:mix(FULL.G,SMALL.G,k),H:mix(FULL.H,SMALL.H,k)});

/* ---------- Kurve ---------- */
interface Graph { box?: typeof FULL; hold?: number; speed?: number; boom?: number|null; c?: string; marks?: { s: number; i: number; dy: number }[] }
function graph(seed: number,s: number,o: Graph={}){
 const b=o.box||SMALL,end=Math.max(s,o.hold||0),speed=Math.min(o.speed||(b.R-b.L)/6,(b.R-b.L)/Math.max(.01,end));
 let top=2;for(let q=0;q<=end+.001;q+=.25)top=Math.max(top,multAt(seed,Math.min(q,end))*1.08);
 const X=(q: number)=>b.L+q*speed,Y=(m: number)=>b.G-m/top*b.H,c=o.boom!=null?'#fff':o.c||YEL,pts: number[][]=[];
 for(let q=0;q<s;q+=.25)pts.push([X(q),Y(multAt(seed,q))]);pts.push([X(s),Y(multAt(seed,s))]);
 const d='M'+pts.map(q=>q[0].toFixed(1)+' '+q[1].toFixed(1)).join('L'),[tx,ty]=pts[pts.length-1];
 const ticks=[1,2,3,5,10].filter(v=>v<=top*.97&&v>=top/9).map(v=>`<path d="M${b.L} ${Y(v)}H${b.R+40}" stroke="#fff" stroke-opacity=".13" stroke-width="2"/>`+txt(b.L-12,Y(v)+8,24,v+'×',SOFT,700,'end')).join('');
 const drop=o.boom!=null?`<path d="M${tx} ${ty}V${mix(ty,640,lim(o.boom/.22))}" stroke="#fff" stroke-width="10" stroke-linecap="round"/>`:'';
 const marks=(o.marks||[]).filter(m=>s>=m.s).map(m=>`<circle cx="${X(m.s)}" cy="${Y(multAt(seed,m.s))}" r="9" fill="#fff" stroke="${DARK}" stroke-width="4"/>`+g(X(m.s),Y(multAt(seed,m.s))+(m.dy||62),.36*pop(s,m.s),`<circle cy="0" r="86" fill="${WHO[m.i].vest}"/>`+g(0,150,1,bust(m.i,{mouth:'laugh'},true)))).join('');
 return {X,Y,tx,ty,svg:ticks+`<path d="${d}L${tx} ${b.G+14}L${b.L} ${b.G+14}Z" fill="${c}" opacity=".16"/><path d="${d}" fill="none" stroke="${c}" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"/>${drop}${marks}${o.boom==null?`<circle cx="${tx}" cy="${ty}" r="${15+Math.sin(s*7)*1.5}" fill="#fff" stroke="${c}" stroke-width="6"/>`:''}`};
}
const head=(big: string,sub='',c='#fff')=>txt(46,122,112,big,c,800,'start')+(sub?txt(50,164,28,sub,'#fff',700,'start'):'');
const crashHead=(m: number)=>head('CRASH',w.at+kurs(m));

/** Halbgeheim: der Hinweis vom Fernseher */
const someone=(o: FilmData,t: number,at: number)=>o.mode==='half'&&t>=at&&t<at+1.3?g(320,540,pop(t,at),`<rect x="-215" y="-34" width="430" height="60" rx="16" fill="#fff"/>`+txt(0,7,28,w.someone,DARK)):'';

/* ---------- Figuren und Handys ---------- */
const bust=(i: number,o: Pose={},only=false)=>g(0,0,1,only?headOnly(i,o):person(i,{...o,x:0,y:-560}));
/** nur der Kopf, für die Markierung auf der Kurve */
const headOnly=(i: number,o: Pose)=>`<svg x="-80" y="-230" width="160" height="146" viewBox="-80 -230 160 146" overflow="hidden">${person(i,{...o,x:0,y:-560})}</svg>`;
const soot=(k: number)=>k<=0?'':`<g opacity="${(k*.8).toFixed(2)}" fill="#1b1326"><ellipse cx="-27" cy="-126" rx="21" ry="13"/><ellipse cx="30" cy="-178" rx="22" ry="12"/><ellipse cx="38" cy="-122" rx="12" ry="15"/><ellipse cx="-34" cy="-176" rx="12" ry="9"/><ellipse cx="4" cy="-92" rx="17" ry="7"/></g>`;
const smoke=(T: number,k: number)=>k<=0?'':[0,1,2].map(n=>{const a=(T*.55+n/3)%1;return`<circle cx="${(n-1)*34+Math.sin(a*7+n)*10}" cy="${-215-a*62}" r="${9+a*15}" fill="#b9b2cc" opacity="${((1-a)*.6*k).toFixed(2)}"/>`}).join('');
const fingerHand=(skin: string,press: number)=>`<g transform="translate(0 ${press*-7}) rotate(-12)"><path d="M-15 0a15 15 0 0 1 30 0v44q30-6 34 16v30q0 40-38 40h-18q-24 0-34-24l-22-44q-5-14 9-17 12-1 20 13l19 12Z" fill="${skin}" stroke="${DARK}" stroke-width="5" stroke-linejoin="round"/></g>`;
function pot(fill: number,label: string,T: number,shake=0){
 // ein bauchiger Topf mit Münzen, fill 0…1 = Füllstand
 const n=Math.round(lim(fill)*12),coins=Array.from({length:n},(_,i)=>{const r=Math.floor(i/4);return`<ellipse cx="${-39+(i%4)*26+(r%2)*6-3}" cy="${-32-r*15}" rx="17" ry="11" fill="${YEL}" stroke="#A97A0C" stroke-width="3.5"/>`}).join('');
 return `<g transform="rotate(${(Math.sin(T*22)*shake*5).toFixed(2)})">${coins}<path d="M-62-34C-80 34-50 58 0 58S80 34 62-34Z" fill="#7E6FE8" stroke="${DARK}" stroke-width="5"/><path d="M-46-20c-8 34 2 52 16 60" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="8" stroke-linecap="round"/><rect x="-72" y="-46" width="144" height="19" rx="9.5" fill="#9B8DF5" stroke="${DARK}" stroke-width="5"/></g>`+txt(0,28,42,label,'#fff');
}
function piggy(T: number,happy: number){
 const s=1+happy*.07*Math.abs(Math.sin(T*8));
 return `<g transform="scale(${s.toFixed(3)} ${(2-s).toFixed(3)})"><path d="M-34 32v20h18V34M16 34v18h18V30" fill="#E8708F" stroke="${DARK}" stroke-width="5" stroke-linejoin="round"/><path d="M-62-4q-16-2-14-16" fill="none" stroke="#E8708F" stroke-width="7" stroke-linecap="round"/><ellipse rx="64" ry="46" fill="#FF9DB5" stroke="${DARK}" stroke-width="5"/><path d="M14-38l8-26 24 20Z" fill="#FF9DB5" stroke="${DARK}" stroke-width="5" stroke-linejoin="round"/><ellipse cx="62" cy="2" rx="16" ry="19" fill="#E8708F" stroke="${DARK}" stroke-width="5"/><circle cx="58" cy="0" r="3.5" fill="${DARK}"/><circle cx="67" cy="0" r="3.5" fill="${DARK}"/>${happy>.3?`<path d="M26-12q7-10 14 0" fill="none" stroke="${DARK}" stroke-width="5" stroke-linecap="round"/>`:`<circle cx="33" cy="-13" r="5.5" fill="${DARK}"/>`}<path d="M-20-40h26" stroke="${DARK}" stroke-width="7" stroke-linecap="round"/></g>`;
}
/** Handy 190 × 326, Mitte oben im Ursprung */
function phone(inner: string,tint?: string|null,glow?: string|null){
 return `<rect x="-98" y="0" width="196" height="330" rx="28" fill="#07040f"/><rect x="-98" y="0" width="196" height="330" rx="28" fill="none" stroke="${glow||'#6b5a8c'}" stroke-width="${glow?6:3}"/><rect x="-88" y="11" width="176" height="308" rx="19" fill="${tint||'#231A47'}"/>${inner}`;
}
const scrPot=(fill: number,label: string,T: number,shake: number)=>txt(0,58,25,w.pot,SOFT,700)+g(0,190,1.08,pot(fill,label,T,shake));
function scrRun(m: number,value: number,press: number,c?: string){
 return txt(0,62,38,kurs(m),c||YEL)+`<circle cy="201" r="79" fill="${PINK_D}"/><circle cy="${191+press*9}" r="79" fill="${PINK}"/>`+txt(0,188+press*9,22,w.out,'#fff')+txt(0,224+press*9,30,'+'+num(value),YEL);
}
const scrOut=(m: number,value: number,a: number)=>txt(0,70,24,w.cashed,'#fff',700)+txt(0,104,30,w.at+kurs(m),'#fff')+g(0,206,pop(a,0),txt(0,0,54,'+'+num(value),YEL)+txt(0,36,24,w.points,'#fff',700));
const scrBust=(m: number,lost: number,a: number)=>txt(0,70,24,w.crashed,'#fff',700)+txt(0,104,30,w.at+kurs(m),'#fff')+g(0,206,Math.max(.01,pop(a,.1)),txt(0,0,lost?54:72,lost?'−'+num(lost):'0','#FF7A87')+(lost?txt(0,36,24,w.betGone,'#fff',700):txt(0,40,24,w.potGone,'#fff',700)));
function scrBet(money: number,sel: number,total: number,s: number,limit: boolean){
 const b=(x: number,y: number,wd: number,k: number)=>`<rect x="${x-wd/2}" y="${y+5}" width="${wd}" height="56" rx="13" fill="${sel===k?'#C79E1A':'#0A0716'}"/><rect x="${x-wd/2}" y="${y}" width="${wd}" height="56" rx="13" fill="${sel===k?YEL:'#42347A'}" ${sel===k?'stroke="#fff" stroke-width="3"':''} opacity="${k&&!money?.35:1}"/>`+(k===100&&limit?txt(x,y+26,22,'+100 %',sel===k?DARK:'#fff')+txt(x,y+47,18,w.left(3),sel===k?DARK:YEL):txt(x,y+37,k===100?23:24,'+'+k+' %',sel===k?DARK:'#fff'));
 return txt(-76,45,24,w.money,SOFT,700,'start')+txt(-76,85,38,num(money),'#fff',800,'start')+b(-42,104,76,10)+b(42,104,76,25)+b(0,172,160,100)+txt(0,262,24,w.pot,SOFT,700)+g(0,300,s,txt(0,0,40,num(total),YEL));
}
const scrSecret=(T: number)=>[0,1,2].map(n=>txt(-46+n*46,205+Math.sin(T*4+n)*7,78,'?',YEL)).join('')+txt(0,80,25,w.secret,'#fff',700);
/** Scherben und Münzen, wenn ein Topf platzt */
const burst=(a: number)=>a<=0||a>=1?'':Array.from({length:14},(_,i)=>{const w=i*2.4,r=40+a*190*(.6+(i%4)*.18);return`<g transform="translate(${(Math.cos(w)*r).toFixed(1)} ${(Math.sin(w)*r*.8+a*a*170).toFixed(1)}) rotate(${(i*40+a*400).toFixed(0)})" opacity="${(1-a*a).toFixed(2)}">${i%2?`<circle r="11" fill="${YEL}" stroke="#A97A0C" stroke-width="3"/>`:'<path d="M-15-9L13-13 6 14Z" fill="#7E6FE8"/>'}</g>`}).join('');
/** eine Spalte: Figur, Handy, Namensschild; o: pose, screen, tint, glow, soot, hand (0…1 über dem Knopf), press */
interface Column { y?: number; dx?: number; pose: Pose; screen: string; tint?: string|null; glow?: string|null; soot?: number; hand?: number; jit?: number; press?: number; over?: string }
function column(i: number,x: number,o: Column,T: number){
 const who=WHO[i],y=o.y||0,k=o.soot||0;
 return g(x+(o.dx||0),y,1,g(0,282+Math.sin(T*2.1+i*1.7)*2.5,.92,bust(i,{...o.pose})+soot(k)+smoke(T+i,k))+g(0,206,1,phone(o.screen,o.tint,o.glow))
  +(o.hand?g(mix(80,26,o.hand)+(o.jit||0),mix(620,446,o.hand),.92,fingerHand(who.skin,-(o.press||0))):'')+(o.over||'')+`<rect x="-56" y="552" width="112" height="40" rx="12" fill="${who.vest}"/>`+txt(0,581,26,who.n,DARK));
}
const tag=(x: number,y: number,s: number,str: string,bg=YEL,c=DARK,size=40)=>{const wd=str.length*size*.56+48;return g(x,y,s,`<g transform="rotate(-3)"><rect x="${-wd/2}" y="${-size*.85}" width="${wd}" height="${size*1.65}" rx="18" fill="${blend(bg,'#000000',.28)}"/><rect x="${-wd/2}" y="${-size*.95}" width="${wd}" height="${size*1.6}" rx="18" fill="${bg}"/>${txt(0,size*.2,size,str,c)}</g>`)};
const blink=(T: number,i: number)=>((T*.31+i*.37)%1)<.035?1.6:0;
const confetti=(t: number)=>t<=0?'':Array.from({length:46},(_,i)=>{const a=t*.5+((i*.377)%1)*.35-.3;if(a<0||a>1)return'';return`<rect x="${(i*137)%1240+20+Math.sin(a*9+i)*22}" y="${-20+a*640}" width="13" height="20" rx="3" fill="${[PINK,YEL,GREEN,'#36D6F5','#9B7BFF'][i%5]}" transform="rotate(${(i*50+a*500).toFixed(0)} ${(i*137)%1240+26} ${-10+a*640})"/>`}).join('');
const gauge=(h: number,k: number)=>k<=0?'':g(50,206,1,`<g opacity="${lim(k)}"><rect width="470" height="26" rx="13" fill="url(#co-risk)"/><rect x="${6+lim(h)*448}" y="-9" width="11" height="44" rx="5.5" fill="#fff" stroke="${DARK}" stroke-width="4"/></g>`);

/* ---------- Szenen: liefern {bg, glow, svg, shake} ---------- */
interface Shot { bg: string; glow: string; gx: number; ga?: number; shake?: number; svg: string }
const DRAW: ((t: number,T: number,o: FilmData)=>Shot)[]=[
 (t,T)=>{
  const s=path(t,[[0,.15],[2.2,3.9],[4.1,8]]),boom=t>=4.1,m=multAt(R1,s),out=pop(t,5.1);
  const gr=graph(R1,s,{box:FULL,speed:130,boom:boom?t-4.1:null}),bx=gr.X(6.4),by=gr.Y(multAt(R1,6.4));
  const btn=out>0?`<path d="M${bx} ${by+12}V${by+70}" stroke="#fff" stroke-width="5" stroke-dasharray="2 10" stroke-linecap="round"/><circle cx="${bx}" cy="${by}" r="${13+Math.sin(T*7)*3}" fill="#fff" stroke="${PINK}" stroke-width="7"/>`+g(bx,by+128,out*(1+Math.sin(T*7)*.03),`<rect x="-150" y="-46" width="300" height="104" rx="52" fill="${PINK_D}"/><rect x="-150" y="-56" width="300" height="104" rx="52" fill="${PINK}"/>`+txt(0,10,40,w.out,'#fff')):'';
  return {bg:boom?blend('#8E1730',NIGHT,(t-5)/.8*.45):NIGHT,glow:boom?'#FF4F62':'#9B7BFF',gx:gr.tx,shake:boom?lim(1-(t-4.1)/.6):0,svg:gr.svg+(boom?crashHead(m):head(kurs(m)))+btn};
 },
 (t,T)=>{
  const k=p(t,.1,.7),s=t<1?mix(8,0,p(t,0,.8)):path(t,[[3.7,0],[6.3,DOUBLE]]),m=multAt(R1,s),fill=p(t,1.1,1.1),dbl=pop(t,6.3),val=t<3.4?100*Math.round(fill*10)/10:100*Math.min(m,2);
  const gr=graph(R1,s,{box:boxMix(k),speed:mix(130,95,k)});
  const coins=(x: number,n: number)=>Array.from({length:7},(_,i)=>{const a=lim((t-.95-i*.13-n*.08)/.5);return a<=0||a>=1?'':`<ellipse cx="${x+Math.sin(i*2.6)*32}" cy="${mix(-30,342,a*a)}" rx="19" ry="13" fill="${YEL}" stroke="#A97A0C" stroke-width="4"/>`}).join('');
  return {bg:t<.5?blend('#4f1431',NIGHT,t*2):NIGHT,glow:'#9B7BFF',gx:gr.tx,svg:gr.svg+head(kurs(t<1?m:Math.min(m,t>=6.3?2:m)))
   +COL.map(([i,x],n)=>column(i,x,{y:mix(620,0,pop(t,.2+n*.1)),pose:{look:t>3.6?-.9:0,lookY:t<3.4?.9:0,lid:blink(T,i),mouth:t>6.3?'laugh':t>1.2?'smile':'flat',up:t>6.3?1:0},screen:scrPot(t<3.4?fill*.5:.5+.5*(m-1),num(val),T,t>6.3&&t<6.9?1:0),glow:t>6.3?YEL:null,over:dbl>0?tag(0,488,dbl*.9,'×2',YEL,DARK,44):''},T)).join('')+COL.map(([,x],n)=>coins(x,n)).join('')};
 },
 (t,T,o)=>{
  const TE=1.35,TA=2.7,TC=5.1,s=path(t,[[0,DOUBLE],[TE,3.5],[TA,5],[TC,8]]),boom=t>=TC,m=multAt(R1,s),b=t-TC;
  const gr=graph(R1,s,{speed:95,boom:boom?b:null,marks:open(o,[{s:3.5,i:3,dy:66},{s:5,i:0,dy:66}])});
  const out=(i: number,x: number,at: number,s0: number)=>{const o=t>=at,v=floor2(multAt(R1,s0)),pr=p(t,at-.14,.12)*(1-p(t,at+.05,.15));
   return column(i,x,{pose:{look:o?(boom?(i===0?.9:-.9):-.6):-.5,lid:blink(T,i),mouth:o?(boom?'o':'laugh'):'smile',up:o?.7:0},hand:p(t,at-.75,.45)*(1-p(t,at+.12,.35)),press:pr,screen:o?scrOut(v,100*v,t-at):scrRun(m,100*m,pr),tint:o?'#23594A':null,glow:o&&!boom?GREEN:null,over:t<.5?`<rect x="-88" y="217" width="176" height="308" rx="19" fill="#231A47" opacity="${(1-t*2).toFixed(2)}"/>`:''},T)};
  const fl=boom?0:Math.sin(T*3)*7;
  const otto=column(2,951,{pose:boom?{mouth:b>.35?'flat':'o',up:1,look:0,lid:b>.9?.6:0,tilt:b>.9?.8:0}:{look:-.5,mouth:'laugh',brow:-.4,lid:blink(T,2)},soot:boom?p(b,.1,.2):0,hand:p(t,.5,.5)*(1-p(b,.1,.4)),jit:fl,screen:boom?scrBust(m,0,b-.3):scrRun(m,100*m,0),tint:boom?'#5A1626':null,glow:boom?RED:null,over:g(0,396,1,burst(boom?lim(b/1.15):0))},T);
  return {bg:boom?blend('#8E1730',NIGHT,(b-.8)*.6):NIGHT,glow:boom?'#FF4F62':'#9B7BFF',gx:gr.tx,shake:boom?lim(1-b/.6):0,svg:gr.svg+(boom?crashHead(m):head(kurs(m)))+(boom?'':someone(o,t,TE)+someone(o,t,TA))+out(0,745,TA,5)+out(3,1157,TE,3.5)+otto};
 },
 (t,T,o)=>{
  const go=t>=4.3,TC=6.9,TO=4.9,s=path(t,[[4.3,0],[TO,1],[6,3.6],[TC,7]]),boom=t>=TC,b=t-TC,m=multAt(R2,s),mO=floor2(multAt(R2,1));
  const selA=t>=1.9,selE=t>=2.9,stake=[73,0,224],pots=[selA?273:200,200,selE?424:200],cd=Math.max(1,3-Math.floor((t-.9)/1.15));
  const left=go?graph(R2,s,{speed:85,boom:boom?b:null,box:{...SMALL,R:530},marks:open(o,[{s:1,i:2,dy:-64}])}):null,safe=p(t,8.1,.35);
  const intro=1-p(t,3.95,.3);
  const ls=go?left!.svg+(boom?crashHead(m):head(kurs(m))):`<g opacity="${intro}">${tag(196,96,Math.max(.01,pop(t,.15)),w.round2,PINK,'#fff',52)}${txt(50,206,30,w.free[0],"#fff",700,'start')}${txt(50,244,30,w.free[1],"#fff",700,'start')}${t>.9?g(300,480,1.3-.3*lim(((t-.9)%1.15)/.2),txt(0,0,210,cd,'#fff')):''}</g>`;
  const cols=COL.map(([i,x],n)=>{
   const sel=n===0?selA:n===2?selE:true,at=[1.9,0,2.9][n],outO=n===1&&t>=TO,lose=boom&&n!==1,P=pots[n];
   const pr=n===1?0:p(t,at-.14,.12)*(1-p(t,at+.05,.15)),hand=n===1?p(t,4.5,.25)*(1-p(t,TO+.08,.25)):go?p(t,5,.4)*(1-p(b,.1,.3)):p(t,at-.7,.4)*(1-p(t,at+.12,.3));
   const screen=!go?scrBet([292,0,224][n],n===1?-1:sel?[25,0,100][n]:-1,P,n===1?1:t>at?mix(1.35,1,lim((t-at)/.25)):1,o.limit):outO?scrOut(mO,200*mO,t-TO):lose?scrBust(m,stake[n],b-.3):scrRun(m,P*m,n===1?p(t,TO-.12,.1):0);
   const pose=lose?{mouth:n===0&&safe>.4?'smile':b>.4&&n===2?'grit':'o',up:1,look:n===0&&safe>.2?-.9:0,lookY:n===0&&safe>.2?.9:0,sweat:n===2?.05+(T*.8%1)*.9:0}:outO?{mouth:'laugh',up:.8,look:-.4}:!go?{lookY:.9,look:0,mouth:n===1?'grit':sel&&n===2?'laugh':'smile',lid:blink(T,i),up:n===1?.7:0}:{look:-.7,mouth:'smile',up:.3,lid:blink(T,i)};
   // die Hand tippt beim Wählen auf den richtigen Knopf
   const shift=go||n===1?0:n===0?-88:-24;
   return column(i,x,{pose,hand:0,screen,soot:lose?p(b,.1,.2)*(n===0?1-safe*.5:1):0,tint:outO?'#23594A':lose?'#5A1626':null,glow:outO?GREEN:lose?RED:null,
    over:(hand?g(mix(80,go?26:n===0?46:26,hand),mix(620,446,hand)+shift,.92,fingerHand(WHO[i].skin,-pr)):'')+g(0,396,1,burst(lose?lim(b/1.15):0))},T)}).join('');
  // was Alma nicht einsetzt, wandert ins Sparschwein
  const pig=pop(t,2.1),fly=p(t,2.35,.6),hi=safe;
  const pg=pig>0?g(mix(622,528,hi),mix(506,490,hi),pig*mix(1,1.3,hi),(hi>0?`<circle r="${92+Math.sin(T*5)*5}" fill="${GREEN}" opacity="${(hi*.32).toFixed(2)}"/>`:'')+piggy(T,hi)+(fly>=1?`<rect x="-46" y="50" width="92" height="42" rx="12" fill="${hi>.5?GREEN:'#fff'}" stroke="${DARK}" stroke-width="4"/>`+txt(0,81,30,'219',DARK):''))+(fly>0&&fly<1?g(mix(700,622,fly),mix(290,460,fly)-Math.sin(fly*Math.PI)*70,1,`<circle r="22" fill="${YEL}" stroke="#A97A0C" stroke-width="5"/>`):''):'';
  const oink=pop(t,9)*(1-p(t,10.9,.2));
  return {bg:boom?blend('#8E1730',NIGHT,(b-.6)):NIGHT,glow:boom?'#FF4F62':'#9B7BFF',gx:go?left!.tx:300,shake:boom?lim(1-b/.6):0,svg:ls+cols+pg+(oink>0?g(400,392,oink,`<path d="M30 8l44 40-6-46Z" fill="#fff"/><rect x="-74" y="-42" width="170" height="60" rx="26" fill="#fff"/>`+txt(11,0,32,'Oink!',DARK)):'')};
 },
 (t,T,o)=>{
  const s=path(t,[[0,2.4],[.5,3],[2.6,6],[4.4,7.1],[5.1,8],[6.3,10.8],[8.2,12]]),m=multAt(R3,s),h=heatAt(R3,s),on=o.risk?p(t,2.95,.4):0,fall=t>.7&&t<2.7,hot=lim((h-.6)/.25);
  const c=blend('#FFD447',heatC(h),on),gr=graph(R3,s,{speed:80,c,box:{...SMALL,H:290}});
  const lab=(str: string,x: number,col: string,a: string)=>txt(x,272,30,str,col,800,a);
  const riddle=o.risk?'':[0,1,2].map(n=>g(150+n*150,250+(n%2)*34+Math.sin(T*3+n*2)*8,pop(t,3.1+n*.35),`<g transform="rotate(${(Math.sin(T*2+n)*9).toFixed(1)})">${txt(0,0,92,'?',YEL)}</g>`)).join('');
  const shown=!o.risk?riddle:pop(t,4.4)>0&&t<5.7?`<g opacity="${1-p(t,5.4,.3)}">${lab(w.less,50,GREEN,'start')}</g>`:t>=5.9?lab(w.more,520,'#FF8A95','end'):'';
  return {bg:blend(NIGHT,heatD(h),on),glow:blend('#9B7BFF',heatC(h),on),gx:gr.tx,ga:.24+on*.2,svg:gr.svg+head(kurs(m),'',fall?'#FF8A8E':'#fff')+(fall?`<path d="M400 58h62l-31 50Z" fill="#FF8A8E" transform="translate(0 ${Math.sin(T*12)*5})"/>`:'')+gauge(h,on)+shown
   +COL.map(([i,x],n)=>{const j=(fall?Math.sin(T*46+n*2)*3.5:0)+hot*Math.sin(T*38+n)*3;return column(i,x,{dx:fall?j:0,pose:{look:-.7,mouth:fall?'grit':hot>.4?(i===2?'laugh':'grit'):on>0&&h<.3?'smile':'flat',up:fall||hot>.4?1:0,lid:blink(T,i),sweat:(fall||hot>.4)&&(i!==2||fall)?.05+((T*.9+n*.3)%1)*.9:0},hand:p(t,5.6+n*.12,.4)*.98,jit:hot*j*2,screen:scrRun(m,300*m,0,fall?'#FF8A8E':'#fff'),tint:blend('#231A47',blend(heatC(h),'#000000',.52),on),glow:on>.5?heatC(h):null},T)}).join('')};
 },
 (t,T,o)=>{
  if(t<5.9){
   const q=p(t,2.4,.4),x2=pop(t,.55),v=100*o.rounds;
   return {bg:NIGHT,glow:YEL,gx:320,svg:`<g opacity="${1-p(t,5.6,.3)}">${tag(278,112,Math.max(.01,pop(t,.05)),w.last,PINK,'#fff',54)}${x2>0?g(300,400,x2*(1+Math.sin(T*6)*.02),txt(0,40,270,'×2',YEL)):''}${x2>0?txt(300,540,42,w.double,'#fff'):''}</g>`
    +COL.map(([i,x],n)=>column(i,x,{y:p(t,5.5+n*.05,.4)*620,pose:q>.5?{look:[.9,Math.sin(T*3)>0?.9:-.9,-.9][n],lid:.55,brow:.8,mouth:'flat'}:{mouth:'smile',look:-.6,up:t>.6?.8:0,lid:blink(T,i)},screen:`<g opacity="${lim(Math.abs(1-2*q))}">${q>.5?scrSecret(T):scrPot(1,num(t>.6?v*2:v),T,t>.6&&t<1.2?1:0)}</g>`,glow:q>.5?null:YEL},T)).join('')};
  }
  if(t<8.5){
   const a=p(t,6,1.45),win=pop(t,7.55),wave=[[.42,.7,.96],[.62,.42,.6],[.2,.8,.72]];
   const L=[0,2,3].map((i,n)=>{const w=wave[n],k=a<.5?mix(mix(0,w[0],lim(a*4)),w[1],lim(a*4-1)):mix(w[1],w[2],a*2-1);return{i,k}}),ord=[...L].sort((x,y)=>y.k-x.k);
   return {bg:NIGHT,glow:PINK,gx:640,svg:txt(640,96,60,w.count,'#fff')+L.map(({i,k})=>{const r=L.filter(z=>z.k>k).length,rk=L.filter(z=>z.i!==i).reduce((sum,z)=>sum+lim((z.k-k)/.12+.5),0),y=190+rk*140,wd=k*840;
     return `<rect x="250" y="${y-36}" width="880" height="88" rx="22" fill="#fff" opacity=".07"/><rect x="250" y="${y-36}" width="${Math.max(44,wd)}" height="88" rx="22" fill="${WHO[i].vest}"/>`+g(170,y+130,.86,bust(i,{mouth:win>0?(i===0?'laugh':'o'):'smile',look:.8,up:win>0?1:0},true))+txt(278,y+20,38,WHO[i].n,DARK,800,'start')}).join('')+(win>0?tag(740,530,win,w.wins,YEL,DARK,50):'')+confetti(t-7.5)};
  }
  // Schluss: Otto wartet schon wieder zu lange
  const TC=12,s=path(t,[[8.5,.2],[TC,7.6]]),boom=t>=TC,b=t-TC,m=multAt(15059,s),h=heatAt(15059,s),hot=p(t,10.4,1.3),gr=graph(15059,s,{box:{...SMALL,R:690},speed:85,boom:boom?b:null,c:blend(YEL,RED,hot)});
  return {bg:boom?'#8E1730':blend(NIGHT,'#3B0F1C',hot),glow:boom?'#FF4F62':blend('#9B7BFF',RED,hot),gx:gr.tx,shake:boom?lim(1-b/.6):0,svg:gr.svg+(boom?crashHead(m):head(kurs(m)))
   +g(-180,mix(500,0,pop(t,8.55)),1.0,column(2,1180,{pose:boom?{mouth:'flat',up:.6,lid:.5}:{look:-.6,mouth:'laugh',brow:-.4,lid:blink(T,2)},soot:boom?p(b,.08,.15):0,hand:boom?1-p(b,.1,.3):p(t,9,.4),jit:Math.sin(T*3)*8,screen:boom?scrBust(m,0,b):scrRun(m,200*m,0),tint:boom?'#5A1626':null,glow:boom?RED:null,over:g(0,396,1,burst(boom?lim(b/1.1):0))},T))};
 },
 /* nur bei „+100 % höchstens dreimal“: drei Marken werden verbraucht, in der letzten Runde leuchtet der Knopf wieder */
 (t,T,o)=>{
  const used=[.75,1.45,2.15].filter(a=>t>=a).length,last=pop(t,3.4),free=t>=3.4,off=used===3&&!free,near=[.75,1.45,2.15,3.4].reduce((z,a)=>Math.max(z,t>=a?1-lim((t-a)/.22):0),0);
  const btn=g(300,250,pop(t,.02)*(1-near*.07),`<rect x="-220" y="-62" width="440" height="142" rx="34" fill="${off?'#1c1638':'#C79E1A'}"/><rect x="-220" y="-74" width="440" height="142" rx="34" fill="${off?'#33285F':YEL}"/>`+txt(0,2,72,'+100 %',off?'#8F88B8':DARK)+txt(0,46,32,free?w.always:off?w.used:w.left(3-used),off?'#8F88B8':DARK));
  const chips=[0,1,2].map(n=>{const u=n<used,k=pop(t,.15+n*.1),z=u?1-lim((t-[.75,1.45,2.15][n])/.25):0;return g(160+n*140,432,Math.max(.01,k*(1+z*.35)),`<circle cy="6" r="52" fill="${u?'#0A0716':'#C79E1A'}"/><circle r="52" fill="${u?'#33285F':YEL}"/>`+(u?`<path d="M-20 1l14 15 27-31" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`:txt(0,16,46,n+1,DARK)))}).join('');
  return {bg:NIGHT,glow:free?YEL:'#9B7BFF',gx:300,svg:btn+`<g opacity="${1-p(t,3.3,.3)*.75}">${chips}</g>`+(last>0?tag(300,112,last,w.last,PINK,'#fff',52):'')+DRAW[3](4.27,T,o).svg};
 },
];
const DEFS=`<defs><linearGradient id="co-risk">${HOT.map((c,i)=>`<stop offset="${i/3}" stop-color="${c}"/>`).join('')}</linearGradient></defs>`;

/* ---------- Geräusche (Zeiten auf der Uhr der Zeichnung) ---------- */
type Synth=any;
const beat=(s: Synth)=>{s.tone(72,.12,{type:'sine',vol:.12,to:40});s.tone(64,.1,{type:'sine',vol:.08,to:38,at:.11})};
const cash=(s: Synth)=>[1319,1760].forEach((f,i)=>s.tone(f,.12,{type:'triangle',vol:.09,at:i*.06}));
const boom=(s: Synth)=>{s.noise(.9,{filter:500,type:'lowpass',vol:.32});s.tone(220,.9,{type:'sawtooth',vol:.14,to:25})};
const plop=(f: number)=>(s: Synth)=>s.tone(f,.07,{type:'triangle',vol:.07});
const oink=(s: Synth)=>{s.tone(190,.09,{type:'sawtooth',vol:.07,to:120});s.tone(230,.12,{type:'sawtooth',vol:.07,to:130,at:.13})};
const beats=(scene: number,from: number,to: number,gap: number)=>Array.from({length:Math.ceil((to-from)/gap)},(_,i)=>({scene,at:from+i*gap,play:beat}));
const SOUNDS: { scene: number; at: number; play: string|((s: Synth)=>void) }[]=[
 ...beats(0,.3,4,.42),{scene:0,at:4.1,play:boom},{scene:0,at:5.1,play:plop(900)},
 ...[0,1,2,3,4].map(i=>({scene:1,at:1.35+i*.17,play:plop(620+i*70)})),...beats(1,3.7,6.2,.45),{scene:1,at:6.3,play:cash},
 ...beats(2,.2,5,.42),{scene:2,at:1.35,play:cash},{scene:2,at:2.7,play:cash},{scene:2,at:5.1,play:boom},
 {scene:3,at:1.9,play:plop(700)},{scene:3,at:2.9,play:plop(900)},
 ...[.75,1.45,2.15].map((at,i)=>({scene:6,at,play:plop(760-i*110)})),{scene:6,at:3.4,play:cash},
 ...beats(SPLIT,4.4,6.8,.4),{scene:SPLIT,at:4.9,play:cash},{scene:SPLIT,at:6.9,play:boom},{scene:SPLIT,at:9,play:oink},
 ...beats(4,.2,5.6,.42),...beats(4,5.7,8,.24),
 {scene:5,at:.55,play:cash},{scene:5,at:7.55,play:cash},...beats(5,8.8,11.9,.32),{scene:5,at:12,play:boom},
];
export const FILM_SOUNDS=SOUNDS.map((s)=>({...s,at:s.at*STRETCH}));

/** Ende jeder Zeichnung: Danach steht das Bild kurz, nur die Figuren atmen weiter */
const END=[7.2,7.9,7.6,SPLIT_AT,8.2,12.8,6.2,11.2];

export function drawFilm({scene,at,clock:T,outro,data,lang}: {scene: number;at: number;clock: number;outro: number;data: FilmData;lang: string}){
 w=lang==='de'?WORDS.de:WORDS.en;
 const r=DRAW[scene===SPLIT?3:scene](Math.min(at/STRETCH,END[scene]-.01),T,data),sh=r.shake||0,k=p(outro,0,.55);
 const end=k>0?`<path d="M0 720L0 ${mix(720,-160,k)}L1280 ${mix(900,0,k)}V720Z" fill="${PINK}"/>`+(outro>.45?tag(640,330,pop(outro,.45),w.go,'#ffffff',DARK,104)+g(640,470,pop(outro,.6),txt(0,0,42,w.round1(data.rounds),'#fff')):''):'';
 return `<svg viewBox="0 0 1280 720" width="100%" height="100%" style="display:block" font-family="${F}">${DEFS}<defs><radialGradient id="co-glow" gradientUnits="userSpaceOnUse" cx="${r.gx.toFixed(0)}" cy="720" r="900"><stop stop-color="${r.glow}" stop-opacity="${r.ga||.26}"/><stop offset="1" stop-color="${r.glow}" stop-opacity="0"/></radialGradient></defs><rect width="1280" height="720" fill="${r.bg}"/><rect width="1280" height="720" fill="url(#co-glow)"/><g transform="translate(${(Math.sin(T*70)*sh*14).toFixed(1)} ${(Math.cos(T*83)*sh*9).toFixed(1)})">${r.svg}</g>${end}</svg>`;
}
