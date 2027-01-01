// Filtro de nombres ofensivos: los nombres se ven en el ranking. Es una primera barrera; lo que se cuele se puede denunciar desde el juego.
// Dentro de otra palabra también cuentan. Solo van aquí las que no aparecen en palabras ni nombres normales.
const TROZOS = ['hijoput', 'hijaput', 'hijodeput', 'hijadeput', 'gilipoll', 'maricon', 'mierda', 'subnormal', 'retrasad', 'cabron', 'imbecil', 'estupid', 'follar', 'follad', 'chupapoll', 'comepoll', 'mamapoll',
  'negrata', 'sudaca', 'pederast', 'pedofil', 'violador', 'hitler', 'putita', 'putero', 'putilla', 'coñazo', 'pendej', 'porno', 'fuck', 'nigger', 'nigga', 'faggot', 'bitch', 'whore', 'pussy', 'asshole', 'motherf'];
// Solo cuentan como palabra suelta: «Computadora», «Penélope» o «Ignazio» son válidos.
const SUELTAS = ['idiota', 'idiotas', 'idiot', 'tonto', 'tonta', 'puta', 'puto', 'putas', 'putos', 'polla', 'pollas', 'coño', 'coños', 'pene', 'penes', 'culo', 'culos', 'nazi', 'nazis', 'sexo', 'tetas', 'zorra', 'zorras', 'marica', 'maricas', 'verga', 'picha', 'porn', 'sex', 'shit', 'cunt', 'rape', 'slut', 'penis'];
// Cifras que se usan como letras: «1d10ta», «gi1ipollas».
const CIFRAS = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b' };

// Quita tildes y mayúsculas, pero conserva la ñ: «cono» es una palabra normal.
const llano = t => t.toLowerCase().normalize('NFD').replace(/n\u0303/g, 'ñ').replace(/[\u0300-\u036f]/g, '');

export const ofende = nombre => {
  const n = llano(nombre).replace(/(.)\1{2,}/g, '$1'), letras = n.replace(/[0134578]/g, c => CIFRAS[c]), eles = n.replace(/1/g, 'l').replace(/[034578]/g, c => CIFRAS[c]);
  return [n, letras, eles].some(t => {
    const junto = t.replace(/[ _-]/g, ''), palabras = [junto, ...t.split(/[ _-]/)].flatMap(p => [p, p.replace(/^\d+|\d+$/g, '')]);
    return TROZOS.some(x => junto.includes(x)) || SUELTAS.some(x => palabras.includes(x));
  }) || SUELTAS.includes(n.replace(/[\d _-]/g, ''));
};
