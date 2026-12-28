import { limiteVariantes } from "./compendio-logica.js";
// Panel Datos con las 4 bases del compendio.
import { h, toast, traducirError } from "./utils.js";
import {
  CATEGORIAS, escucharCompendio, entradasDe, crearEntrada, actualizarEntrada, borrarEntrada
} from "./compendio.js";
import { girarCategoria } from "./sorteo.js";
import { centrarVista } from "./mapa.js";
import { rosaDeLosVientos } from "./rosa.js";

import { estado } from "./state.js";
import { camposRaza, camposAtributos } from "./razas-ui.js";
import { resumenReglas } from "./razas.js";

import { camposVinculos } from "./vinculos-ui.js";
import { etiquetaStat } from "./vinculos.js";

const ORDEN = ["razas", "habilidades", "spawn", "objetos"];

let panel = null;
let cuerpo = null;
let desuscribir = null;
let codigoSala = null;
let miUid = null;
let tab = "razas";
let editando = null;
let volverFicha = false;
function cerrarFormulario() {
  editando = null;
  if (volverFicha) { panel.hidden = true; volverFicha = false; }
  pintar();
}

export function iniciarDatos(contenedor) {
  if (panel) return;
  const menu = h("button", { class: "btn-menu", title: "Datos", onclick: alternar }, "☰");
  const centrar = h("button", { class: "btn-menu btn-centrar", title: "Centrar vista", onclick: () => centrarVista() });
  centrar.innerHTML = rosaDeLosVientos(34);
  cuerpo = h("div", { class: "datos-cuerpo" });
  panel = h("aside", { class: "datos-panel", hidden: true },
    h("header", { class: "datos-cab" },
      h("h2", {}, "Datos"),
      h("button", { class: "btn chico", onclick: alternar }, "✕")),
    cuerpo);
  contenedor.append(menu, centrar, panel);
  document.addEventListener("vtt:permisos", () => {
    editando = null;
    volverFicha = false;
    pintar();
  });
}

export function conectarDatos(codigo, uid) {
  desconectarDatos();
  codigoSala = codigo;
  miUid = uid;
  desuscribir = escucharCompendio(codigo, () => pintar(true), (e) => toast(traducirError(e), "error"));
}

export function abrirBase(categoria) {
  if (!estado.puedeAdministrar) return;
  volverFicha = true;
  if (matchMedia("(max-width:800px)").matches && document.querySelector("#vista-juego").classList.contains("movil-fichas")) {
    document.querySelector("#btn-vista-movil").click();
  }
  tab = categoria;
  editando = "nuevo";
  panel.hidden = false;
  pintar();
  cuerpo.querySelector("input")?.focus();
}

export function desconectarDatos() {
  if (panel) panel.hidden = true;
  volverFicha = false;
  editando = null;
  if (desuscribir) desuscribir();
  desuscribir = null;
}

function alternar() {
  panel.hidden = !panel.hidden;
  if (!panel.hidden) pintar();
}

function pintar(desdeSnapshot = false) {
  if (!panel || panel.hidden) return;
  if (desdeSnapshot && editando) return;
  const lista = entradasDe(tab);

  cuerpo.replaceChildren(
    h("nav", { class: "datos-tabs" }, ...ORDEN.map((c) =>
      h("button", {
        class: "btn chico" + (c === tab ? " activo" : ""),
        onclick: () => { tab = c; editando = null; pintar(); }
      }, CATEGORIAS[c]))),
    h("div", { class: "datos-barra" },
      tab === "objetos" ? null : h("button", { class: "btn chico primario", disabled: lista.length ? false : "", onclick: () => girar(tab) }, "🎡 Girar ruleta"),
      estado.puedeAdministrar ? h("button", { class: "btn chico", onclick: () => { editando = "nuevo"; pintar(); } }, "+ Añadir") : null),
    ...(estado.puedeAdministrar && editando ? [formulario(lista)] : []),
    h("ul", { class: "lista datos-lista" },
      ...(lista.length ? lista.map(fila) : [h("li", { class: "vacio" }, "Aún no hay entradas")]))
  );
}

