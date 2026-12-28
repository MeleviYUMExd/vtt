import {
  db, doc, collection, getDocFromServer, getDocsFromServer, query, orderBy,
  limit, startAfter, documentId, runTransaction, Timestamp, serverTimestamp
} from "./firebase.js";
import { crearSala } from "./rooms.js";
import { prepararPartida, validarPartida } from "./partida-logica.js";
import { validarBase, exigir } from "./formatos.js";

const salaRef = c => doc(db,"salas",c);
const ref = (c,t,id) => doc(db,"salas",c,t,id);
const historico = id => id ? "hist:" + id : null;
const fecha = t => t ? new Timestamp(t.seconds,t.nanoseconds) : null;

async function leerColeccion(c, tipo) {
  const filas=[];
  let ultimo;
  for (;;) {
    const pagina = await getDocsFromServer(query(collection(db,"salas",c,tipo),orderBy(documentId()),
      ...(ultimo ? [startAfter(ultimo)] : []),limit(200)));
    filas.push(...pagina.docs.map(d=>({...d.data(), id:d.id})));
    if (pagina.size < 200) return filas;
    ultimo = pagina.docs.at(-1);
  }
}
export async function exportarBase(c, categoria) {
  const lista = await leerColeccion(c,"compendio");
  return {tipo:"vtt-base",version:1,entradas:validarBase(lista.filter(e=>!categoria || e.categoria===categoria))};
}
export async function exportarPartida(c) {
  const sala = await getDocFromServer(salaRef(c));
  exigir(sala.exists() && !sala.data().config.importando, "La sala no está lista.");
  const grupos = ["jugadores","archivoJugadores","personajes","tokens","compendio","tiradas"];
  const valores = await Promise.all(grupos.map(g=>leerColeccion(c,g)));
  const turnos = await getDocFromServer(ref(c,"turnos","estado"));
  return prepararPartida(sala.data(),{...Object.fromEntries(grupos.map((g,i)=>[g,valores[i]])), turnos:turnos.exists()?turnos.data():null});
}

const porId = entradas => new Map(entradas.map(e=>[e.id,e]));
function contenido(e) { return JSON.stringify(validarBase([e])[0]); }
export async function compararBase(c, filas, categoria) {
  const entradas = validarBase(filas,categoria);
  const anteriores = porId(await leerColeccion(c,"compendio"));
  const cambios = [], conteo={altas:0,actualizaciones:0,iguales:0};
  for (const nueva of entradas) {
    const previa=anteriores.get(nueva.id);
    exigir(!previa || nueva.categoria===previa.categoria, "El ID " + nueva.id + " pertenece a otra base.");
    // Una plantilla antigua sin la columna de reglas conserva las que ya están en la sala.
    if (previa?.atributos && !nueva.atributos) nueva.atributos=previa.atributos;
    if (previa?.estadisticas && !nueva.estadisticas) nueva.estadisticas = previa.estadisticas;
    if (previa?.reglas && !nueva.reglas) nueva.reglas = previa.reglas;
    if (previa && contenido(previa)===contenido(nueva)) { conteo.iguales++; continue; }
    conteo[previa ? "actualizaciones" : "altas"]++;
    cambios.push({nueva, antes:previa ? contenido(previa) : null});
  }
  return {cambios,conteo};
}
export async function guardarBase(c,uid,cambios) {
  // La transacción conserva ediciones hechas entre la vista previa y la confirmación.
  for(let pos=0;pos<cambios.length;pos+=40) {
    const lote=cambios.slice(pos,pos+40);
    await runTransaction(db,async tx=>{
      const refs=lote.map(({nueva})=>ref(c,"compendio",nueva.id));
      const docs=await Promise.all(refs.map(r=>tx.get(r)));
      docs.forEach((d,i)=>{
        const {nueva,antes}=lote[i];
        const vigente=d.exists()?contenido({...d.data(),id:d.id}):null;
        if (vigente===contenido(nueva)) return;
        exigir(vigente===antes, "Cambió la entrada " + nueva.nombre + ". Revisa la vista previa otra vez.");
        const {id,...campos}=nueva;
        if(d.exists()) tx.update(refs[i],campos);
        else tx.set(refs[i],{...campos,creadoPor:uid,creadoEn:serverTimestamp()});
      });
    });
  }
}

