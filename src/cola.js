export const clave=x=>x.tipo+":"+x.id;

export function moverEnCola(cola,item,delta){
  const i=cola.findIndex(x=>clave(x)===clave(item));
  const j=i+delta;
  if(i<0||j<0||j>=cola.length)return cola;
  const orden=[...cola];
  [orden[i],orden[j]]=[orden[j],orden[i]];
  return orden;
}

// Tanto el anuncio de la siguiente canción como el avance usan este orden.
export function destino(cola,actual,delta){
  if(!actual)return cola.length?{item:cola[0],indice:0}:null;
  const n=actual.videos?.length??0;
  const indice=actual.indice+delta;
  if(n&&indice>=0&&indice<n)return {item:actual,indice};
  const i=cola.findIndex(x=>clave(x)===clave(actual));
  if(cola.length && (cola.length>1||i<0)){
    const j=i<0?(delta>0?0:cola.length-1):(i+delta+cola.length)%cola.length;
    return {item:cola[j],indice:delta<0&&cola[j].tipo==="lista"?-1:0};
  }
  if(n>1)return {item:actual,indice:delta>0?0:n-1};
  return null;
}


// -1 pide la última pista cuando todavía no conocemos la longitud.
export function indiceInicial(indice,total){
  return indice===-1?total-1:Math.max(0,Math.min(indice??0,total-1));
}
