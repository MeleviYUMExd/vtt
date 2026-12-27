// Las claves se resuelven contra la habilidad vigente, incluso en fichas antiguas.
import { STATS, ETIQUETAS } from "./razas.js";

export const etiquetaStat = clave => ETIQUETAS[STATS.indexOf(clave)];
export function validarVinculos(lista) {
  if (!Array.isArray(lista) || lista.length > 3 || new Set(lista).size !== lista.length ||
      lista.some(k => !STATS.includes(k))) throw new Error("Elige hasta tres estadísticas distintas del juego.");
  return [...lista];
}

export function consultarEstadisticas(pj, habilidad, catalogo) {
  const entrada = catalogo.find(e => e.id === habilidad.origenId && e.categoria === "habilidades");
  return (entrada?.estadisticas ?? []).map(clave => ({
    clave, nombre: etiquetaStat(clave), valor: pj.stats[clave],
    actual: (clave === "vida" ? pj.vidaActual : clave === "magia" ? pj.magiaActual : undefined) ?? pj.stats[clave]
  }));
}
