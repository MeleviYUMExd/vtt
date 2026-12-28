// src/cards.js
import { entradasDe } from "./compendio.js";
import { consultarEstadisticas } from "./vinculos.js";
import { estado } from "./state.js";
import {
  borrarPersonaje, renombrarPersonaje, ajustarCampo,
  cambiarEstadoPersonaje, asignarDueno
} from "./characters.js";
import { h, toast, traducirError } from "./utils.js";

import { abrirEditor } from "./editor-ficha.js";
import { inventarioActual, nombreRaza, nombreHabilidad } from "./ficha-logica.js";

import { limite,extrasFicha } from "./atributos.js";
import { capacidad } from "./razas.js";

function fila(etiqueta, valor) {
  return h("div", { class: "fila-stat" }, h("span", {}, etiqueta), String(valor));
}

async function intentar(fn, aviso) {
  try {
    await fn();
    if (aviso) toast(aviso, "ok");
  } catch (e) {
    toast(traducirError(e), "error");
  }
}

function nombreDe(uid) {
  if (!uid) return "—";
  return estado.jugadores.find((j) => j.uid === uid)?.nombre ?? "—";
}

function borrar(p) {
  if (!confirm(`¿Borrar a ${p.nombre}?`)) return;
  return intentar(() => borrarPersonaje(estado.codigo, p.id));
}

function renombrar(p) {
  const nuevo = prompt("Nuevo nombre:", p.nombre);
  if (nuevo === null) return;
  return intentar(() => renombrarPersonaje(estado.codigo, p.id, nuevo));
}

function ajustar(p, campo, valor, delta) {
  return intentar(() => ajustarCampo(estado.codigo, p.id, campo, valor + delta));
}

function alternarMuerte(p) {
  const nuevo = p.estado === "muerto" ? "vivo" : "muerto";
  const aviso = nuevo === "muerto" ? `${p.nombre} murió.` : `${p.nombre} revivió.`;
  return intentar(
    () => cambiarEstadoPersonaje(estado.codigo, p.id, nuevo, p.meta?.duenoUid ?? null),
    aviso
  );
}

function asignar(p, uid) {
  const aviso = uid ? `${p.nombre} ahora es de ${nombreDe(uid)}.` : `${p.nombre} se quedó sin dueño.`;
  return intentar(() => asignarDueno(estado.codigo, p.id, uid), aviso);
}

function filaFlechas(etiqueta, p, campo, valor, tope) {
  const lm = estado.puedeAdministrar;
  return h("div", { class: "fila-stat" },
    h("span", {}, etiqueta),
    h("span", { class: "ajuste" },
      lm ? h("button", { class: "btn chico", onclick: () => ajustar(p, campo, valor, -1) }, "-") : null,
      `${valor}/${tope}`,
      lm ? h("button", { class: "btn chico", onclick: () => ajustar(p, campo, valor, 1) }, "+") : null));
}

function filasHabilidades(p) {
  const total = capacidad(p);
  const lista = p.habilidades ?? [];
  const filas = [];
  const catalogo = entradasDe("habilidades");
  let normal = 0;
  for (let i = 0; i < total; i++) {
    const hab = lista[i];
    filas.push(fila(hab?.basicaRacial ? "Básica" : `Habilidad ${++normal}`, nombreHabilidad(hab)));
    const vinculadas = hab ? consultarEstadisticas(p, hab, catalogo) : [];
    if (vinculadas.length) filas.push(h("small", {class:"valores-vinculados"},
      vinculadas.map(s=>s.nombre+" "+s.actual).join(" · ")));
  }
  return filas;
}

function selectorDueno(p) {
  const actual = p.meta?.duenoUid ?? "";
  const candidatos = estado.jugadores.filter(
    (j) => j.estado === "activo" || j.estado === "pausa"
  );
  return h("select", { class: "sel-dueno", onchange: (ev) => asignar(p, ev.target.value) },
    h("option", { value: "", selected: actual === "" }, "Sin dueño"),
    candidatos.map((j) => h("option", { value: j.uid, selected: j.uid === actual }, j.nombre)));
}

