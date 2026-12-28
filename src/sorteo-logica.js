// src/sorteo-logica.js
import { sectores, pesoValido, claveVariante, valorDado, disponibles } from "./ruleta-logica.js";

import { STATS, ETIQUETAS, referenciaRaza, aplicarEstadisticas, idsBasicas, habilidadDe } from "./razas.js";
export { STATS };

async function girar(deps, grupo, titulo, nombres, claves) {
  const tabla = grupo === "spawn" ? null : deps.probabilidades?.[grupo];
  const pesos = claves.map(k => pesoValido(tabla?.[k]) ? tabla[k] : 1);
  if (!pesos.some(p => p > 0)) return -1;
  const azar = Math.min(1 - Number.EPSILON, (deps.rng ?? Math.random)());
  const idx = sectores(nombres.length, pesos).findIndex(s => azar < s.fin);
  await deps.girar(titulo, nombres, idx, tabla ? pesos : undefined);
  return idx;
}

export async function sortearEntrada(deps, cat, titulo) {
  const lista = deps.entradas(cat);
  if (!lista.length) return null;
  const idx = await girar(deps, cat, titulo, lista.map(e=>e.nombre), lista.map(e=>e.id));
  return lista[idx] ?? null;
}

export async function sortearHabilidad(deps, excluirIds, titulo) {
  const disp = disponibles(deps.entradas("habilidades"), excluirIds);
  if (!disp.length) return null;
  const idx = await girar(deps, "habilidades", titulo, disp.map(e=>e.nombre), disp.map(e=>e.id));
  if (idx < 0) return null;

  const hab = disp[idx];
  const variante = await sortearVariante(deps, hab);
  return habilidadDe(hab, variante);
}

async function sortearVariante(deps, entrada) {
  const opciones = entrada.subOpciones ?? [];
  if (!opciones.length) return null;
  await deps.pausa(1200);
  const indice = await girar(deps, "sub_"+entrada.id, entrada.nombre + ": ¿cuál te toca?", opciones, opciones.map(claveVariante));
  if (indice < 0) throw Error("Revisa las probabilidades de " + entrada.nombre);
  return opciones[indice];
}

export async function sortearRaza(deps, titulo) {
  const entrada = await sortearEntrada(deps, "razas", titulo);
  if (!entrada) return null;
  const subraza = await sortearVariante(deps, entrada);
  return referenciaRaza(entrada, subraza);
}

export async function elegirRaza(deps, nombre, opciones = {}) {
  if (opciones.razaId) {
    const elegida = deps.entradas("razas").find(e => e.id === opciones.razaId);
    if (!elegida) throw new Error("La raza ya no está disponible.");
    return referenciaRaza(elegida, opciones.subraza);
  }
  return sortearRaza(deps, "Raza de " + nombre);
}

export async function prepararHabilidades(deps, nombre, raza, manuales) {
  const buscar = id => deps.entradas("habilidades").find(e => e.id === id);
  const habilidades = [], usadas = [...idsBasicas(raza)];
  for (const id of usadas) {
    const entrada = buscar(id);
    if (!entrada) throw new Error("Falta una habilidad básica. Revisa la raza en Datos.");
    const variante = await sortearVariante(deps, entrada);
    habilidades.push({ ...habilidadDe(entrada, variante), basicaRacial: true });
  }
  let habilidadesMax;
  if (manuales) {
    if (manuales.length > 3) throw new Error("Hay hasta tres ranuras iniciales.");
    habilidadesMax = Math.max(1, manuales.length);
    for (const {id, variante} of manuales) {
      if (usadas.includes(id)) throw new Error("La habilidad ya está equipada o es básica de la raza.");
      habilidades.push(habilidadDe(buscar(id), variante));
      usadas.push(id);
    }
  } else {
    await deps.pausa(800);
    const cantidades = ["1","2","3"];
    const titulo = usadas.length ? "¿Cuántas habilidades más tendrá " : "¿Cuántas habilidades tendrá ";
    const indice = await girar(deps, "cantidad", titulo + nombre + "?", cantidades, cantidades);
    if (indice < 0) throw Error("Revisa las probabilidades de cantidad de habilidades.");
    habilidadesMax = indice + 1;
    for (let i = 0; i < habilidadesMax; i++) {
      await deps.pausa(1000);
      const hab = await sortearHabilidad(deps, usadas, "Habilidad " + (i+1) + " de " + habilidadesMax);
      if (!hab) break;
      habilidades.push(hab);
      usadas.push(hab.origenId);
    }
  }
  if (deps.entradas("spawn").length) await deps.pausa(800);
  const spawn = await sortearEntrada(deps, "spawn", "Punto de partida de " + nombre);
  return { raza, habilidades, habilidadesMax, spawn: spawn?.nombre ?? null, spawnId: spawn?.id ?? null };
}

export async function tirarEstadisticas(deps, nombre, preparado) {
  const valores = STATS.map(() => valorDado(0, 4, deps.rng));
  await deps.dados("Estadísticas de " + nombre, 4, valores, ETIQUETAS);
  const tirada = Object.fromEntries(STATS.map((k, i) => [k, valores[i]]));
  return { ...preparado, tirada, ...aplicarEstadisticas(tirada, preparado.raza) };
}

export async function sortearPersonaje(deps, nombre, opciones) {
  const raza = await elegirRaza(deps, nombre, opciones);
  const preparado = await prepararHabilidades(deps, nombre, raza, opciones?.manuales);
  return tirarEstadisticas(deps, nombre, preparado);
}
