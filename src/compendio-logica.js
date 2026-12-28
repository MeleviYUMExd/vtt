import { validarVinculos } from "./vinculos.js";
import { validarAtributos } from "./atributos.js";
import { reglasRaza } from "./razas.js";

export const CATEGORIAS = {
  razas: "Razas", objetos: "Objetos", spawn: "Spawn", habilidades: "Habilidades"
};

export const limiteVariantes = categoria => ["razas", "habilidades"].includes(categoria) ? 200 : 30;

function listaTextos(valores, maximo) {
  if (!Array.isArray(valores)) return [];
  const vistos = new Set();
  const lista = [];
  for (const valor of valores) {
    const texto = String(valor ?? "").trim().slice(0, 40);
    const clave = texto.toLocaleLowerCase("es");
    if (texto && !vistos.has(clave)) {
      lista.push(texto);
      vistos.add(clave);
    }
    if (lista.length === maximo) break;
  }
  return lista;
}

export function limpiarEntrada(d = {}) {
  if (!Object.hasOwn(CATEGORIAS, d.categoria)) throw new Error("Categoría inválida.");
  const nombre = String(d.nombre ?? "").trim().slice(0, 40);
  if (!nombre) throw new Error("El nombre es obligatorio.");
  const descripcion = String(d.descripcion ?? "").trim().slice(0, 300);
  const admiteOpciones = ["habilidades", "razas"].includes(d.categoria);
  const max = limiteVariantes(d.categoria);
  const subOpciones = admiteOpciones ? listaTextos(d.subOpciones, max + 1) : [];
  if (subOpciones.length > max) throw Error("Se permiten hasta " + max + " variantes por entrada.");
  const entrada = { categoria: d.categoria, nombre, descripcion, subOpciones };
  if (d.categoria === "habilidades") entrada.niveles = listaTextos(d.niveles, 10);
  if(d.atributos!==undefined){
    if(d.categoria!=="habilidades")throw Error("Solo las habilidades usan atributos fuera de las reglas raciales.");
    entrada.atributos=validarAtributos(d.atributos);
  }
  if (d.estadisticas !== undefined) {
    if (d.categoria !== "habilidades") throw new Error("Solo las habilidades admiten estadísticas asociadas.");
    entrada.estadisticas = validarVinculos(d.estadisticas);
  }
  if (d.reglas !== undefined) {
    if (d.categoria !== "razas") throw new Error("Solo las razas admiten reglas raciales.");
    entrada.reglas = reglasRaza(d.reglas);
  }
  return entrada;
}
