export const STATS = ["vida","fuerza","magia","encanto"];
export const ETIQUETAS = ["Vida","Fuerza","Magia","Encanto"];
export const TOPE = 15;

export function validarAtributos({limites={}, extras=[]}={}) {
  if(!limites || typeof limites!=="object" || Array.isArray(limites) ||
    Object.entries(limites).some(([k,v])=>!STATS.includes(k)||!Number.isSafeInteger(v)||v<1))
    throw Error("Los límites deben ser enteros positivos.");
  if(!Array.isArray(extras)||extras.length>3)throw Error("Solo se admiten tres estadísticas nuevas por origen.");
  const nombres=new Set(STATS);
  const lista=extras.map(({nombre,valor,max})=>{
    const n=typeof nombre==="string"?nombre.trim():"";
    const clave=n.toLowerCase();
    if(!n||n.length>30||nombres.has(clave))throw Error("Escribe nombres distintos de hasta 30 caracteres.");
    nombres.add(clave);
    if(!Number.isSafeInteger(valor)||!Number.isSafeInteger(max)||max<1||valor<0||valor>max)
      throw Error("Revisa "+n+". El valor debe estar entre 0 y su máximo.");
    return {nombre:n,valor,max};
  });
  return {limites:{...limites},extras:lista};
}

// La primera habilidad equipada con límite explícito tiene prioridad.
export function limite(p,k){
  for(const h of (p.habilidades??[]).slice(0,5)){
    const valor=h.atributos?.limites?.[k];
    if(valor!=null)return valor;
  }
  const r=p.raza?.reglas;
  return k==="vida" ? (r?.aplicarVida?r.vidaMax:TOPE) : (r?.atributos?.limites?.[k]??TOPE);
}

export function ajustarLimites(p){
  const cambios={};
  if(p.stats && STATS.some(k=>p.stats[k]>limite(p,k))){
    cambios.stats={...p.stats};
    for(const k of STATS)cambios.stats[k]=Math.min(p.stats[k],limite(p,k));
  }
  for(const k of ["vida","magia"])if(p[k+"Actual"]>limite(p,k))cambios[k+"Actual"]=limite(p,k);
  return cambios;
}

export function extrasFicha(p){
  const origenes=[p.raza,...(p.habilidades??[])];
  return origenes.flatMap((origen,i)=>{
    const atributos=i===0?origen?.reglas?.atributos:origen.atributos;
    return (atributos?.extras??[]).map(e=>({...e,origen:origen.nombre,
      clave:JSON.stringify([i===0?"raza":"habilidad",origen.origenId,e.nombre])}));
  });
}

export function modificarExtras(p,valores){
  const cambios={};
  const disponibles=extrasFicha(p);
  for(const [clave,valor] of Object.entries(valores)){
    const e=disponibles.find(f=>f.clave===clave);
    if(!e||!Number.isSafeInteger(valor)||valor<0||valor>e.max)throw Error("Revisa las estadísticas nuevas de la ficha.");
    const [tipo,id,nombre]=JSON.parse(clave);
    let origen;
    if(tipo==="raza"){
      cambios.raza??=structuredClone(p.raza);
      origen=cambios.raza.reglas;
    }else{
      cambios.habilidades??=structuredClone(p.habilidades);
      origen=cambios.habilidades.find(h=>h.origenId===id);
    }
    origen.atributos.extras.find(x=>x.nombre===nombre).valor=valor;
  }
  return cambios;
}
