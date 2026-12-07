import { db, doc, collection, setDoc, runTransaction, updateDoc, deleteDoc, onSnapshot, serverTimestamp } from "./firebase.js";

import { aplicarFicha, inventarioActual } from "./ficha-logica.js";

// Las 4 estadísticas esenciales de todo personaje.
const STATS = ["vida", "fuerza", "magia", "encanto"];
const STAT_MAX = 15;   // tope de cada estadística (la tirada inicial va de 0 a 4)

// Limpia una referencia a una entrada del compendio.
// Devuelve siempre { origenId, nombre } y nada más.
function limpiarReferencia(obj) {
  return {
    origenId: obj?.origenId ?? null,
    nombre: String(obj?.nombre ?? "").trim().slice(0, 30)
  };
}

// Convierte un valor en un entero entre min y max.
// Si no es un número válido, devuelve min.
function entero(valor, min, max) {
  const num = Number(valor);
  if (!Number.isFinite(num)) return min;
  return Math.round(Math.min(Math.max(num, min), max));
}

// Devuelve { vida, fuerza, magia, encanto }, cada una entera entre 0 y STAT_MAX.
function limpiarStats(stats) {
  const resultado = {};
  for (const clave of STATS) {
    resultado[clave] = entero(stats?.[clave], 0, STAT_MAX);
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
    ...(h?.variante ? { variante: h.variante } : {}),
    ...(h?.niveles ? { niveles: h.niveles.slice(0, 10) } : {}),
    nivelActual: entero(h?.nivelActual, 0, 10)
  }));
}


// Junta todo en un único objeto limpio, listo para guardar.
function limpiarDatos(datos = {}) {
  const habilidadesMax = entero(datos.habilidadesMax, 1, 3);
  const habilidadesExtra = entero(datos.habilidadesExtra, 0, 2);
  const stats = limpiarStats(datos.stats);

  const nombre = String(datos.nombre ?? "").trim().slice(0, 30);
  if (!nombre) throw new Error("El nombre es obligatorio.");

  return {
    nombre,
    stats,
    vidaActual: stats.vida,
    magiaActual: stats.magia,
    raza: { ...limpiarReferencia(datos.raza), nombre: datos.raza?.nombre ?? "", ...(datos.raza?.subraza ? { subraza: datos.raza.subraza } : {}) },
    spawn: limpiarReferencia(datos.spawn),
    habilidadesMax,
    habilidadesExtra,
    habilidades: limpiarHabilidades(datos.habilidades, habilidadesMax + habilidadesExtra),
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
    tx.update(ref, aplicarFicha(pj.data(), op, entrada));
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
  const rango = CAMPOS_AJUSTABLES[campo];
  if (!rango) throw new Error("Campo no permitido.");
  const ref = doc(db,"salas",codigo,"personajes",id);
  const nuevo = entero(valor,rango[0],rango[1]);
  if (campo === "habilidadesMax" || campo === "habilidadesExtra") {
    return runTransaction(db,async tx=>{
      const p=(await tx.get(ref)).data();
      if (!p) throw new Error("El personaje ya no existe.");
      const capacidad = nuevo + (campo === "habilidadesMax" ? p.habilidadesExtra : p.habilidadesMax);
      if (capacidad < p.habilidades.length) throw new Error("Quita primero una habilidad de las ranuras ocupadas.");
      tx.update(ref,{[campo]:nuevo});
    });
  }
  return updateDoc(ref,{[campo]:nuevo});
}

export function actualizarPersonaje(codigo, id, datos) {
  const nombre = String(datos?.nombre ?? "").trim().slice(0, 30);
  if (!nombre) throw new Error("El nombre es obligatorio.");
  return updateDoc(doc(db, "salas", codigo, "personajes", id), {
    nombre,
    stats: limpiarStats(datos?.stats)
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
