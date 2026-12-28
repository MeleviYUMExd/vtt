import {fondosVisibles} from "./preferencias.js?v=mapasala";
import {iniciarMusica, conectarMusica} from "./playlist.js?v=barra1";
import {editorAvanzado,fondos} from "./avanzado.js?v=habilidades200";
import { asegurarSesion } from "./firebase.js";
import { escucharPersonajes } from "./characters.js";
import { cerrarEditor } from "./editor-ficha.js";
import { pintarPersonajes } from "./cards.js";
import { iniciarFormPj } from "./pj-form.js";
import {
  iniciarMapa, ponerPaisaje, ponerFondo, ponerRectFondo, permitirEdicion, alSoltarFondo,
  borrarSeleccion, tokenSeleccionado, descartarArrastre, ponerTokens, centroVista, configurarUsuario, onTokenSoltado, onTokenBorrado, ponerNoche
} from "./mapa.js";
import { escucharTokens, crearToken, actualizarToken, borrarToken, darToken } from "./tokens.js";
import { subirImagen, elegirArchivo, PARA_TOKEN, PARA_FONDO } from "./upload.js";
import {
  escucharTurnos, iniciarTurnos, pintarBarraTurnos, sincronizarCola, avanzarTurno,
  darTiradaExtra, cambiarInfinitas, cambiarCiclo, alternarAfk, tirarD20, puedeTirarAhora
} from "./turnos.js";
import { faseDelDia } from "./turnos-logica.js";
import * as salas from "./rooms.js";
import { estado, reiniciarSala, sesion } from "./state.js";
import {
  $, h, toast, traducirError, normalizarCodigo, limpiarNombre, CODIGO_RE, millis
} from "./utils.js";
import { iniciarRuleta, conectarRuleta, desconectarRuleta, mostrarTiradaLocal } from "./ruleta.js";
import { iniciarDatos, conectarDatos, desconectarDatos } from "./datos.js";
import { agregarRedesLogin } from "./redes.js";

import { abrirArchivos } from "./archivos-ui.js";

const VISTAS = ["login", "espera", "juego"];
function mostrar(nombre) {
  VISTAS.forEach((v) => { $(`#vista-${v}`).hidden = v !== nombre; });
}

const codigoDeHash = () => normalizarCodigo(new URLSearchParams(location.hash.slice(1)).get("sala"));

/* ---------- LOGIN ---------- */
function mostrarLogin(codigoPrevio = "") {
  cerrarEditor();
  document.dispatchEvent(new Event("vtt:salir"));
  $("#vista-juego").classList.remove("personalizado");
  ponerPaisaje();
  ponerFondo("");
  reiniciarSala();
  ponerTokens([]);
  mostrar("login");
  $("#in-codigo").value = codigoPrevio;
  $("#in-nombre").focus();
}

function leerFormulario() {
  const nombre = limpiarNombre($("#in-nombre").value);
  const codigo = normalizarCodigo($("#in-codigo").value);
  if (!nombre) { toast("Escribe tu nombre.", "error"); return null; }
  if (!CODIGO_RE.test(codigo)) { toast("El código debe tener 4 letras o números.", "error"); return null; }
  return { nombre, codigo };
}

async function accionLogin(fn) {
  const datos = leerFormulario();
  if (!datos) return;
  const botones = document.querySelectorAll("#form-login button");
  botones.forEach((b) => (b.disabled = true));
  try {
    await fn(datos);
    await entrarASala(datos.codigo);
  } catch (e) {
    toast(traducirError(e), "error");
  } finally {
    botones.forEach((b) => (b.disabled = false));
  }
}

$("#form-login").addEventListener("submit", (ev) => {
  ev.preventDefault();
  accionLogin(({ codigo, nombre }) => salas.unirseSala(codigo, nombre, estado.uid));
});
$("#btn-crear").addEventListener("click", () =>
  accionLogin(({ codigo, nombre }) => salas.crearSala(codigo, nombre, estado.uid)));

