import { pesoValido } from "./ruleta-logica.js";
import { limite,validarAtributos } from "./atributos.js";
import { STATS, reglasRaza, basicasValidas, capacidad } from "./razas.js";
import { exigir, validarBase, idValido, entero, texto, objeto } from "./formatos.js";
import { inventarioActual } from "./ficha-logica.js";

const fecha = v => objeto(v) && entero(v.seconds,-62135596800,253402300799) && entero(v.nanoseconds,0,999999999);
const nombre = (v,max=30) => texto(v,max) && v.trim().length > 0;
const url = v => texto(v,500) && /^https:\/\//i.test(v);
const refValida = r => objeto(r) && (r.origenId == null || idValido(r.origenId)) && texto(r.nombre,100);
const acotado = n => Number.isFinite(n) && Math.abs(n) <= 50000;
export const fechaPortable = t => ({seconds:t.seconds, nanoseconds:t.nanoseconds});

function revisarLista(lista, tipo, fn) {
  exigir(Array.isArray(lista), "Falta la lista " + tipo + ".");
  const ids = new Set();
  lista.forEach((fila,i) => {
    try {
      exigir(objeto(fila) && idValido(fila.id) && !ids.has(fila.id), "ID inválido o repetido.");
      ids.add(fila.id);
      fn(fila);
    } catch(e) { throw new Error(tipo + "[" + i + "]: " + e.message); }
  });
  return ids;
}

export function validarPartida(p) {
  exigir(p?.tipo === "vtt-partida" && p.version === 1, "Formato o versión de partida incompatible.");
  exigir(objeto(p.config) && p.config.admision === "manual", "Configuración inválida.");
  exigir(!p.config.fondoUrl || url(p.config.fondoUrl), "URL de fondo inválida.");
  exigir(!p.config.fondoGeneral || url(p.config.fondoGeneral),"Fondo general inválido.");
  exigir(!p.config.paisajeUrl || url(p.config.paisajeUrl),"Paisaje inválido.");
  const tablas=p.config.probabilidades ?? {};
  exigir(objeto(tablas) && Object.entries(tablas).every(([grupo,pesos])=>
    (["razas","habilidades","cantidad"].includes(grupo)||grupo.startsWith("sub_")) &&
    objeto(pesos) && Object.values(pesos).every(pesoValido) && Object.values(pesos).some(p=>p>0)
  ),"Probabilidades inválidas.");
  const rect = p.config.fondoRect;
  exigir(rect == null || (objeto(rect) && [rect.x,rect.y,rect.w,rect.h].every(Number.isFinite) && rect.w>0 && rect.h>0), "Rectángulo de fondo inválido.");
  exigir(entero(p.config.cupo ?? 8,1,100), "Cupo inválido.");
  const usuarios = revisarLista(p.jugadores,"jugadores",j=>{
    exigir(nombre(j.nombre,30) && ["esperando","activo","pausa","rechazado","historico"].includes(j.estado) && typeof j.esLoremaster === "boolean" && typeof (j.subLoremaster ?? false) === "boolean" && (j.creadoEn == null || fecha(j.creadoEn)), "Participante inválido.");
  });
  const autor = id => id == null || usuarios.has(id);
  const catalogo = validarBase(p.compendio);
  const categorias = new Map(catalogo.map(e=>[e.id,e.categoria]));
  // Las fichas conservan nombres adquiridos aunque la entrada original ya se haya borrado.
  const referencia = (r,cat) => refValida(r) && (!categorias.has(r.origenId) || categorias.get(r.origenId) === cat);
  for (const e of p.compendio) exigir((e.creadoEn == null || fecha(e.creadoEn)) && autor(e.autor), "Metadatos inválidos en " + e.id);
  const personajes = revisarLista(p.personajes,"personajes",v=>{
    exigir(nombre(v.nombre) && ["vivo","muerto"].includes(v.estado) && objeto(v.stats), "Ficha inválida.");
    if (v.raza?.reglas !== undefined) {
      const r = reglasRaza(v.raza.reglas);
      exigir(Object.keys(r).every(k=>Object.hasOwn(v.raza.reglas,k)), "Reglas de la ficha incompletas.");
      const bono = r.aplicarBono ? r.bono : 0;
      exigir(entero(v.raza.bonoAplicado ?? 0,Math.min(0,bono),Math.max(0,bono)), "Bono aplicado inválido.");
    } else exigir(v.raza?.bonoAplicado == null, "Faltan las reglas del bono.");
    for(const h of v.habilidades??[])if(h.atributos)validarAtributos(h.atributos);
    const maxVida = limite(v,"vida");
    exigir(STATS.every(k=>entero(v.stats[k],0,limite(v,k))) &&
      entero(v.vidaActual,0,maxVida) && entero(v.magiaActual,0,limite(v,"magia")), "Estadísticas fuera de rango.");
    exigir(v.spawn == null || referencia(v.spawn,"spawn"), "Punto de partida inválido.");
    exigir(referencia(v.raza,"razas") && texto(v.raza.subraza ?? "",40), "Raza inválida.");
    exigir(entero(v.habilidadesMax,1,3) && entero(v.habilidadesExtra,0,2) && Array.isArray(v.habilidades) && v.habilidades.length <= capacidad(v), "Ranuras inválidas.");
    exigir(v.habilidades.every(h=>referencia(h,"habilidades") && entero(h.nivelActual ?? 0,0,10) && texto(h.variante ?? "",40) && (!h.niveles || (Array.isArray(h.niveles) && h.niveles.length<=10 && h.niveles.every(n=>nombre(n,40))))), "Habilidad inválida.");
    exigir(basicasValidas(v.raza,v.habilidades), "Habilidades básicas de raza inválidas.");
    exigir(Array.isArray(v.inventario) && v.inventario.length <= 10 && v.inventario.every(o=>referencia(o,"objetos") && nombre(o.nombre,100) && entero(o.cantidad ?? 1,1,Number.MAX_SAFE_INTEGER)), "Inventario inválido.");
    inventarioActual(v.inventario);
    exigir(autor(v.dueno) && autor(v.duenoAnterior) && fecha(v.creadoEn), "Propietario o fecha inválidos.");
  });
  revisarLista(p.tokens,"tokens",t=>exigir(nombre(t.nombre) && url(t.imagenUrl) && acotado(t.x) && acotado(t.y) && Number.isFinite(t.tam) && t.tam>=20 && t.tam<=2000 && autor(t.dueno) && fecha(t.creadoEn), "Token inválido."));
  revisarLista(p.tiradas,"tiradas",t=>exigir(nombre(t.nombre) && usuarios.has(t.autor) && fecha(t.creadoEn) && entero(t.resultado,1,20), "Tirada inválida."));
  const t = p.turnos;
  if (t !== null) {
    exigir(objeto(t) && Object.keys(t).every(k=>["orden","actual","ronda","pendientes","tiradasRestantes","infinitas","diaRondas","nocheRondas"].includes(k)), "Campos desconocidos en turnos.");
    exigir(Array.isArray(t.orden) && t.orden.length>0 && t.orden.length<=30 && t.orden.every(id=>personajes.has(id)) && new Set(t.orden).size===t.orden.length && t.orden.includes(t.actual), "Orden de turnos inválido.");
    exigir(entero(t.ronda,1,9999) && entero(t.tiradasRestantes,0,9) && typeof t.infinitas==="boolean" && [t.diaRondas,t.nocheRondas].every(n=>entero(n,1,20)), "Contadores de turno inválidos.");
    exigir(objeto(t.pendientes) && Object.entries(t.pendientes).every(([id,n])=>t.orden.includes(id) && entero(n,0,4)), "Turnos pendientes inválidos.");
  }
  return p;
}

