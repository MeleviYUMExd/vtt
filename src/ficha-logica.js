import { ajustarLimites } from "./atributos.js";
import { conservarExtras, capacidad, cambiarRaza, referenciaRaza, habilidadDe, idsBasicas } from "./razas.js";

export const claveObjeto = (o) => o.origenId ? "id:" + o.origenId : "antiguo:" + o.nombre;

function unidades(n) {
  if (!Number.isSafeInteger(n) || n < 1) throw new Error("La cantidad debe ser un entero positivo.");
  return n;
}

export function inventarioActual(lista = []) {
  const filas = new Map();
  for (const item of lista) {
    const clave = claveObjeto(item);
    const cantidad = unidades((filas.get(clave)?.cantidad ?? 0) + unidades(item.cantidad ?? 1));
    filas.set(clave, { origenId: item.origenId ?? null, nombre: item.nombre, cantidad });
  }
  return [...filas.values()];
}

function editarInventario(p, op, entrada) {
  const filas = inventarioActual(p.inventario);
  const i = filas.findIndex((item) => claveObjeto(item) === op.clave);
  const item = filas[i];
  if (op.tipo !== "dar" && !item) throw new Error("El objeto ya no está en la ficha.");
  function agregar(cantidad) {
    if (entrada?.categoria !== "objetos") throw new Error("Elige un objeto de la base.");
    const mismo = filas.find((o) => o.origenId === entrada.id);
    if (mismo) mismo.cantidad = unidades(mismo.cantidad + unidades(cantidad));
    else filas.push({ origenId: entrada.id, nombre: entrada.nombre, cantidad: unidades(cantidad) });
  }
  switch (op.tipo) {
    case "dar": agregar(op.cantidad); break;
    case "reemplazarObjeto": filas.splice(i, 1); agregar(item.cantidad); break;
    case "quitarObjeto": filas.splice(i, 1); break;
    case "cantidad": item.cantidad = unidades(op.cantidad); break;
    case "consumir":
      if (item.cantidad === 1) filas.splice(i, 1);
      else item.cantidad--;
      break;
    default: throw new Error("Acción de inventario inválida.");
  }
  if (filas.length > 10) throw new Error("Las diez casillas están ocupadas.");
  return { inventario: filas };
}

export function aplicarFicha(p, op, entrada, catalogo = []) {
  if (["dar", "reemplazarObjeto", "quitarObjeto", "cantidad", "consumir"].includes(op.tipo)) {
    return editarInventario(p, op, entrada);
  }
  const lista = [...(p.habilidades ?? [])];
  const plazas = capacidad(p);
  if (op.tipo === "ranura") {
    if ((p.habilidadesExtra ?? 0) >= 2) throw new Error("Ya tiene las dos ranuras extra.");
    return { habilidadesExtra: (p.habilidadesExtra ?? 0) + 1 };
  }
  if (op.tipo === "raza") {
    if (entrada?.categoria !== "razas") throw new Error("Elige una raza.");
    return cambiarRaza(p, referenciaRaza(entrada, op.variante), catalogo);
  }
  const previa = lista[op.indice];
  if (!Number.isInteger(op.indice) || op.indice < 0 || op.indice >= plazas ||
      op.indice > lista.length || (previa?.origenId ?? null) !== op.anterior ||
      (previa?.nombre ?? "") !== op.nombreAnterior) {
    throw new Error("Cambió la ranura. Vuelve a seleccionarla.");
  }
  if (idsBasicas(p.raza).includes(previa?.origenId) && (op.tipo === "quitarHabilidad" || (op.tipo === "equipar" && entrada?.id !== previa.origenId))) {
    throw new Error("Esta habilidad pertenece a la raza. Puedes cambiar su variante o nivel.");
  }
  if (op.tipo === "equipar") {
    if (entrada?.categoria !== "habilidades") throw new Error("Elige una habilidad.");
    if (lista.some((h,i) => i !== op.indice && h.origenId === entrada.id)) throw new Error("Ya tiene esa habilidad.");
    const hab = habilidadDe(entrada, op.variante);
    if (previa?.basicaRacial) hab.basicaRacial = true;
    hab.variante = op.variante || "";
    hab.niveles = [...(entrada.niveles ?? [])];
    if (previa?.origenId === entrada.id) conservarExtras(hab,previa);
    if (previa?.origenId === entrada.id) hab.nivelActual = Math.min(previa.nivelActual ?? 0, hab.niveles.length);
    lista[op.indice] = hab;
  } else if (op.tipo === "quitarHabilidad" && previa) {
    lista.splice(op.indice, 1);
  } else if (op.tipo === "nivel" && previa) {
    const niveles = entrada?.niveles?.length ? entrada.niveles : (previa.niveles ?? []);
    const nivel = op.nivel;
    if (!Number.isInteger(nivel) || nivel < 0 || nivel > niveles.length) throw new Error("Elige un nivel definido en la base.");
    lista[op.indice] = { ...previa, niveles: [...niveles], nivelActual: nivel };
  } else throw new Error("Elige una ranura ocupada.");
  return { habilidades: lista, ...ajustarLimites({...p,habilidades:lista}) };
}

export function nombreHabilidad(h) {
  if (!h) return "Libre";
  if (!h.nivelActual) return h.nombre;
  const etapa = h.niveles?.[h.nivelActual - 1];
  return h.nombre + " · " + (etapa ? etapa + " · " : "") + "nivel " + h.nivelActual;
}

export function nombreRaza(r) {
  return r?.subraza ? r.nombre + " · " + r.subraza : r?.nombre || "—";
}