/* ---------- ENTRAR A UNA SALA ---------- */
async function entrarASala(codigo) {
  const sala = await salas.obtenerSala(codigo);
  if (sala?.config?.importando) {
    sesion.borrar();
    mostrarLogin(codigo);
    toast("La sala se está restaurando. Reanuda con el mismo archivo y código.", "info", 7000);
    return;
  }
  document.dispatchEvent(new Event("vtt:salir"));
  cerrarEditor();
  $("#vista-juego").classList.remove("personalizado");
  ponerPaisaje();
  ponerFondo("");
  reiniciarSala();
  estado.codigo = codigo;
  sesion.guardar(codigo);
  history.replaceState(null, "", `#sala=${codigo}`);

  let escuchandoLista = false;
  let primeraCargaTiradas = true;
  const tiradasConocidas = new Set();

  const off = salas.escucharMiJugador(codigo, estado.uid, (yo) => {
    if (!yo) {
      toast("Ya no estás en esta sala.", "error");
      sesion.borrar();
      history.replaceState(null, "", location.pathname);
      return mostrarLogin();
    }
    const antes = estado.puedeAdministrar;
    estado.yo = yo;
    estado.esLoremaster = sala.loremasterId === estado.uid;
    const cambioRol = antes !== estado.puedeAdministrar;
    if (cambioRol) {
      cerrarEditor();
      document.dispatchEvent(new Event("vtt:permisos"));
      if (escuchandoLista) pintarListas(estado.jugadores);
    }

    if (yo.reasignandoA) {
      mostrar("espera"); $("#espera-titulo").textContent="Reasignando cuenta"; $("#espera-texto").textContent="El Loremaster está trasladando tus fichas y tokens."; return;
    }
    if (yo.estado === "esperando" || yo.estado === "rechazado") {
      pintarEspera(yo);
      return mostrar("espera");
    }

    // activo o pausa
    pintarCabecera();
    mostrar("juego");
    if (!escuchandoLista) {
      escuchandoLista = true;
      estado.desuscribir.push(conectarMusica(codigo));
      conectarRuleta(codigo, estado.uid, estado.yo.nombre);
      conectarDatos(codigo, estado.uid);
      estado.desuscribir.push(() => { desconectarRuleta(); desconectarDatos(); });
      estado.desuscribir.push(
        salas.escucharSala(codigo, (sala) => {
          estado.configSala = sala?.config ?? {};
          $("#btn-reanudar").hidden = !(estado.puedeAdministrar && estado.configSala.turnosEnEspera);
          refrescarTurnos();
          aplicarFondos();
        },
          (e) => toast(traducirError(e), "error"))
      );
      estado.desuscribir.push(
        salas.escucharJugadores(codigo, pintarListas, (e) => toast(traducirError(e), "error"))
      );
      estado.desuscribir.push(
        escucharTokens(codigo, ponerTokens, (e) => toast(traducirError(e), "error"))
      );
      estado.desuscribir.push(
        escucharPersonajes(
          codigo,
          (lista) => {
            estado.personajes = lista;
            estado.personajesListos = true;
            document.dispatchEvent(new Event("vtt:personajes"));
            repintarPersonajes();
            refrescarTurnos();
          },
          (e) => toast(traducirError(e), "error")
        )
      );
      estado.desuscribir.push(
        escucharTurnos(
          codigo,
          (t) => {
            estado.turnos = t;
            const fase = t && Number.isFinite(t.ronda) &&
              Number.isFinite(t.diaRondas) && Number.isFinite(t.nocheRondas)
              ? faseDelDia(t.ronda, t.diaRondas, t.nocheRondas).fase
              : "Día";
            ponerNoche(fase === "Noche");
            refrescarTurnos();
            repintarPersonajes();
          },
          (e) => toast(traducirError(e), "error")
        )
      );
      estado.desuscribir.push(
        salas.escucharTiradas(codigo, (tiradas, desdeCache) => {
          if (primeraCargaTiradas) {
            if (desdeCache) return;
            tiradas.forEach((tirada) => tiradasConocidas.add(tirada.id));
            primeraCargaTiradas = false;
            return;
          }

          const nuevas = tiradas.filter((tirada) => !tiradasConocidas.has(tirada.id));
          tiradasConocidas.clear();
          tiradas.forEach((tirada) => tiradasConocidas.add(tirada.id));
          nuevas.reverse().forEach((tirada) => {
            if (Number.isInteger(tirada.resultado) && tirada.resultado >= 1 && tirada.resultado <= 20) {
              mostrarTiradaLocal(tirada.nombre ?? "Alguien", tirada.resultado);
            }
            toast(
              `${tirada.nombre} sacó ${tirada.resultado} en d20.`,
              tirada.resultado === 20 ? "ok" : "info"
            );
          });
        }, (e) => toast(traducirError(e), "error"))
      );
    }
  }, (e) => toast(traducirError(e), "error"));

  estado.desuscribir.push(off);
}

