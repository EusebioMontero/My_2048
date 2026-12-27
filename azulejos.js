// Dibujo de los azulejos. Cada colección tiene un diseño por nivel (nivel 0 = 2, 1 = 4, ... 10 = 2048).
// Para añadir una colección: escribe su función de dibujo y súmala a COLECCIONES.
const AZULEJOS=(()=>{
const gira=(m,dentro,off=0)=>Array.from({length:m},(_,i)=>`<g transform="rotate(${off+i*360/m} 50 50)">${dentro}</g>`).join('');
const esquinas=f=>[[0,0],[100,0],[0,100],[100,100]].map(([x,y])=>f(x,y)).join('');
const disco=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const W='#fbfaf4';

/* Clásica: azulejo pintado de colores vivos */
const clasica=(()=>{
  const B='#1d46b0',L='#9cc1f0',Y='#ffc928',O='#ee7a2b',G='#1f8a5b',R='#c2352b',D='#12296e';
  // fondo, esquinas, pétalos, medallón, número, cantidad de pétalos, forma
  const N=[[W,L,L,W,B,4,'dot'],[L,W,B,W,B,4,'leaf'],[Y,W,O,W,D,8,'dot'],[O,Y,W,W,D,4,'kite'],[G,Y,W,W,'#0f5a39',8,'leaf'],[R,Y,W,W,'#9c2219',8,'kite'],
  [B,W,L,W,B,12,'leaf'],[W,B,Y,B,W,8,'kite'],[Y,R,W,R,W,12,'leaf'],[D,Y,L,Y,D,16,'kite'],[Y,B,O,D,Y,16,'leaf'],
  [W,R,G,G,W,12,'kite'],[L,D,W,R,W,16,'leaf'],[G,W,Y,D,W,16,'kite'],[O,D,Y,B,W,12,'leaf'],[R,W,L,D,Y,16,'leaf'],[D,O,Y,W,D,16,'kite']];
  const F={dot:'<circle cx="50" cy="13" r="5.5"/>',leaf:'<path d="M50 4Q59 14 50 26Q41 14 50 4"/>',kite:'<path d="M50 4L57 17L50 27L43 17Z"/>'};
  return i=>{const[bg,co,pe,me,ink,k,f]=N[i%N.length];
    return{bg,ink,arte:esquinas((x,y)=>disco(x,y,23,co)+disco(x,y,15,bg)+disco(x,y,8,pe))+`<g fill="${pe}">${gira(k,F[f])}</g>`+disco(50,50,33,bg)+disco(50,50,31,me)}}})();

/* Andaluza: alicatado con estrellas de ocho puntas y lazo */
const andaluza=(()=>{
  const C='#f7f3e6',V='#1e7a55',A='#1f4fa3',O='#dc9c2c',N='#1d1f24',Q='#74bda9',T='#b4512f';
  // fondo, esquinas, estrella, medallón, número
  const P=[[C,Q,Q,C,V],[Q,C,V,C,V],[O,C,T,C,N],[T,C,O,C,'#7c3016'],[V,O,Q,C,'#12543a'],[A,C,O,C,A],[N,O,T,C,N],[C,A,O,A,C],[O,V,C,V,C],[A,O,C,O,N],[V,C,O,N,O],
  [T,N,O,N,C],[Q,N,C,T,C],[C,V,T,N,C],[N,Q,Q,O,N],[O,N,T,A,C],[A,Q,V,C,N]];
  const estrella=(x,y,r)=>'M'+Array.from({length:16},(_,i)=>{const a=i*Math.PI/8,q=i%2?r*.7654:r;return`${(x+q*Math.sin(a)).toFixed(1)} ${(y-q*Math.cos(a)).toFixed(1)}`}).join('L')+'Z';
  return i=>{const[bg,co,es,me,ink]=P[i%P.length],lazo=bg===C?N:C;
    return{bg,ink,arte:`<g stroke="${lazo}" stroke-width="2.6" stroke-linejoin="round"><path d="M50 0V100M0 50H100M0 0L100 100M100 0L0 100" fill="none"/>${esquinas((x,y)=>`<path d="${estrella(x,y,25)}" fill="${co}"/>`)}<path d="${estrella(50,50,46)}" fill="${es}"/></g><path d="${estrella(50,50,38)}" fill="${me}"/>`}}})();

/* Portuguesa: azul cobalto sobre blanco, con volutas y rosetas */
const portuguesa=(()=>{
  const a='#dbe8f7',b='#a9c8ec',c='#6d9bd8',d='#3b6fc0',e='#1f4a9e',f='#12306f',Y='#f2c230',M='#6b3f7d';
  // fondo, adorno, medallón, número
  const P=[[W,b,W,d],[a,d,W,e],[b,W,W,e],[c,f,W,f],[d,W,W,e],[e,b,W,f],[f,c,W,f],[W,e,e,W],[a,Y,f,Y],[Y,e,W,e],[f,Y,Y,f],
  [M,W,W,M],[Y,M,M,W],[d,Y,Y,f],[b,M,M,W],[W,M,Y,M],[e,W,M,W]];
  const roseta=(x,y,o,bg)=>Array.from({length:8},(_,i)=>disco(+(x+15*Math.cos(i*Math.PI/4)).toFixed(1),+(y+15*Math.sin(i*Math.PI/4)).toFixed(1),7,o)).join('')+disco(x,y,14,bg)+disco(x,y,8.5,o);
  const voluta=o=>`<path d="M50 1C43 6 43 12 50 18C57 12 57 6 50 1" fill="${o}"/><path d="M45 15C38 17 31 13 33 7C35 4 39 6 37 9M55 15C62 17 69 13 67 7C65 4 61 6 63 9" fill="none" stroke="${o}" stroke-width="2.6" stroke-linecap="round"/>`;
  const hoja=o=>`<path d="M50 -17C40 -8 41 4 50 15C59 4 60 -8 50 -17" fill="${o}"/><path d="M42 11C35 8 34 0 40 -4M58 11C65 8 66 0 60 -4" fill="none" stroke="${o}" stroke-width="2.6" stroke-linecap="round"/>`;
  return i=>{const[bg,o,me,ink]=P[i%P.length];
    const fuera=i%2?[[50,0],[100,50],[50,100],[0,50]].map(([x,y])=>roseta(x,y,o,bg)).join('')+gira(4,hoja(o),45):esquinas((x,y)=>roseta(x,y,o,bg))+gira(4,voluta(o));
    return{bg,ink,arte:fuera+`<g fill="${o}">${gira(12,'<circle cx="50" cy="20" r="7"/>')}</g>`+disco(50,50,32,bg)+disco(50,50,30.5,me)}}})();

/* Modernista: trencadís, trozos de cerámica rota alrededor de un sol */
const modernista=(()=>{
  const S='#5bb7d5',A='#1b7f9c',E='#2e9e6b',L='#a9c83f',Y='#f6c434',O='#ef8432',K='#e5533d',G='#b8336a',V='#6a4c9c',C='#f6efdc',N='#17365c';
  // trozos, medallón, número
  const P=[[['#e6dfc8','#fffaf0','#cfe3e6'],C,A],[[S,'#a5d8e6','#7cc8de'],C,N],[[Y,'#fbe08a','#f3d25f'],C,N],[[O,'#f7b27a',Y],C,'#8a3c06'],[[L,E,'#d5e29a'],C,'#1c6644'],[[K,'#c23a3a','#f2a08f'],C,'#9c2626'],[[A,S,N],C,N],[[V,'#a48bcb',C],V,C],[[G,K,Y],G,C],[[E,Y,A],Y,N],[[Y,K,S],N,Y],
  [[N,V,S],K,C],[[L,G,C],E,C],[[O,N,C],N,C],[[S,E,L],G,C],[[V,G,O],Y,N],[[N,Y,K],C,N]];
  return i=>{const[co,me,ink]=P[i%P.length];let z=i*7919+13;const azar=()=>(z=(z*48271)%2147483647)/2147483647;
    const m=11,an=Array.from({length:m},(_,j)=>(j+azar()*.6)*2*Math.PI/m),r1=an.map(()=>42+azar()*13);
    const pt=(j,r)=>{const q=an[j%m];return`${(50+r*Math.cos(q)).toFixed(1)} ${(50+r*Math.sin(q)).toFixed(1)}`};
    let arte='';
    for(let j=0;j<m;j++){const s=(j+1)%m;
      arte+=`<path d="M${pt(j,30)}L${pt(s,30)}L${pt(s,r1[s])}L${pt(j,r1[j])}Z" fill="${co[(j+(azar()<.3?1:0))%3]}"/>`;
      arte+=azar()<.5?`<path d="M${pt(j,r1[j])}L${pt(s,r1[s])}L${pt(s,95)}L${pt(j,95)}Z" fill="${co[(j+1)%3]}"/>`
        :`<path d="M${pt(j,r1[j])}L${pt(s,r1[s])}L${pt(j,95)}Z" fill="${co[(j+2)%3]}"/><path d="M${pt(s,r1[s])}L${pt(s,95)}L${pt(j,95)}Z" fill="${co[j%3]}"/>`}
    return{bg:C,ink,arte:`<g stroke="${C}" stroke-width="2.4" stroke-linejoin="round">${arte}</g>`+disco(50,50,33.5,C)+disco(50,50,31,me)}}})();

// pide = azulejo que hay que alcanzar, en cualquier tablero, para desbloquearla (en orden ascendente)
const COLECCIONES=[{id:'clasica',nombre:'Clásica',pide:0,dibuja:clasica},{id:'andaluza',nombre:'Andaluza',pide:512,dibuja:andaluza},
{id:'portuguesa',nombre:'Portuguesa',pide:1024,dibuja:portuguesa},{id:'modernista',nombre:'Modernista',pide:2048,dibuja:modernista}];
const azulejo=(id,v,numero=true)=>{
  const{bg,ink,arte}=COLECCIONES.find(c=>c.id===id).dibuja(Math.log2(v)-1),s=String(v),fs=[0,38,34,27,22,18,15][s.length]||13;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill="${bg}"/>${arte}${numero?`<text x="50" y="${50+fs*.35}" font-size="${fs}" fill="${ink}">${s}</text>`:disco(50,50,12,ink)}<path d="M0 0H100L97 3H3V97L0 100Z" fill="#fff" opacity=".45"/><path d="M100 100V0L97 3V97H3L0 100Z" fill="#0a1a50" opacity=".22"/></svg>`};
return{COLECCIONES,azulejo}})();
