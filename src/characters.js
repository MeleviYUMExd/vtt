import { db, doc, collection, setDoc, runTransaction, updateDoc, deleteDoc, onSnapshot, serverTimestamp } from "./firebase.js";

import { aplicarFicha, inventarioActual } from "./ficha-logica.js";

import { STATS, TOPE as STAT_MAX, limiteVida, idsBasicas, numeroBasicas, reglasRaza, basicasValidas } from "./razas.js";

// Limpia una referencia a una entrada del compendio.
// Devuelve siempre { origenId, nombre } y nada más.
function limpiarReferencia(obj) {
  return {
    origenId: obj?.origenId ?? null,
    nombre: String(obj?.nombre ?? "").trim().slice(0, 40)
  };
}

// Convierte un valor en un entero entre min y max.
// Si no es un número válido, devuelve min.
function entero(valor, min, max) {
  const num = Number(valor);
  if (!Number.isFinite(num)) return min;
  return Math.round(Math.min(Math.max(num, min), max));
}

function limpiarStats(stats, raza) {
  const resultado = {};
  for (const clave of STATS) {
    resultado[clave] = entero(stats?.[clave], 0, clave === "vida" ? limiteVida(raza) : STAT_MAX);
  }
  return resultado;
}

// Limpia la lista de habilidades: máximo "limite" elementos,
// cada una con origenId, nombre y nivelActual (0 a 10).
function limpiarHabilidades(lista, limite) {
  const segura = Array.isArray(lista) ? lista.slice(0, limite) : [];
  return segura.map((h) => ({
    origenId: h?.origenId ?? null,
    nombre: String(h?.nombre ?? "").trim().slice(0, 100),
    ...(h?.basicaRacial ? { basicaRacial: true } : {}),
    ...(h?.variante ? { variante: h.variante } : {}),
    ...(h?.niveles ? { niveles: h.niveles.slice(0, 10) } : {}),
    nivelActual: entero(h?.nivelActual, 0, 10)
  }));
}


// Junta todo en un único objeto limpio, listo para guardar.
function limpiarDatos(datos = {}) {
  const habilidadesMax = entero(datos.habilidadesMax, 1, 3);
  const habilidadesExtra = entero(datos.habilidadesExtra, 0, 2);
  const raza = { ...limpiarReferencia(datos.raza), ...(datos.raza?.subraza ? { subraza: datos.raza.subraza } : {}) };
  if (datos.raza?.reglas) {
    raza.reglas = reglasRaza(datos.raza.reglas);
    raza.bonoAplicado = datos.raza.bonoAplicado ?? 0;
  }
  // Los valores ya son finales, incluso si se guarda la ficha por segunda vez.
  const stats = limpiarStats(datos.stats, raza);
  const limite = habilidadesMax + habilidadesExtra + numeroBasicas(datos);
  const habilidades = limpiarHabilidades(datos.habilidades, limite);
  if (!basicasValidas(raza, habilidades)) {
    throw new Error("Habilidades raciales inválidas.");
  }

  const nombre = String(datos.nombre ?? "").trim().slice(0, 30);
  if (!nombre) throw new Error("El nombre es obligatorio.");

  return {
    nombre,
    stats,
    vidaActual: stats.vida,
    magiaActual: stats.magia,
    raza,
    spawn: limpiarReferencia(typeof datos.spawn === "string" ? {origenId: datos.spawnId, nombre: datos.spawn} : datos.spawn),
    habilidadesMax,
    habilidadesExtra,
    habilidades,
    inventario: inventarioActual(datos.inventario),
    estado: "vivo"
  };
}
// Escucha todos los personajes de la sala. Llama a cb(lista) cada vez que algo cambia.
// Devuelve una función para dejar de escuchar.
export function escucharPersonajes(codigo, cb, cbError) {
  return onSnapshot(
    collection(db, "salas", codigo, "personajes"),
    (snap) => cb(snap.docs.map((d) => ({ ...d.data(), id: d.id }))),
    cbError
  );
}

// Guarda un personaje nuevo en salas/{codigo}/personajes y devuelve su id.
export async function crearPersonaje(codigo, datos) {
  const limpio = limpiarDatos(datos);
  const ref = doc(collection(db, "salas", codigo, "personajes"));
  await setDoc(ref, {
    ...limpio,
    meta: { duenoUid: null, creadoEn: serverTimestamp() }
  });
  return ref.id;
}

