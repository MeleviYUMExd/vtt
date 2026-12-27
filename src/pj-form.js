// La selección queda fijada al pasar de etapa. Repetir los dados no repite las ruletas.
import { $, h, toast, traducirError } from "./utils.js";
import { estado } from "./state.js";
import { crearPersonaje } from "./characters.js";
import { elegirRaza, prepararHabilidades, tirarEstadisticas } from "./sorteo.js";
import { nombreRaza } from "./ficha-logica.js";
import { entradasDe } from "./compendio.js";
import { idsBasicas, resumenReglas, STATS, ETIQUETAS } from "./razas.js";

function opciones(control, lista, vacia) {
  const anterior = control.value;
  control.replaceChildren(new Option(vacia, ""), ...lista.map(e => new Option(e.nombre, e.id)));
  if (lista.some(e => e.id === anterior)) control.value = anterior;
}

function variantes(control, entrada, vacia) {
  const lista = entrada?.subOpciones ?? [];
  opciones(control, lista.map(x => ({id:x, nombre:x})), vacia);
  control.hidden = !lista.length;
}

export function iniciarFormPj() {
  const form = $("#form-pj"), nuevo = $("#btn-nuevo-pj"), nombre = $("#pj-nombre");
  const panel = $("#pj-opciones"), resumen = $("#pj-resumen"), resultados = $("#pj-resultados");
  const seguir = $("#btn-sortear-pj"), volver = $("#pj-volver"), guardar = $("#pj-guardar");
  const cancelar = $("#btn-cancelar-pj");
  const razaSel = h("select", { "aria-label": "Raza manual" });
  const sub = h("select", { "aria-label": "Subraza manual" });
  const modo = h("select", { "aria-label": "Cómo elegir habilidades" },
    new Option("Girar ruletas", "azar"), new Option("Elegir de la base", "manual"));
  const filas = Array.from({length:3}, (_,i) => {
    const hab = h("select", { "aria-label": "Habilidad " + (i+1) });
    const variante = h("select", { "aria-label": "Variante " + (i+1) });
    hab.onchange = () => { variante.value = ""; actualizarCatalogo(); };
    return { hab, variante };
  });
  const manuales = h("div", { class: "grupo-basicas" }, filas.flatMap(f => [f.hab, f.variante]));
  const nota = h("small", {class:"ayuda"});
  let paso, raza, preparado, resultado, ocupado = false, sesion = 0;

  function actualizarCatalogo() {
    if (form.hidden) return;
    if (paso === 0) {
      const razas = entradasDe("razas");
      opciones(razaSel, razas, razas.length ? "Girar ruleta" : "Sin razas en la base");
      const elegida = razas.find(r => r.id === razaSel.value);
      variantes(sub, elegida, "Sin subraza");
      nota.textContent = elegida ? resumenReglas(elegida) : razas.length
        ? "Puedes elegir una raza o dejarlo al azar." : "Puedes continuar sin raza o añadir una en Datos.";
      seguir.textContent = elegida ? "Usar esta raza" : razas.length ? "Sortear raza" : "Continuar sin raza";
    } else if (paso === 1) {
      manuales.hidden = modo.value !== "manual";
      const lista = entradasDe("habilidades").filter(e => !idsBasicas(raza).includes(e.id));
      for (const {hab, variante} of filas) {
        opciones(hab, lista, "Ranura libre");
        variantes(variante, lista.find(e => e.id === hab.value), "Sin variante");
      }
      for (const {hab} of filas) {
        for (const o of hab.options) o.disabled = !!o.value && filas.some(f => f.hab !== hab && f.hab.value === o.value);
      }
      const basicas = idsBasicas(raza).map(id => entradasDe("habilidades").find(h => h.id === id)?.nombre ?? "Falta en la base");
      nota.textContent = basicas.length ? "Básicas de raza · " + basicas.join(", ") : "Hasta tres habilidades iniciales.";
      seguir.textContent = manuales.hidden ? "Sortear habilidades" : "Confirmar habilidades";
    }
  }

  function mostrar() {
    Array.from($("#pj-pasos").children).forEach((el,i) => {
      if (paso === i) el.setAttribute("aria-current", "step");
      else el.removeAttribute("aria-current");
    });
    resumen.hidden = paso === 0;
    resumen.replaceChildren();
    if (paso > 0) resumen.append(h("strong", {}, nombreRaza(raza)), h("small", {}, resumenReglas(raza)));
    if (preparado) {
      resumen.append(h("small", {}, "Habilidades · " + (preparado.habilidades.map(h => h.nombre).join(", ") || "Sin equipar")));
      if (preparado.spawn) resumen.append(h("small", {}, "Aparece en · " + preparado.spawn));
    }
    if (paso === 0) panel.replaceChildren(h("label", {}, "Raza", razaSel), sub, nota);
    if (paso === 1) panel.replaceChildren(nota, h("label", {}, "Habilidades", modo), manuales);
    if (paso === 2) panel.replaceChildren(h("small", {class:"ayuda"}, "Cuatro dados de 0 a 4. El bono se aplica al resultado una sola vez."));
    actualizarCatalogo();
    volver.hidden = paso === 0;
    volver.textContent = paso === 2 ? "Volver a habilidades" : "Volver a raza";
    if (paso === 2) seguir.textContent = resultado ? "Volver a tirar dados" : "Tirar estadísticas";
    resultados.hidden = guardar.hidden = !resultado;
    resultados.replaceChildren();
    if (resultado) {
      resultados.append(...STATS.map((k,i) => {
        const dado = resultado.tirada[k], final = resultado.stats[k];
        return h("div", {}, h("small", {}, ETIQUETAS[i]), h("output", {id:"pj-" + k}, String(final)),
          h("small", {}, dado === final ? "Dado " + dado : "Dado " + dado + " → " + final));
      }));
    }
  }

  function bloquear(valor) {
    ocupado = valor;
    seguir.disabled = volver.disabled = guardar.disabled = panel.disabled = cancelar.disabled = valor;
    nombre.readOnly = valor;
    form.setAttribute("aria-busy", String(valor));
  }

  function cerrar() {
    sesion++;
    bloquear(false);
    form.reset();
    form.hidden = true;
    nuevo.hidden = !estado.puedeAdministrar;
    razaSel.value = sub.value = "";
    modo.value = "azar";
    for (const f of filas) f.hab.value = f.variante.value = "";
    paso = 0;
    raza = preparado = resultado = null;
    mostrar();
  }

  razaSel.onchange = () => { sub.value = ""; actualizarCatalogo(); };
  modo.onchange = actualizarCatalogo;
  document.addEventListener("vtt:compendio", actualizarCatalogo);
  document.addEventListener("vtt:salir", cerrar);
  document.addEventListener("vtt:permisos", cerrar);
  cancelar.onclick = cerrar;
  nuevo.onclick = () => {
    if (!estado.puedeAdministrar) return;
    cerrar();
    form.hidden = false;
    nuevo.hidden = true;
    mostrar();
    nombre.focus();
  };
  volver.onclick = () => {
    if (ocupado || !paso) return;
    paso--;
    resultado = preparado = null;
    if (!paso) raza = null;
    mostrar();
  };

  async function avanzar(guardarFicha) {
    if (!estado.puedeAdministrar || ocupado || form.hidden) return;
    const texto = nombre.value.trim();
    if (!texto) return toast("Escribe primero el nombre del personaje.", "error");
    const actual = sesion, codigo = estado.codigo;
    const vigente = () => actual === sesion && codigo === estado.codigo && estado.puedeAdministrar;
    bloquear(true);
    try {
      if (guardarFicha && resultado) {
        await crearPersonaje(codigo, { ...resultado, nombre: texto });
        if (!vigente()) return;
        toast("Personaje creado.", "ok");
        cerrar();
      } else if (paso === 0) {
        const r = await elegirRaza(texto, { razaId: razaSel.value, subraza: sub.value });
        if (!vigente()) return;
        raza = r;
        paso = 1;
      } else if (paso === 1) {
        const elegidas = modo.value === "manual" ? filas.filter(f => f.hab.value)
          .map(f => ({id:f.hab.value, variante:f.variante.value})) : undefined;
        const p = await prepararHabilidades(texto, raza, elegidas);
        if (!vigente()) return;
        preparado = p;
        paso = 2;
      } else {
        const r = await tirarEstadisticas(texto, preparado);
        if (!vigente()) return;
        resultado = r;
      }
      if (vigente()) mostrar();
    } catch (e) {
      if (vigente()) toast(traducirError(e), "error");
    } finally {
      if (actual === sesion) bloquear(false);
    }
  }
  seguir.onclick = () => avanzar(false);
  form.onsubmit = ev => { ev.preventDefault(); avanzar(true); };
}
