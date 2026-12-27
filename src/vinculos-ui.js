import { h } from "./utils.js";
import { STATS } from "./razas.js";
import { etiquetaStat, validarVinculos } from "./vinculos.js";

export function camposVinculos(entrada, cambio = () => {}) {
  const valores = validarVinculos(entrada?.estadisticas ?? []);
  const vista = h("fieldset", {class:"reglas-raza vinculos"});
  function actualizar() {
    vista.replaceChildren(h("legend", {}, "Estadísticas asociadas · " + valores.length + "/3"));
    valores.forEach((clave, i) => {
      const selector = h("select", {"aria-label":"Estadística asociada " + (i+1)},
        STATS.map(k => new Option(etiquetaStat(k), k, false, k === clave)));
      for (const o of selector.options) o.disabled = o.value !== clave && valores.includes(o.value);
      selector.onchange = () => { valores[i] = selector.value; notificar(); };
      vista.append(h("div", {class:"fila-vinculo"}, selector,
        h("button", {type:"button",class:"btn chico", "aria-label":"Quitar " + etiquetaStat(clave),
          onclick:()=>{valores.splice(i,1);notificar();}}, "Quitar")));
    });
    vista.append(h("button", {type:"button", class:"btn chico", disabled:valores.length >= 3,
      onclick:()=>{valores.push(STATS.find(k=>!valores.includes(k)));notificar();}}, "+ Agregar estadística"));
  }
  function notificar() { actualizar(); cambio(validarVinculos(valores)); }
  actualizar();
  return { vista, leer:()=>validarVinculos(valores) };
}