function fila(e) {
  return h("li", { class: "dato" },
    h("div", { class: "dato-info" },
      h("strong", {}, e.nombre),
      e.reglas ? h("small", { class: "resumen-reglas" }, resumenReglas(e)) : null,
      e.estadisticas?.length ? h("small", {class:"resumen-reglas"}, e.estadisticas.map(etiquetaStat).join(" · ")) : null,
      e.descripcion ? h("small", {}, e.descripcion) : null,
      e.subOpciones?.length > 12 ? h("details",{},h("summary",{},"Ruleta extra · "+e.subOpciones.length+" opciones"),
        h("small",{class:"dato-sub"},e.subOpciones.join(", "))) :
      e.subOpciones?.length ? h("small", { class: "dato-sub" }, "Ruleta extra: " + e.subOpciones.join(", ")) : null),
    estado.puedeAdministrar ? h("span", { class: "acciones" },
      h("button", { class: "btn chico", title: "Editar", onclick: () => { editando = e.id; pintar(); } }, "✎"),
      h("button", { class: "btn chico peligro", title: "Borrar", onclick: () => quitar(e) }, "🗑")) : null);
}

function formulario(lista) {
  const e = editando === "nuevo" ? null : lista.find((x) => x.id === editando);
  const atributos = tab==="habilidades"?camposAtributos(e?.atributos):null;
  const vinculos = tab === "habilidades" ? camposVinculos(e) : null;
  const racial = tab === "razas" ? camposRaza(e, entradasDe("habilidades")) : null;
  const nom = h("input", { maxlength: 40, value: e?.nombre ?? "", placeholder: "Nombre", required: "" });
  const des = h("textarea", { maxlength: 300, rows: 2, placeholder: "Descripción (opcional)" }, e?.descripcion ?? "");
  const niveles = tab === "habilidades" ? h("textarea", { rows: 3 }, (e?.niveles ?? []).join("\n")) : null;
  const subs = ["habilidades", "razas"].includes(tab)
    ? h("textarea", { rows: 4, placeholder: "Una variante por línea" },
        (e?.subOpciones ?? []).join("\n"))
    : null;

  const cuenta=h("small");
  if(subs){
    subs.oninput=()=>{cuenta.textContent=subs.value.split("\n").filter(x=>x.trim()).length+" / "+limiteVariantes(tab);};
    subs.oninput();
  }
  return h("form", {
    class: "datos-form",
    onsubmit: async (ev) => {
      ev.preventDefault();
      if (!estado.puedeAdministrar || estado.codigo !== codigoSala) return;
      const datos = {
        categoria: tab,
        nombre: nom.value,
        descripcion: des.value,
        niveles: niveles ? niveles.value.split("\n") : [],
        subOpciones: subs ? subs.value.split("\n") : []
      };
      try {
        if (atributos) datos.atributos=atributos.leer();
        if (vinculos) datos.estadisticas = vinculos.leer();
        if (racial) datos.reglas = racial.leer();
        if (e) await actualizarEntrada(codigoSala, e.id, datos, e);
        else await crearEntrada(codigoSala, datos, miUid);
        cerrarFormulario();
      } catch (err) { toast(traducirError(err), "error"); }
    }
  },
    h("label", {}, "Nombre", nom),
    h("label", {}, "Descripción", des),
    subs ? h("label", {}, tab === "razas" ? "Subrazas (una por línea)" : "Variantes (una por línea)", subs, cuenta) : null,
    racial?.vista,
    niveles ? h("label", {}, "Evoluciones desde nivel 1 (una por línea)", niveles) : null,
    atributos?.vista,vinculos?.vista,
    h("div", { class: "fila" },
      h("button", { type: "submit", class: "btn chico primario" }, "Guardar"),
      h("button", { type: "button", class: "btn chico", onclick: cerrarFormulario }, "Cancelar")));
}

async function quitar(e) {
  if (!estado.puedeAdministrar || estado.codigo !== codigoSala) return;
  if (!confirm(`¿Borrar "${e.nombre}" para todos?`)) return;
  try { await borrarEntrada(codigoSala, e.id, e); }
  catch (err) { toast(traducirError(err), "error"); }
}

async function girar(cat) {
  try {
    const r = await girarCategoria(cat);
    if (!r) toast("No hay entradas para girar.", "error");
  } catch (err) { toast(traducirError(err), "error"); }
}