function filaDueno(p) {
  return h("div", { class: "fila-stat" },
    h("span", {}, "Dueño"),
    estado.puedeAdministrar ? selectorDueno(p) : h("span", {}, nombreDe(p.meta?.duenoUid)));
}

function crearTarjeta(p) {
  const muerto = p.estado === "muerto";
  const mia = !muerto && p.meta?.duenoUid === estado.uid;
  const turno = estado.turnos?.actual === p.id;
  const clases = ["tarjeta", muerto ? "muerta" : "", mia ? "mia" : "", turno ? "turno" : ""].filter(Boolean).join(" ");
  const eraDe = p.meta?.duenoAnterior ? ` (era de ${nombreDe(p.meta.duenoAnterior)})` : "";

  const permiteBorrar = estado.puedeAdministrar || p.meta?.duenoUid === estado.uid;
  return h("li", { class: clases, tabindex: 0, "data-ficha": p.id,
    onclick: ev => { if (!ev.target.closest("button,select,input")) ev.currentTarget.focus(); },
    onkeydown: ev => {
      if (ev.key === "Delete" && ev.target === ev.currentTarget && permiteBorrar && !ev.repeat) {
        ev.preventDefault(); borrar(p);
      }
    } },
    h("strong", {}, p.nombre),
    filaFlechas("Vida", p, "vidaActual", p.vidaActual, limite(p,"vida")),
    filaFlechas("Fuerza", p, "stats.fuerza", p.stats.fuerza, limite(p,"fuerza")),
    filaFlechas("Magia", p, "magiaActual", p.magiaActual, limite(p,"magia")),
    filaFlechas("Encanto", p, "stats.encanto", p.stats.encanto, limite(p,"encanto")),
    ...extrasFicha(p).map(e=>filaFlechas(e.nombre+" · "+e.origen,p,"extra:"+e.clave,e.valor,e.max)),
    fila("Raza", nombreRaza(p.raza)),
    p.spawn?.nombre ? fila("Aparece en", p.spawn.nombre) : null,
    h("div", { class: "titulo-seccion" }, "Habilidades"),
    filaFlechas("Base", p, "habilidadesMax", p.habilidadesMax ?? 1, 3),
    filaFlechas("Extra", p, "habilidadesExtra", p.habilidadesExtra ?? 0, 2),
    ...filasHabilidades(p),
    fila("Inventario", inventarioActual(p.inventario).map(o => o.nombre + " ×" + o.cantidad).join(", ") || "Vacío"),
    muerto ? null : filaDueno(p),
    muerto ? h("em", {}, `Muerto${eraDe}`) : null,
    estado.puedeAdministrar
      ? h("div", { class: "acciones" },
          h("button", { class: "btn chico primario", onclick: () => abrirEditor(p.id) }, "Editar personaje"),
          h("button", { class: "btn chico", onclick: () => renombrar(p) }, "Renombrar"),
          h("button", { class: "btn chico", onclick: () => alternarMuerte(p) }, muerto ? "Revivir" : "Marcar muerto"),
          h("button", { class: "btn chico peligro", onclick: () => borrar(p) }, "Borrar"))
      : permiteBorrar ? h("button", {class:"btn chico peligro", onclick: () => borrar(p)}, "Borrar personaje") : null
  );
}

export function pintarPersonajes(lista, contenedor) {
  if (lista.length === 0) {
    contenedor.replaceChildren(h("li", { class: "vacio" }, "Aún no hay personajes"));
    return;
  }
  const foco = document.activeElement?.dataset.ficha;
  contenedor.replaceChildren(...lista.map(crearTarjeta));
  if (foco) Array.from(contenedor.children).find(el => el.dataset.ficha === foco)?.focus({preventScroll:true});
}