function escrituras(c,p,uid) {
  const ops=[];
  function agregar(tipo,id,data){ops.push([ref(c,tipo,id),data]);}
  for(const {id,...j} of p.jugadores) agregar("archivoJugadores",id,{...j,creadoEn:fecha(j.creadoEn)});
  for(const e of p.compendio){
    const {id,...campos}=validarBase([e])[0];
    agregar("compendio",id,{...campos,creadoPor:uid,autorArchivo:historico(e.autor),creadoEn:fecha(e.creadoEn) ?? serverTimestamp()});
  }
  for(const v of p.personajes){
    const {id,dueno,duenoAnterior,creadoEn,nombre,stats,vidaActual,magiaActual,raza,habilidadesMax,habilidadesExtra,habilidades,inventario,estado}=v;
    agregar("personajes",id,{nombre,stats,vidaActual,magiaActual,raza,...(v.spawn ? {spawn:v.spawn} : {}),habilidadesMax,habilidadesExtra,habilidades,inventario,estado,
      meta:{duenoUid:null,duenoArchivo:historico(dueno),duenoAnterior:historico(duenoAnterior),creadoEn:fecha(creadoEn)}});
  }
  for(const {id,nombre,imagenUrl,x,y,tam,dueno,creadoEn} of p.tokens){
    agregar("tokens",id,{nombre,imagenUrl,x,y,tam,duenoUid:"",duenoArchivo:historico(dueno),creadoEn:fecha(creadoEn)});
  }
  for(const {id,nombre,resultado,autor,creadoEn} of p.tiradas){
    agregar("tiradas",id,{nombre,resultado,uid:historico(autor),creadoEn:fecha(creadoEn)});
  }
  if (p.turnos) agregar("turnos","estado",p.turnos);
  return ops;
}

export async function restaurarPartida(c,p,uid,nombre,aviso) {
  validarPartida(p);
  const bytes = new TextEncoder().encode(JSON.stringify(p));
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)), n=>n.toString(16).padStart(2,"0")).join("");
  try {
    await crearSala(c,nombre,uid,{importando:true,huella:hash,avance:0});
  } catch(e) {
    if (e.message!=="CODIGO_OCUPADO") throw e;
    const s=(await getDocFromServer(salaRef(c))).data();
    exigir(s?.loremasterId===uid && s.config.importando && s.config.huella===hash, "Ese código pertenece a otra sala. Elige uno libre.");
  }
  const ops=escrituras(c,p,uid);
  let terminado=false;
  while (!terminado) {
    const resultado=await runTransaction(db,async tx=>{
      const sala=await tx.get(salaRef(c)), conf=sala.data().config;
      exigir(conf.huella===hash && sala.data().loremasterId===uid, "La restauración cambió.");
      if (!conf.importando) return {fin:true,total:ops.length};
      const inicio=conf.avance;
      const fin=Math.min(inicio+40,ops.length);
      for(let i=inicio;i<fin;i++) tx.set(...ops[i]);
      if (fin===ops.length) {
        tx.update(salaRef(c),{config:{admision:"manual",cupo:p.config.cupo ?? 8,
          probabilidades:p.config.probabilidades ?? {},
          paisajeUrl:p.config.paisajeUrl ?? "", fondoGeneral:p.config.fondoGeneral ?? "", fondoUrl:p.config.fondoUrl ?? "",fondoRect:p.config.fondoRect ?? null,
          turnosEnEspera:!!p.turnos,importando:false,huella:hash}});
      } else tx.update(salaRef(c),{"config.avance":fin});
      return {fin:fin===ops.length,total:fin};
    });
    terminado=resultado.fin;
    aviso?.(resultado.total,ops.length);
  }
}
