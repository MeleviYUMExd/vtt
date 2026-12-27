import { h } from "./utils.js";
import { STATS, ETIQUETAS, reglasRaza, CANTIDAD_BASICAS } from "./razas.js";

function casilla(texto, activa) {
  const control = h("input", {type: "checkbox", checked: activa});
  return { control, etiqueta: h("label", { class: "activar-regla" }, control, texto) };
}

// Solo se construye dentro de Datos → Razas.
export function camposRaza(entrada, catalogo) {
  const r = reglasRaza(entrada?.reglas);
  const conBono = casilla("Bono racial", r.aplicarBono);
  const conVida = casilla("Vida máxima", r.aplicarVida);
  const conBasicas = casilla("Cuatro habilidades básicas", r.basicasActivas);
  const estadistica = h("select", { "aria-label": "Estadística base" },
    STATS.map((k,i) => new Option(ETIQUETAS[i], k, false, r.estadistica === k)));
  const bono = h("input", { type: "number", step: 1, required: "", value: r.bono, "aria-label": "Valor del bono" });
  const vida = h("input", { type: "number", step: 1, required: "", min: 1, value: r.vidaMax, "aria-label": "Vida máxima racial" });
  const selectores = Array.from({length: CANTIDAD_BASICAS}, (_, i) =>
    h("select", { "aria-label": "Habilidad básica " + (i+1) },
      new Option("Básica " + (i+1), ""), catalogo.map(e => new Option(e.nombre, e.id, false, e.id === r.basicas[i]))));
  const grupo = h("div", { class: "grupo-basicas" },
    h("small", { class: "ayuda" }, catalogo.length < CANTIDAD_BASICAS
      ? "Crea cuatro habilidades en Datos → Habilidades para activar esta opción."
      : "Elige cuatro distintas. Se conservan las ranuras normales."),
    ...selectores);
  function actualizar() {
    estadistica.disabled = bono.disabled = !conBono.control.checked;
    vida.disabled = !conVida.control.checked;
    grupo.hidden = !conBasicas.control.checked;
    const elegidas = selectores.map(s => s.value);
    for (const s of selectores) {
      s.disabled = grupo.hidden;
      s.required = !grupo.hidden;
      for (const o of s.options) o.disabled = !!o.value && o.value !== s.value && elegidas.includes(o.value);
    }
  }
  const vista = h("fieldset", { class: "reglas-raza", onchange: actualizar },
    h("legend", {}, "Reglas de la raza"),
    h("div", { class: "par-reglas" },
      h("div", {}, conBono.etiqueta, estadistica, bono),
      h("div", {}, conVida.etiqueta, vida, h("small", {class:"ayuda"}, "Reemplaza el tope general."))),
    conBasicas.etiqueta, grupo);
  actualizar();
  function leer() {
    return reglasRaza({ estadistica: estadistica.value,
      bono: bono.value === "" && bono.disabled ? r.bono : bono.valueAsNumber,
      vidaMax: vida.value === "" && vida.disabled ? r.vidaMax : vida.valueAsNumber,
      aplicarBono: conBono.control.checked, aplicarVida: conVida.control.checked,
      basicasActivas: conBasicas.control.checked, basicas: selectores.map(s => s.value).filter(Boolean) });
  }
  return { vista, leer };
}