export function prepararPartida(sala, datos) {
  const usuarios = [], claves = new Map();
  function alias(uid, nombre = "Participante") {
    if (!uid) return null;
    if (!claves.has(uid)) {
      const id = "p" + (usuarios.length + 1);
      claves.set(uid,id);
      usuarios.push({id,nombre,estado:"historico",esLoremaster:false,creadoEn:null});
    }
    return claves.get(uid);
  }
  function registrar(uid,j) {
    const id=alias(uid,j.nombre);
    Object.assign(usuarios.find(x=>x.id===id), {nombre:j.nombre, estado:j.estado, esLoremaster:!!j.esLoremaster, ...(j.subLoremaster ? {subLoremaster:true} : {}), creadoEn:j.creadoEn ? fechaPortable(j.creadoEn) : null});
  }
  for (const j of datos.jugadores) registrar(j.id,j);
  for (const j of datos.archivoJugadores) registrar("hist:" + j.id,j);
  const config = {admision:"manual", cupo:sala.config.cupo ?? Math.max(8,datos.jugadores.filter(j=>["activo","pausa"].includes(j.estado)).length),
    probabilidades:sala.config.probabilidades ?? {},
    paisajeUrl:sala.config.paisajeUrl ?? "", fondoGeneral:sala.config.fondoGeneral ?? "", fondoUrl:sala.config.fondoUrl ?? "", fondoRect:sala.config.fondoRect ?? null};
  const compendio = datos.compendio.map(e=>({...validarBase([e])[0], autor:alias(e.autorArchivo || e.creadoPor), creadoEn: e.creadoEn ? fechaPortable(e.creadoEn) : null}));
  const personajes = datos.personajes.map(({id,nombre,stats,vidaActual,magiaActual,raza,spawn,habilidadesMax,habilidadesExtra,habilidades,inventario,estado,meta})=>({
    id,nombre,stats,vidaActual,magiaActual,raza,...(spawn ? {spawn} : {}),habilidadesMax,habilidadesExtra,habilidades,inventario:inventarioActual(inventario),estado,
    dueno:alias(meta.duenoUid || meta.duenoArchivo), duenoAnterior:alias(meta.duenoAnterior), creadoEn:fechaPortable(meta.creadoEn)
  }));
  const tokens = datos.tokens.map(({id,nombre,imagenUrl,x,y,tam,duenoUid,duenoArchivo,creadoEn})=>({id,nombre,imagenUrl,x,y,tam,dueno:alias(duenoUid||duenoArchivo),creadoEn:fechaPortable(creadoEn)}));
  const tiradas = datos.tiradas.map(({id,nombre,resultado,uid,creadoEn})=>({id,nombre,resultado,autor:alias(uid,nombre),creadoEn:fechaPortable(creadoEn)}));
  return validarPartida({tipo:"vtt-partida",version:1,config,jugadores:usuarios,personajes,tokens,compendio,tiradas,turnos:datos.turnos});
}
