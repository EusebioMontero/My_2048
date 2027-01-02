// Reglas del tablero, comunes al juego y al servidor de duelos, que repite cada jugada para llevar la cuenta de los puntos.
// Si cambian aquí, cambian en los dos sitios: hay que publicar los dos a la vez (al fusionar en main se hace solo).
// Una partida es {t:fichas, x:huecos abiertos}; una ficha, {id, v:valor, p:fila*n+columna, k:eslabón de su cadena}.
// Direcciones: 0 izquierda, 1 arriba, 2 derecha, 3 abajo.
globalThis.REGLAS=(()=>{
  const casillas=(n,x=0)=>[...Array(n*n+n).keys()].filter(p=>p<n*n||p%n>=n-x);
  const lineas=(n,x,d)=>{const ls=Array.from({length:d%2?n:n+1},()=>[]);
    for(const p of casillas(n,x))ls[d%2?p%n:Math.floor(p/n)].push(p);
    return d>1?ls.map(l=>l.reverse()):ls};
  const at=(ts,p)=>ts.find(t=>t.p===p);
  /** Pone un 2 (o un 4, una de cada diez veces) en una casilla libre y devuelve su id. */
  const nace=(n,{t:ts,x},id,azar=Math.random)=>{const free=casillas(n,x).filter(p=>!at(ts,p));const t={id:id(),v:azar()<.9?2:4,p:free[azar()*free.length|0]};ts.push(t);return t.id};
  const desliza=(n,{t:ts,x},d,id)=>{
    const out=[],gone=[],made=[];let gain=0,moved=false;
    for(const ps of lineas(n,x,d)){let k=0,last=null,previo=0;
      for(const p of ps){const t=at(ts,p);if(!t)continue;
        if(last&&last.v===t.v){                       // cada ficha se une una sola vez por jugada
          const m={id:id(),v:t.v*2,p:last.p,k:1+Math.max(previo,t.k|0)};out[out.length-1]=m;gone.push({...last},{...t,p:last.p});made.push(m.id);gain+=m.v;last=null;moved=true
        }else{last={id:t.id,v:t.v,p:ps[k++]};previo=t.k|0;if(last.p!==t.p)moved=true;out.push(last)}}}
    return{out,gone,made,gain,moved}};
  const atascado=(n,st)=>st.t.length===casillas(n,st.x).length&&![0,1,2,3].some(d=>desliza(n,st,d,()=>0).moved);
  /** Azar repetible: con la misma semilla, los dos rivales reciben los mismos azulejos en la jugada número `paso`. */
  const sorteo=(semilla,paso)=>{let a=semilla+Math.imul(paso,0x9E3779B1)|0;
    return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}};
  /** Tablero con el que empieza un duelo. */
  const salida=(n,semilla,id)=>{const st={t:[],x:0},azar=sorteo(semilla,0);nace(n,st,id,azar);nace(n,st,id,azar);return st.t};
  return{casillas,nace,desliza,atascado,sorteo,salida};
})();