/* ---------- ESPERA ---------- */
function pintarEspera(yo) {
  $("#espera-codigo").textContent = estado.codigo;
  const rechazado = yo.estado === "rechazado";
  $("#espera-titulo").textContent = rechazado ? "No fuiste admitido" : "Esperando al Loremaster";
  $("#espera-texto").textContent = rechazado
    ? "El Loremaster rechazó tu solicitud. Puedes salir y probar con otra sala."
    : "Ya estás registrado. Cuando el Loremaster te admita, entrarás solo.";
}
$("#btn-espera-salir").addEventListener("click", salir);

/* ---------- JUEGO ---------- */
function aplicarFondos(){
  const config=fondosVisibles(estado.configSala??{});
  permitirEdicion(estado.puedeAdministrar);
  const fondo = config.fondoGeneral;
  const juego = $("#vista-juego");
  juego.classList.toggle("personalizado",!!fondo);
  juego.style.setProperty("--imagen-mesa",fondo ? "url("+JSON.stringify(fondo)+")" : "none");
  ponerPaisaje(config.paisajeUrl);
  ponerFondo(config.fondoUrl);
  ponerRectFondo(config.fondoRect);
}
document.addEventListener("vtt:fondos",aplicarFondos);
function pintarCabecera() {
  $("#juego-codigo").textContent = estado.codigo;
  $("#juego-rol").textContent = estado.esLoremaster ? "Loremaster" : estado.esSubLoremaster ? "Sub-Loremaster" : "Jugador";
  configurarUsuario(estado.uid, estado.puedeAdministrar);
  aplicarFondos();
  for (const id of ["#btn-mapa-sala", "#control-dueno", "#btn-entregar-token", "#btn-archivos", "#btn-cupo", "#btn-avanzado"]) $(id).hidden = !estado.puedeAdministrar;
  $("#btn-reanudar").hidden = !(estado.puedeAdministrar && estado.configSala?.turnosEnEspera);
  $("#btn-fondo").hidden = false;
  $("#panel-espera").hidden = !estado.puedeAdministrar;
  $("#btn-nuevo-pj").hidden = !estado.puedeAdministrar || !$("#form-pj").hidden;
}

document.addEventListener("vtt:compendio", repintarPersonajes);
function repintarPersonajes() {
  pintarPersonajes(estado.personajes, $("#lista-personajes"));
}

// Repinta la barra de turnos y corrige la cola si hace falta.
function refrescarTurnos() {
  pintarBarraTurnos();
  sincronizarCola(estado.codigo).catch((e) => toast(traducirError(e), "error"));
}

