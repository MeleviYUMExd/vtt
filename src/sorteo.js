import { estado } from "./state.js";
import { entradasDe, CATEGORIAS } from "./compendio.js";
import { girarRuleta, lanzarDados } from "./ruleta.js";
import { elegirRaza as elegir, prepararHabilidades as preparar, tirarEstadisticas as tirar, sortearPersonaje as flujo, sortearEntrada, sortearHabilidad, sortearRaza } from "./sorteo-logica.js";
import { valorDado } from "./ruleta-logica.js";

const deps = {
  get probabilidades(){ return estado.configSala?.probabilidades ?? {}; },
  entradas: entradasDe,
  girar: girarRuleta,
  dados: lanzarDados,
  pausa: (ms) => new Promise((r) => setTimeout(r, ms)),
  rng: Math.random
};

function enPartida() {
  const codigo = estado.codigo;
  function enSala(fn) {
    return (...args) => {
      if (!codigo || estado.codigo !== codigo || !estado.puedeAdministrar) throw new Error("Se cerró la sala del sorteo.");
      return fn(...args);
    };
  }
  return {...deps, girar:enSala(deps.girar), dados:enSala(deps.dados)};
}

export function elegirRaza(nombre, opciones) {
  return elegir(enPartida(), nombre, opciones);
}

export function prepararHabilidades(nombre, raza, manuales) {
  return preparar(enPartida(), nombre, raza, manuales);
}

export function tirarEstadisticas(nombre, preparado) {
  return tirar(enPartida(), nombre, preparado);
}

export function sortearPersonaje(nombre, opciones) {
  return flujo(enPartida(), nombre, opciones);
}

export function girarCategoria(cat) {
  if (cat === "objetos") throw new Error("Los objetos se asignan desde la ficha.");
  if (cat === "razas") return sortearRaza(deps, "Ruleta de razas");
  if (cat === "habilidades") return sortearHabilidad(deps, [], "Ruleta de habilidades");
  return sortearEntrada(deps, cat, `Ruleta de ${CATEGORIAS[cat].toLowerCase()}`);
}

export function mostrarTirada(nombre, valor) {
  return lanzarDados(`d20 de ${nombre}`, 20, [valor], []);
}

export async function tirarD20(nombre) {
  const valor = valorDado(1, 20);
  await mostrarTirada(nombre, valor);
  return valor;
}
