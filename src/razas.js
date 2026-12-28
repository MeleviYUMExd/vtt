// Reglas de catálogo y copia estable de las reglas que recibió la ficha.
import { construirHabilidad } from "./ruleta-logica.js";

import {STATS,ETIQUETAS,TOPE,limite,validarAtributos,ajustarLimites} from "./atributos.js";
export {STATS,ETIQUETAS,TOPE};
export const CANTIDAD_BASICAS = 4;

export function reglasRaza(r = {}) {
  if (!r || typeof r !== "object" || Array.isArray(r)) throw new Error("Reglas raciales inválidas.");
  const { estadistica = "fuerza", bono = 0, aplicarBono = true, vidaMax = TOPE,
    aplicarVida = true, basicasActivas = false, basicas = [] } = r;
  if (!STATS.includes(estadistica) || !Number.isSafeInteger(bono)) throw new Error("Elige una estadística y un bono entero.");
  if (!Number.isSafeInteger(vidaMax) || vidaMax < 1) throw new Error("La vida máxima debe ser un entero positivo.");
  if (![aplicarBono, aplicarVida, basicasActivas].every(v => typeof v === "boolean")) throw new Error("Activación racial inválida.");
  if (!Array.isArray(basicas) || basicas.length > CANTIDAD_BASICAS ||
      (basicasActivas && basicas.length !== CANTIDAD_BASICAS) || new Set(basicas).size !== basicas.length ||
      basicas.some(id => typeof id !== "string" || !/^[\p{L}\p{N}_-]{1,120}$/u.test(id) || /^__.*__$/.test(id))) {
    throw new Error("Elige cuatro habilidades básicas distintas del catálogo.");
  }
  return { ...(r.atributos?{atributos:validarAtributos(r.atributos)}:{}), estadistica, bono, aplicarBono, vidaMax, aplicarVida, basicasActivas, basicas: [...basicas] };
}

export function referenciaRaza(entrada, subraza = "") {
  if (!entrada) return null;
  if (subraza && !entrada.subOpciones?.includes(subraza)) throw new Error("Subraza inválida.");
  return { origenId: entrada.id, nombre: entrada.nombre, ...(subraza ? {subraza} : {}),
    ...(entrada.reglas ? {reglas: reglasRaza({...entrada.reglas,basicasActivas:false,basicas:[]})} : {}) };
}

export const limiteVida = raza => raza?.reglas?.aplicarVida ? raza.reglas.vidaMax : TOPE;
export const idsBasicas = raza => raza?.reglas?.basicasActivas ? raza.reglas.basicas : [];
export const numeroBasicas = p => (p.habilidades ?? []).filter(h => h.basicaRacial).length;
export const capacidad = p => (p.habilidadesMax ?? 1) + (p.habilidadesExtra ?? 0) + numeroBasicas(p);

export function basicasValidas(raza, habilidades) {
  const ids = idsBasicas(raza);
  return ids.every(id => habilidades.filter(h => h.origenId === id).length === 1)
    && habilidades.every(h => !h.basicaRacial || (h.basicaRacial === true && ids.includes(h.origenId)));
}

export function resumenReglas(raza) {
  const r = raza?.reglas;
  const partes = [];
  if (r?.aplicarBono && r.bono) partes.push(ETIQUETAS[STATS.indexOf(r.estadistica)] + (r.bono > 0 ? " +" : " ") + r.bono);
  partes.push("Vida máx. " + limiteVida(raza));
  for(const e of r?.atributos?.extras??[])partes.push(e.nombre+" "+e.valor+"/"+e.max);
  return partes.join(" · ");
}

// La tirada queda intacta. Guardamos solo el incremento efectivo, incluso si se alcanzó el tope.
export function aplicarEstadisticas(tirada, raza, habilidades=[]) {
  const r = raza?.reglas;
  const stats = { ...tirada };
  for(const k of STATS)stats[k]=Math.min(limite({raza,habilidades},k),stats[k]);
  if (!r) return { stats, raza };
  const k = r.estadistica, antes = stats[k];
  const tope = limite({raza,habilidades},k);
  stats[k] = Math.max(0, Math.min(tope, tirada[k] + (r.aplicarBono ? r.bono : 0)));
  return { stats, raza: { ...raza, bonoAplicado: stats[k] - antes } };
}

export function habilidadDe(entrada, variante = "") {
  if (!entrada || (entrada.categoria && entrada.categoria !== "habilidades")) throw new Error("Falta una habilidad en el catálogo. Revisa la configuración de la raza.");
  if (variante && !entrada.subOpciones?.includes(variante)) throw new Error("Variante inválida.");
  return { ...construirHabilidad(entrada, variante), ...(entrada.atributos?{atributos:validarAtributos(entrada.atributos)}:{}), ...(variante ? {variante} : {}),
    ...(entrada.niveles?.length ? {niveles: [...entrada.niveles]} : {}) };
}

export function cambiarRaza(p, raza) {
  const habilidades = (p.habilidades??[]).filter(h=>!h.basicaRacial);
  const nuevaFicha={...p,raza,habilidades};
  if(raza?.origenId && raza.origenId===p.raza?.origenId) conservarExtras(raza.reglas,p.raza.reglas);
  const anterior = p.raza?.reglas, nueva = raza?.reglas;
  const mismoBono = anterior?.estadistica === nueva?.estadistica &&
    anterior?.aplicarBono === nueva?.aplicarBono && anterior?.bono === nueva?.bono;
  // No recalcular si el Loremaster bajó una estadística después de crear la ficha.
  if (mismoBono) {
    const actual = nueva ? {...raza, bonoAplicado: p.raza.bonoAplicado ?? 0} : raza;
    return { raza: actual, habilidades, ...ajustarLimites(nuevaFicha) };
  }
  const base = { ...p.stats };
  if (p.raza?.bonoAplicado) {
    const k = p.raza.reglas.estadistica;
    base[k] = Math.max(0, Math.min(limite(p,k), base[k] - p.raza.bonoAplicado));
  }
  const final = aplicarEstadisticas(base, raza, habilidades);
  // Conservar el daño y la magia gastada. Reaplicar la misma raza no cura ni repite el bono.
  function recurso(k, actual, max) {
    const previo = anterior?.estadistica === k ? (p.raza.bonoAplicado ?? 0) : 0;
    const nuevo = nueva?.estadistica === k ? (final.raza.bonoAplicado ?? 0) : 0;
    return Math.min(max, Math.max(0, actual + nuevo - previo));
  }
  return { ...final, habilidades,
    vidaActual: recurso("vida", p.vidaActual, limite(nuevaFicha,"vida")),
    magiaActual: recurso("magia", p.magiaActual, limite(nuevaFicha,"magia")) };
}

export function conservarExtras(nueva,previa){
  for(const e of nueva?.atributos?.extras??[]){
    const anterior=previa?.atributos?.extras.find(x=>x.nombre===e.nombre);
    if(anterior)e.valor=Math.min(anterior.valor,e.max);
  }
}