function pintarListas(jugadores) {
  estado.jugadores = jugadores;
  repintarPersonajes();
  refrescarTurnos();

  const ordenados = [...jugadores].sort((a, b) => millis(a.creadoEn) - millis(b.creadoEn));
  const mesa = ordenados.filter((j) => j.estado === "activo" || j.estado === "pausa");
  const selector = $("#dueno-token");
  const seleccionado = selector.value || estado.uid;
  selector.replaceChildren(...mesa.filter(j=>!j.reasignandoA).map(j => new Option(j.nombre,j.uid)));
  selector.value = mesa.some(j => j.uid === seleccionado) ? seleccionado : estado.uid;
  const espera = ordenados.filter((j) => j.estado === "esperando");

  const lm = $("#lista-mesa");
  lm.replaceChildren(...mesa.map((j) =>
    h("li", {},
      h("span", { class: "nombre" },
        h("span", {}, h("span", { class: `punto ${j.estado}` }), j.nombre, j.uid === estado.uid ? " (tú)" : ""),
        h("small", {}, (j.esLoremaster ? "Loremaster" : j.subLoremaster ? "Sub-Loremaster" : "Jugador") + (j.estado === "pausa" ? " · En pausa" : ""))),
      estado.puedeAdministrar && !j.esLoremaster && j.uid !== estado.uid
        ? h("span", { class: "acciones" },
            estado.esLoremaster ? h("button", { class:"btn chico", onclick:()=>accion(async()=>{
              const asignar = !j.subLoremaster;
              if (!confirm((asignar ? "¿Dar permisos de Sub-Loremaster a " : "¿Retirar los permisos de Sub-Loremaster a ") + j.nombre + "?")) return;
              await salas.cambiarSubLoremaster(estado.codigo,j.uid,asignar);
            })}, j.subLoremaster ? "Retirar rol" : "Hacer Sub-Loremaster") : null,
            h("button", { class: "btn chico", onclick: () => accion(() => alternarAfk(estado.codigo, j)) }, j.estado === "pausa" ? "Volver" : "AFK"),
            j.subLoremaster ? null : h("button", {class:"btn chico", onclick:()=>accion(async()=>{
              const uid=$("#dueno-token").value, destino=jugadores.find(x=>x.uid===uid);
              if (!destino || uid===j.uid) throw new Error("Selecciona la cuenta nueva en «Dueño del token».");
              if (confirm("¿Pasar las fichas y tokens de "+j.nombre+" a "+destino.nombre+" y retirar la cuenta anterior de esta sala?")) await salas.cambiarCuenta(estado.codigo,j.uid,uid);
            })}, "Reasignar cuenta"),
            j.subLoremaster ? null : h("button", { class: "btn chico peligro", onclick: () => accion(() => salas.expulsar(estado.codigo, j.uid)) }, "Expulsar"))
        : null)));

  if (estado.puedeAdministrar) {
    const le = $("#lista-espera");
    le.replaceChildren(...(espera.length ? espera.map((j) =>
      h("li", {},
        h("span", { class: "nombre" }, j.nombre),
        h("span", { class: "acciones" },
          h("button", { class: "btn chico primario", onclick: () => accion(() => salas.admitir(estado.codigo, j.uid)) }, "Admitir"),
          h("button", { class: "btn chico peligro", onclick: () => accion(() => salas.rechazar(estado.codigo, j.uid)) }, "Rechazar"))))
      : [h("li", { class: "vacio" }, "Nadie esperando")]));

    if (espera.length > (pintarListas.previo ?? 0)) toast(`${espera[espera.length - 1].nombre} quiere entrar.`);
    pintarListas.previo = espera.length;
  }
}

async function accion(fn) {
  try { return await fn(); } catch (e) { toast(traducirError(e), "error"); return null; }
}

$("#btn-invitar").addEventListener("click", async () => {
  const url = `${location.origin}${location.pathname}#sala=${estado.codigo}`;
  try { await navigator.clipboard.writeText(url); toast("Enlace copiado.", "ok"); }
  catch { toast(url); }
});

$("#btn-avanzado").onclick=editorAvanzado;
$("#btn-fondo").onclick=()=>fondos();
$("#btn-mapa-sala").onclick=()=>fondos(true,true);

$("#btn-vista-movil").onclick = ev => {
  const fichas = $("#vista-juego").classList.toggle("movil-fichas");
  ev.currentTarget.setAttribute("aria-pressed", String(fichas));
  ev.currentTarget.textContent = fichas ? "Ver mapa" : "Ver fichas";
};
$("#btn-archivos").onclick=()=>accion(()=>abrirArchivos(entrarASala));
$("#restaurar-portada").onclick=()=>accion(()=>abrirArchivos(entrarASala,true));
$("#btn-cupo").onclick=()=>accion(async()=>{
  const v=prompt("Plazas, incluyendo al Loremaster",estado.configSala?.cupo ?? Math.max(8,estado.jugadores.filter(j=>["activo","pausa"].includes(j.estado)).length));
  if(v!==null) await salas.cambiarCupo(estado.codigo,Number(v));
});
$("#btn-reanudar").onclick=()=>accion(async()=>{
  const faltan=estado.turnos?.orden.filter(id=>!estado.personajes.find(p=>p.id===id)?.meta?.duenoUid) ?? [];
  if(faltan.length) throw new Error("Asigna dueño a los personajes de la cola antes de reanudar.");
  await salas.reanudarTurnos(estado.codigo);
});
$("#btn-borrar-token").addEventListener("click", borrarSeleccion);
$("#btn-entregar-token").addEventListener("click", () => accion(async () => {
  const t = tokenSeleccionado();
  if (!t) throw new Error("Selecciona primero un token en el mapa.");
  await darToken(estado.codigo,t.id,$("#dueno-token").value);
  toast("Dueño del token actualizado.", "ok");
}));

