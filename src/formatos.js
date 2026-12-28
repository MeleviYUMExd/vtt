import { CATEGORIAS, limiteVariantes, limpiarEntrada } from "./compendio-logica.js";

export const columnas = ["id", "categoria", "nombre", "descripcion", "subOpciones", "niveles", "reglas", "estadisticas", "atributos"];
export function exigir(ok, mensaje) { if (!ok) throw new Error(mensaje); }
export const idValido = id => typeof id === "string" && /^[\p{L}\p{N}_-]{1,120}$/u.test(id) && !/^__.*__$/.test(id);
export const entero = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max;
export const texto = (v, max) => typeof v === "string" && v.length <= max;
export const objeto = v => v !== null && typeof v === "object" && !Array.isArray(v);

function opciones(v, campo, max) {
  if (v === "" || v == null) return [];
  let a = v;
  if (typeof a === "string") {
    try { a = JSON.parse(a); } catch { throw new Error(campo + ": usa una lista JSON, por ejemplo [\"Lunar\"]."); }
  }
  exigir(Array.isArray(a) && a.length <= max && a.every(x => texto(x,40) && x.trim()), campo + " inválidas.");
  exigir(new Set(a.map(x => x.trim().toLocaleLowerCase("es"))).size === a.length, campo + " duplicadas.");
  return a;
}

export function validarBase(filas, categoria = "") {
  exigir(Array.isArray(filas), "Se esperaba una lista de entradas.");
  const ids = new Set(), errores = [], validas = [];
  filas.forEach((fila, i) => {
    try {
      exigir(objeto(fila) && Object.hasOwn(CATEGORIAS,fila.categoria), "Categoría inválida.");
      exigir(!categoria || fila.categoria === categoria, "La fila pertenece a otra base.");
      exigir(texto(fila.nombre,40) && fila.nombre.trim(), "Nombre vacío o demasiado largo.");
      exigir(texto(fila.descripcion ?? "",300), "Descripción inválida.");
      const id = fila.id;
      exigir(idValido(id) && !ids.has(id), "ID inválido o duplicado.");
      ids.add(id);
      const subOpciones = opciones(fila.subOpciones,"Variantes",limiteVariantes(fila.categoria));
      const niveles = opciones(fila.niveles,"Evoluciones",10);
      exigir(!subOpciones.length || ["razas","habilidades"].includes(fila.categoria), "Esta base no admite variantes.");
      exigir(!niveles.length || fila.categoria === "habilidades", "Solo las habilidades evolucionan.");
      let reglas = fila.reglas;
      if (reglas === "") reglas = undefined;
      if (typeof reglas === "string") {
        try { reglas = JSON.parse(reglas); } catch { throw new Error("Reglas raciales en JSON inválido."); }
      }
      const estadisticas = fila.estadisticas === "" || fila.estadisticas === undefined ? undefined
        : opciones(fila.estadisticas, "Estadísticas", 3);
      const atributos=fila.atributos===""?undefined:typeof fila.atributos==="string"?JSON.parse(fila.atributos):fila.atributos;
      validas.push({ id, ...limpiarEntrada({...fila, atributos, subOpciones, niveles, reglas, estadisticas}) });
    } catch(e) { errores.push("Fila " + (i + 2) + ": " + e.message); }
  });
  exigir(!errores.length, errores.slice(0,12).join("\n") + (errores.length > 12 ? "\nMás errores: " + (errores.length-12) : ""));
  return validas;
}

export function csvBase(filas) {
  const celda = v => '"' + String(v).replaceAll('"','""') + '"';
  const tabla = [columnas, ...filas.map(f => columnas.map(c =>
    ["reglas","estadisticas","atributos"].includes(c) ? (f[c] ? JSON.stringify(f[c]) : "") :
    ["subOpciones","niveles"].includes(c) ? JSON.stringify(f[c] ?? []) : f[c] ?? ""))];
  return "\uFEFF" + tabla.map(f => f.map(celda).join(",")).join("\r\n");
}

export function leerCSV(cadena) {
  const s = cadena.replace(/^\uFEFF/,"");
  const separador = s.split(/\r?\n/,1)[0].includes(";") ? ";" : ",";
  const tabla = [];
  let fila = [], valor = "", entre = false, cerrado = false;
  for (let i=0; i<s.length; i++) {
    const c=s[i];
    if (entre) {
      if (c !== '"') valor += c;
      else if (s[i+1] === '"') { valor += '"'; i++; }
      else { entre = false; cerrado = true; }
    } else if (c === separador) { fila.push(valor); valor=""; cerrado=false; }
    else if (c === "\r" || c === "\n") {
      if (c === "\r" && s[i+1] === "\n") i++;
      fila.push(valor); if (fila.some(x=>x !== "")) tabla.push(fila);
      fila=[]; valor=""; cerrado=false;
    } else if (c === '"' && !valor && !cerrado) entre=true;
    else { exigir(!cerrado && c !== '"',"Comillas CSV inválidas."); valor += c; }
  }
  exigir(!entre, "Falta cerrar una comilla CSV.");
  fila.push(valor); if (fila.some(x=>x !== "")) tabla.push(fila);
  return filasDeTabla(tabla);
}

export function filasDeTabla(tabla) {
  const [encabezado,...filas] = tabla;
  exigir(encabezado && ["id","categoria","nombre"].every(c=>encabezado.includes(c)), "Faltan las columnas id, categoria y nombre.");
  exigir(new Set(encabezado).size === encabezado.length,"Hay columnas duplicadas.");
  return filas.map((fila,i) => {
    exigir(fila.length <= encabezado.length,"Demasiadas columnas en fila " + (i+2));
    return Object.fromEntries(encabezado.map((c,j)=>[c, fila[j] ?? ""]));
  });
}