export async function cambiarFicha(codigo, id, op) {
  const ref = doc(db, "salas", codigo, "personajes", id);
  await runTransaction(db, async (tx) => {
    const pj = await tx.get(ref);
    if (!pj.exists()) throw new Error("Este personaje ya no existe.");
    let entrada;
    if (op.entradaId) {
      const e = await tx.get(doc(db, "salas", codigo, "compendio", op.entradaId));
      if (e.exists()) entrada = { ...e.data(), id: e.id };
    }
    const basicas = op.tipo === "raza" ? await Promise.all(idsBasicas(entrada).map(async id => {
      const h = await tx.get(doc(db, "salas", codigo, "compendio", id));
      if (!h.exists() || h.data().categoria !== "habilidades") throw new Error("Revisa las básicas de esta raza en Datos.");
      return { ...h.data(), id };
    })) : [];
    tx.update(ref, aplicarFicha(pj.data(), op, entrada, basicas));
  });
}

export function borrarPersonaje(codigo, id) {
  return deleteDoc(doc(db, "salas", codigo, "personajes", id));
}

export function renombrarPersonaje(codigo, id, nombre) {
  const limpio = String(nombre ?? "").trim().slice(0, 30);
  if (!limpio) throw new Error("El nombre es obligatorio.");
  return updateDoc(doc(db, "salas", codigo, "personajes", id), { nombre: limpio });
}

// Campos que se pueden subir o bajar con flechas, y su rango.
const CAMPOS_AJUSTABLES = {
  vidaActual: [0, STAT_MAX],
  magiaActual: [0, STAT_MAX],
  "stats.vida": [0, STAT_MAX],
  "stats.fuerza": [0, STAT_MAX],
  "stats.magia": [0, STAT_MAX],
  "stats.encanto": [0, STAT_MAX],
  habilidadesMax: [1, 3],
  habilidadesExtra: [0, 2]
};

export function ajustarCampo(codigo, id, campo, valor) {
  const rango = Object.hasOwn(CAMPOS_AJUSTABLES, campo) && CAMPOS_AJUSTABLES[campo];
  if (!rango) throw new Error("Campo no permitido.");
  const ref = doc(db,"salas",codigo,"personajes",id);
  return runTransaction(db,async tx=>{
    const p=(await tx.get(ref)).data();
    if (!p) throw new Error("El personaje ya no existe.");
    const vida = campo === "vidaActual" || campo === "stats.vida";
    const nuevo = entero(valor, rango[0], vida ? limiteVida(p.raza) : rango[1]);
    if (campo === "habilidadesMax" || campo === "habilidadesExtra") {
      const capacidad = nuevo + (campo === "habilidadesMax" ? (p.habilidadesExtra ?? 0) : (p.habilidadesMax ?? 1));
      if (capacidad + numeroBasicas(p) < p.habilidades.length) throw new Error("Quita primero una habilidad de las ranuras ocupadas.");
    }
    tx.update(ref,{[campo]:nuevo});
  });
}

export function actualizarPersonaje(codigo, id, datos) {
  const nombre = String(datos?.nombre ?? "").trim().slice(0, 30);
  if (!nombre) throw new Error("El nombre es obligatorio.");
  const ref = doc(db, "salas", codigo, "personajes", id);
  return runTransaction(db, async tx => {
    const p = (await tx.get(ref)).data();
    if (!p) throw new Error("El personaje ya no existe.");
    tx.update(ref, { nombre, stats: limpiarStats(datos?.stats, p.raza) });
  });
}

// Si muere, pierde al dueño (se guarda en duenoAnterior como historial).
export function cambiarEstadoPersonaje(codigo, id, nuevoEstado, duenoActual = null) {
  if (nuevoEstado !== "vivo" && nuevoEstado !== "muerto") {
    throw new Error("Estado no permitido.");
  }
  const cambios = { estado: nuevoEstado };
  if (nuevoEstado === "muerto") {
    cambios["meta.duenoAnterior"] = duenoActual || null;
    cambios["meta.duenoUid"] = null;
  }
  return updateDoc(doc(db, "salas", codigo, "personajes", id), cambios);
}

export function asignarDueno(codigo, id, uid) {
  return updateDoc(doc(db, "salas", codigo, "personajes", id), { "meta.duenoUid": uid || null });
}