$("#btn-token").addEventListener("click", async () => {
  const codigo = estado.codigo;
  const dueno = estado.puedeAdministrar ? $("#dueno-token").value : estado.uid;
  const archivo = await elegirArchivo();
  if (!archivo) return;
  const nombre = prompt("Nombre del token:", archivo.name.replace(/\.[^.]+$/, ""));
  if (!nombre) return;
  toast("Subiendo token...");
  const c = centroVista();
  await accion(async () => {
    const url = await subirImagen(archivo, PARA_TOKEN);
    if (estado.codigo !== codigo) return;
    await crearToken(codigo, { nombre, imagenUrl: url, x: c.x, y: c.y }, dueno);
    toast("Token creado.", "ok");
  });
});

$("#btn-d20").addEventListener("click", async () => {
  if (!puedeTirarAhora()) return toast("No es tu turno, o ya gastaste tu tirada.", "error");
  await accion(() => tirarD20(estado.codigo));
});

$("#btn-iniciar-turnos").addEventListener("click", () => {
  if (estado.turnos && !confirm("¿Reiniciar los turnos desde la ronda 1?")) return;
  accion(() => iniciarTurnos(estado.codigo));
});
$("#btn-pasar-turno").addEventListener("click", () => accion(() => avanzarTurno(estado.codigo)));
$("#btn-tirada-extra").addEventListener("click", () => accion(() => darTiradaExtra(estado.codigo)));
$("#btn-infinitas").addEventListener("click", () => accion(() => cambiarInfinitas(estado.codigo)));
$("#btn-ciclo").addEventListener("click", () => accion(() => cambiarCiclo(estado.codigo)));

$("#btn-salir").addEventListener("click", salir);

async function salir() {
  const codigo = estado.codigo;
  try {
    // El Loremaster no borra su ficha al salir: así puede volver a su sala.
    if (codigo && !estado.puedeAdministrar) await salas.salirDeSala(codigo, estado.uid);
  } catch (e) { toast(traducirError(e), "error"); }
  sesion.borrar();
  history.replaceState(null, "", location.pathname);
  mostrarLogin();
}

iniciarFormPj();
iniciarMapa();
iniciarRuleta();
iniciarDatos(document.querySelector(".tablero"));
agregarRedesLogin();
iniciarMusica();
alSoltarFondo(r=>{
  if(estado.puedeAdministrar)accion(()=>salas.guardarFondoRect(estado.codigo,r));
});
onTokenSoltado((id, r) => actualizarToken(estado.codigo, id, r).catch(e => {
  descartarArrastre(id); toast(traducirError(e), "error");
}));
onTokenBorrado((id) => accion(() => borrarToken(estado.codigo, id)));

/* ---------- ARRANQUE ---------- */
(async function iniciar() {
  try {
    const user = await asegurarSesion();
    estado.uid = user.uid;
  } catch (e) {
    mostrar("login");
    return toast("No se pudo iniciar sesión: " + traducirError(e), "error", 8000);
  }

  const codigo = codigoDeHash() || sesion.leer();
  if (codigo && CODIGO_RE.test(codigo)) {
    try {
      const yo = await salas.obtenerJugador(codigo, estado.uid);
      if (yo) return await entrarASala(codigo);   // reconexión automática por uid
    } catch { /* si falla, caemos al login */ }
  }
  mostrarLogin(codigo && CODIGO_RE.test(codigo) ? codigo : "");
})();
