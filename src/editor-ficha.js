import { capacidad, resumenReglas } from "./razas.js";
import { h, toast, traducirError } from "./utils.js";
import { estado } from "./state.js";
import { entradasDe } from "./compendio.js";
import { abrirBase } from "./datos.js";
import { cambiarFicha } from "./characters.js";
import { inventarioActual, claveObjeto, nombreHabilidad, nombreRaza } from "./ficha-logica.js";

let abierto;
export function cerrarEditor() {
  abierto?.remove();
  abierto = null;
}

function boton(texto, fn) {
  return h("button", { type: "button", class: "btn chico", onclick: fn }, texto);
}
function campo(texto, control) {
  return h("label", {}, texto, control);
}
function opciones(sel, filas, vacia) {
  const previo = sel.value;
  sel.replaceChildren(new Option(vacia, ""), ...filas.map(([id,n]) => new Option(n, id)));
  if (filas.some(([id]) => id === previo)) sel.value = previo;
}
export function abrirEditor(id) {
  cerrarEditor();
  if (!estado.puedeAdministrar) return;
  const codigo = estado.codigo;
  const pj = () => estado.personajes.find(p => p.id === id);
  const select = () => h("select");
  const [objeto, fila, ranura, habilidad, variante, nivel, raza, subraza] = Array.from({length:8}, select);
  const buscar = h("input",{type:"search",placeholder:"Escribe parte del nombre"});
  const cantidad = h("input", { type:"number", min:1, step:1, value:1 });
  const resumen = h("p"), titulo = h("h2");
  const dialogo = h("aside", { class:"editor-ficha panel", "aria-label":"Editar personaje" });
  let ranuraVista = null;
  let ocupado = false;

  const entrada = (cat, sel) => entradasDe(cat).find(e => e.id === sel.value);
  function variantes(sel, lista) {
    opciones(sel, (lista ?? []).map(x => [x,x]), "Sin variante");
  }
  function mostrarRanura(p) {
    const actual = ranura.value === "" ? null : p.habilidades?.[Number(ranura.value)];
    ranuraVista = { indice: ranura.value === "" ? -1 : Number(ranura.value),
      anterior: actual?.origenId ?? null, nombreAnterior: actual?.nombre ?? "" };
    const base = entradasDe("habilidades").find(e => e.id === actual?.origenId);
    const niveles = base?.niveles?.length ? base.niveles : actual?.niveles ?? [];
    opciones(nivel, [actual?.nombre ?? "Inicial", ...niveles].map((n,i) => [String(i), i + " · " + n]), "Elegir nivel");
  }
  function actualizar() {
    const p = pj();
    if (!p || estado.codigo !== codigo || !estado.puedeAdministrar) return cerrarEditor();
    titulo.textContent = "Editar · " + p.nombre;
    const inv = inventarioActual(p.inventario);
    resumen.textContent = "Inventario " + inv.length + "/10 · Raza: " + nombreRaza(p.raza) + " · " + resumenReglas(p.raza);
    opciones(objeto, entradasDe("objetos").filter(e=>e.nombre.toLocaleLowerCase("es").includes(buscar.value.trim().toLocaleLowerCase("es"))).map(e => [e.id,e.nombre]), "Elegir objeto de la base");
    opciones(fila, inv.map(e => [claveObjeto(e), e.nombre + " ×" + e.cantidad]), "Elegir fila del inventario");
    opciones(habilidad, entradasDe("habilidades").map(e => [e.id,e.nombre]), "Elegir habilidad");
    opciones(raza, entradasDe("razas").map(e => [e.id,e.nombre]), "Elegir raza");
    variantes(variante, entrada("habilidades", habilidad)?.subOpciones);
    variantes(subraza, entrada("razas", raza)?.subOpciones);
    const ocupadas = p.habilidades ?? [];
    const plazas = capacidad(p);
    // Las habilidades adquiridas se almacenan en orden compacto.
    const filas = ocupadas.map((x,i) => [String(i), (i+1) + (x.basicaRacial ? ". Básica · " : ". ") + nombreHabilidad(x)]);
    if (ocupadas.length < plazas) filas.push([String(ocupadas.length), "Libre (" + (plazas-ocupadas.length) + " disponibles)"]);
    opciones(ranura, filas, "Elegir ranura");
    mostrarRanura(p);
  }
  function ejecutar(op) {
    return async () => {
      if (ocupado || estado.codigo !== codigo || !estado.puedeAdministrar) return;
      ocupado = true;
      try {
        await cambiarFicha(codigo,id,op());
        toast("Ficha actualizada.", "ok");
      } catch (e) { toast(traducirError(e), "error"); }
      finally { ocupado = false; }
    };
  }
  buscar.oninput = actualizar;
  ranura.onchange = () => {
    const p = pj(); mostrarRanura(p);
    const hab = ranura.value === "" ? null : p.habilidades?.[Number(ranura.value)];
    habilidad.value = hab?.origenId ?? "";
    variantes(variante, entrada("habilidades", habilidad)?.subOpciones);
    if (hab?.variante) variante.value = hab.variante;
    nivel.value = String(hab?.nivelActual ?? 0);
  };
  habilidad.onchange = () => { variante.value = ""; variantes(variante, entrada("habilidades", habilidad)?.subOpciones); };
  raza.onchange = () => { subraza.value = ""; variantes(subraza, entrada("razas", raza)?.subOpciones); };
  const desdeFila = tipo => ({tipo, clave:fila.value, cantidad:cantidad.valueAsNumber, entradaId: tipo === "reemplazarObjeto" ? objeto.value : null});
  dialogo.append(titulo, boton("Cerrar", cerrarEditor), resumen,
    h("h3", {}, "Habilidades"), campo("Ranura", ranura),
    boton("Conceder ranura extra", ejecutar(() => ({tipo:"ranura"}))),
    campo("Habilidad de la base", habilidad), campo("Variante", variante),
    boton("Crear habilidad en la base", () => abrirBase("habilidades")),
    boton("Equipar o reemplazar", ejecutar(() => ({tipo:"equipar", ...ranuraVista, entradaId:habilidad.value, variante:variante.value}))),
    campo("Nivel de la habilidad equipada", nivel),
    boton("Aplicar nivel", ejecutar(() => ({tipo:"nivel", ...ranuraVista, entradaId:ranuraVista.anterior, nivel:nivel.value === "" ? -1 : Number(nivel.value)}))),
    boton("Quitar habilidad", ejecutar(() => ({tipo:"quitarHabilidad", ...ranuraVista}))),
    h("h3", {}, "Inventario"), campo("Buscar en objetos", buscar), campo("Objeto de la base", objeto),
    boton("Crear objeto en la base", () => abrirBase("objetos")),
    campo("Cantidad", cantidad), boton("Añadir al inventario", ejecutar(() => ({tipo:"dar", entradaId:objeto.value, cantidad:cantidad.valueAsNumber}))),
    campo("Objeto en la ficha", fila),
    ...[["Consumir una unidad","consumir"], ["Fijar cantidad","cantidad"], ["Reemplazar por el objeto elegido","reemplazarObjeto"], ["Quitar fila","quitarObjeto"]]
      .map(([texto,tipo]) => boton(texto, ejecutar(() => desdeFila(tipo)))),
    h("h3", {}, "Raza"), campo("Raza", raza), campo("Subraza", subraza),
    boton("Aplicar raza", ejecutar(() => ({tipo:"raza", entradaId:raza.value, variante:subraza.value}))));
  abierto = dialogo;
  document.querySelector("#vista-juego").append(dialogo);
  dialogo.addEventListener("actualizar", actualizar);
  actualizar();
  dialogo.querySelector("button").focus();
}
for (const evento of ["vtt:compendio", "vtt:personajes"]) {
  document.addEventListener(evento, () => abierto?.dispatchEvent(new Event("actualizar")));
}
