import { h, traducirError } from "./utils.js";
import { CATEGORIAS } from "./compendio-logica.js";
import { csvBase, filasDeTabla, leerCSV, exigir } from "./formatos.js";
import { validarPartida } from "./partida-logica.js";
import { exportarBase, exportarPartida, compararBase, guardarBase, restaurarPartida } from "./respaldo.js";
import { estado } from "./state.js";

function descargar(nombre,contenido,tipo) {
  const url=URL.createObjectURL(new Blob([contenido], {type:tipo}));
  const a=h("a",{href:url,download:nombre});
  document.body.append(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
}
async function abrirArchivo(f) {
  exigir(f && f.size <= 25*1024*1024,"Elige un archivo de hasta 25 MB.");
  if (/\.xlsx$/i.test(f.name)) {
    const XLSX=await import("https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs");
    const libro=XLSX.read(await f.arrayBuffer(),{type:"array",sheetRows:0});
    exigir(libro.SheetNames.length,"El libro está vacío.");
    const tabla=XLSX.utils.sheet_to_json(libro.Sheets[libro.SheetNames[0]],{header:1,defval:"",raw:false});
    return {tipo:"vtt-base",version:1,entradas:filasDeTabla(tabla)};
  }
  const s=await f.text();
  if (/\.csv$/i.test(f.name)) return {tipo:"vtt-base",version:1,entradas:leerCSV(s)};
  return JSON.parse(s.replace(/^\uFEFF/,""));
}

export function abrirArchivos(entrar, soloPartida=false) {
  if (!soloPartida && !estado.puedeAdministrar) return;
  const codigo=estado.codigo, uid=estado.uid;
  const nombre=estado.yo?.nombre || document.querySelector("#in-nombre").value.trim().slice(0,20);
  if (!uid) throw new Error("Espera a que termine el inicio de sesión.");
  const panel=h("dialog",{class:"archivos panel","aria-label":"Archivos de la mesa"});
  const salida=h("pre",{role:"status",class:"estado-archivo"});
  const destino=h("input",{maxlength:4,placeholder:"Código nuevo, p. ej. A7RX"});
  destino.autocapitalize="characters";
  const f=h("input",{type:"file",accept:soloPartida ? ".json" : ".json,.csv,.xlsx"});
  const cat=h("select",{},h("option",{value:""},"Todas las bases"),Object.entries(CATEGORIAS).map(([id,n])=>h("option",{value:id},n)));
  let pendiente=null, trabajando=false;
  const confirmar=h("button",{class:"btn primario",disabled:true},"Confirmar importación");
  function limpiar() {pendiente=null; confirmar.disabled=true; salida.textContent="";}
  for(const el of [cat,destino,f]) el.addEventListener("input",limpiar);
  function tarea(fn) {
    return async () => {
      if(trabajando) return;
      trabajando=true;
      const controles=Array.from(panel.querySelectorAll("button,input,select"));
      controles.forEach(el=>el.disabled=true);
      try { await fn(); }
      catch(e){salida.textContent=traducirError(e);}
      finally { trabajando=false; controles.forEach(el=>el.disabled=false); confirmar.disabled=!pendiente; }
    };
  }
  const boton=(n,fn)=>h("button",{class:"btn chico",onclick:tarea(fn)},n);
  const json=(n,v)=>descargar(n,JSON.stringify(v,null,2),"application/json");
  const grupo = h("section",{},h("h3",{},"Bases de datos"),h("label",{},"Base de destino o exportación",cat),
    boton("Exportar base · JSON",async()=>json((cat.value||"compendio")+".json",await exportarBase(codigo,cat.value))),
    boton("Exportar base · CSV",async()=>descargar((cat.value||"compendio")+".csv",csvBase((await exportarBase(codigo,cat.value)).entradas),"text/csv;charset=utf-8")),
    boton("Plantilla CSV",()=>descargar("plantilla.csv",csvBase([{id:"ejemplo",categoria:cat.value||"razas",nombre:"Ejemplo",descripcion:"",subOpciones:[],niveles:[]}]),"text/csv;charset=utf-8")),
    h("h3",{},"Partida completa"),boton("Exportar partida · JSON",async()=>json("partida-"+codigo+".json",await exportarPartida(codigo))));
  async function previsualizar() {
    limpiar();
    const archivo=await abrirArchivo(f.files[0]);
    if (archivo.tipo==="vtt-partida") {
      const p=validarPartida(archivo), c=destino.value.trim().toUpperCase();
      exigir(/^[A-Z0-9]{4}$/.test(c) && c!==codigo,"Escribe un código nuevo de cuatro letras o números.");
      exigir(nombre,"Escribe primero tu nombre en la portada.");
      salida.textContent="Sala nueva "+c+" · "+p.personajes.length+" personajes, "+p.tokens.length+" tokens, "+p.compendio.length+" entradas, "+p.jugadores.length+" participantes históricos y "+p.tiradas.length+" tiradas.";
      pendiente=async()=>{
        await restaurarPartida(c,p,uid,nombre,(n,total)=>{salida.textContent="Restaurando "+n+" de "+total;});
        await entrar(c); panel.close();
      };
    } else {
      exigir(!soloPartida && archivo.tipo==="vtt-base" && archivo.version===1,"Se esperaba un respaldo compatible.");
      const {cambios,conteo}=await compararBase(codigo,archivo.entradas,cat.value);
      salida.textContent="Sala "+codigo+" · "+(CATEGORIAS[cat.value]||"Compendio")+"\n"+conteo.altas+" altas · "+conteo.actualizaciones+" actualizaciones · "+conteo.iguales+" sin cambios.";
      pendiente=async()=>{await guardarBase(codigo,uid,cambios);salida.textContent="Base importada en "+codigo+".";};
    }
    confirmar.disabled=false;
  }
  confirmar.onclick=tarea(async()=>{
    exigir(estado.codigo===codigo && estado.uid===uid,"La sesión cambió. Abre el archivo de nuevo.");
    const fn=pendiente; await fn(); pendiente=null;
  });
  panel.append(h("h2",{},soloPartida?"Restaurar partida":"Archivos de la mesa"));
  if(!soloPartida) panel.append(grupo);
  panel.append(h("h3",{},"Importar"),h("label",{},"Archivo",f),h("label",{},"Código de la sala nueva (solo para partidas)",destino),
    boton("Vista previa",previsualizar),salida,confirmar,
    h("button",{class:"btn chico",onclick:()=>panel.close()},"Cerrar"));
  panel.addEventListener("cancel",ev=>{if(trabajando)ev.preventDefault();});
  const quitar = () => panel.close();
  if (!soloPartida) {
    document.addEventListener("vtt:permisos",quitar);
    document.addEventListener("vtt:salir",quitar);
  }
  panel.addEventListener("close",()=>{
    document.removeEventListener("vtt:permisos",quitar);
    document.removeEventListener("vtt:salir",quitar);
    panel.remove();
  },{once:true});
  document.body.append(panel);panel.showModal();
}
