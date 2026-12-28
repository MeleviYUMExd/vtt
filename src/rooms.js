import {
  db, doc, getDocsFromServer, getDoc, setDoc, updateDoc,
  runTransaction, onSnapshot, collection, query, orderBy, limit, serverTimestamp
} from "./firebase.js";

const salaRef = (c) => doc(db, "salas", c);
const jugRef = (c, uid) => doc(db, "salas", c, "jugadores", uid);

// Crea la sala y la ficha del Loremaster en UNA transacción.
// Si dos personas eligen el mismo código a la vez, solo una lo consigue.
export async function crearSala(codigo, nombre, uid, opciones = {}) {
  await runTransaction(db, async (tx) => {
    const s = await tx.get(salaRef(codigo));
    if (s.exists()) throw new Error("CODIGO_OCUPADO");
    tx.set(salaRef(codigo), {
      loremasterId: uid,
      creadaEn: serverTimestamp(),
      version: 1,
      plazas: [uid],
      config: { admision: "manual", cupo: 8, ...opciones }
    });
    tx.set(jugRef(codigo, uid), {
      uid, nombre, esLoremaster: true, estado: "activo",
      creadoEn: serverTimestamp()
    });
  });
}

// Registra al jugador como "esperando". Si ya estaba registrado, no duplica.
export async function unirseSala(codigo, nombre, uid) {
  const s = await getDoc(salaRef(codigo));
  if (!s.exists()) throw new Error("SALA_NO_EXISTE");
  if (s.data().config.importando) throw new Error("La restauración aún está en curso.");
  const yo = await getDoc(jugRef(codigo, uid));
  if (yo.exists()) return;
  await setDoc(jugRef(codigo, uid), {
    uid, nombre, esLoremaster: false, estado: "esperando",
    creadoEn: serverTimestamp()
  });
}

export async function obtenerSala(codigo) { return (await getDoc(salaRef(codigo))).data(); }

export async function obtenerJugador(codigo, uid) {
  const d = await getDoc(jugRef(codigo, uid));
  return d.exists() ? d.data() : null;
}

// Escucha MI documento. cb(null) si desaparece (me expulsaron o borraron la sala).
export function escucharMiJugador(codigo, uid, cb, cbError) {
  return onSnapshot(jugRef(codigo, uid),
    (d) => cb(d.exists() ? d.data() : null), cbError);
}

// Escucha a todos los jugadores (solo permitido a miembros activos).
export function escucharJugadores(codigo, cb, cbError) {
  return onSnapshot(collection(db, "salas", codigo, "jugadores"),
    (snap) => cb(snap.docs.map((d) => d.data())), cbError);
}

export function escucharTiradas(codigo, cb, cbError) {
  const tiradas = query(
    collection(db, "salas", codigo, "tiradas"),
    orderBy("creadoEn", "desc"),
    limit(20)
  );
  return onSnapshot(
    tiradas,
    { includeMetadataChanges: true },
    (snap) => cb(
      snap.docs.map((d) => ({ ...d.data(), id: d.id })),
      snap.metadata.fromCache
    ),
    cbError
  );
}

export function registrarTirada(codigo, uid, nombre, resultado) {
  const ref = doc(collection(db, "salas", codigo, "tiradas"));
  return setDoc(ref, { uid, nombre, resultado, creadoEn: serverTimestamp() });
}

// El servidor contrasta el UID autenticado con el titular inmutable.
export async function cambiarSubLoremaster(codigo,uid,activo) {
  if (typeof activo !== "boolean") throw new Error("Rol inválido.");
  return runTransaction(db, async tx => {
    const sala = await tx.get(salaRef(codigo));
    const ref = jugRef(codigo,uid);
    const j = (await tx.get(ref)).data();
    if (!j || uid === sala.data().loremasterId || !["activo","pausa"].includes(j.estado) || j.reasignandoA) {
      throw new Error("Selecciona un participante admitido.");
    }
    tx.update(ref,{subLoremaster:activo});
  });
}

export async function admitir(codigo,uid) {
  const sala = salaRef(codigo);
  const previo = await getDoc(sala);
  let antiguas=[];
  if (!Array.isArray(previo.data()?.plazas)) {
    const jugadores=await getDocsFromServer(collection(db,"salas",codigo,"jugadores"));
    antiguas=jugadores.docs.filter(d=>["activo","pausa"].includes(d.data().estado)).map(d=>d.id);
  }
  return runTransaction(db,async tx=>{
    const s=await tx.get(sala), j=await tx.get(jugRef(codigo,uid));
    if (!j.exists() || j.data().estado!=="esperando") throw new Error("La solicitud ya cambió.");
    let plazas=s.data().plazas ?? antiguas;
    const max=s.data().config.cupo ?? Math.max(8,plazas.length);
    if (!s.data().plazas || plazas.length >= max) {
      const fichas=await Promise.all(plazas.map(id=>tx.get(jugRef(codigo,id))));
      plazas=plazas.filter((id,i)=>["activo","pausa"].includes(fichas[i].data()?.estado));
    }
    if (plazas.length>=max) throw new Error("La sala está llena ("+max+" plazas).");
    tx.update(sala,{plazas:[...new Set([...plazas,uid])],"config.cupo":max});
    tx.update(jugRef(codigo,uid),{estado:"activo"});
  });
}
export async function cambiarCupo(codigo,n) {
  const miembros=await getDocsFromServer(collection(db,"salas",codigo,"jugadores"));
  const antiguos=miembros.docs.filter(d=>["activo","pausa"].includes(d.data().estado)).map(d=>d.id);
  return runTransaction(db,async tx=>{
    const s=await tx.get(salaRef(codigo));
    const plazas=s.data().plazas ?? antiguos;
    if (!Number.isInteger(n) || n<1 || n>100 || n<plazas.length) throw new Error("Cupo inválido o inferior a la ocupación.");
    tx.update(salaRef(codigo),{"config.cupo":n,plazas});
  });
}
export function reanudarTurnos(codigo) { return updateDoc(salaRef(codigo),{"config.turnosEnEspera":false}); }
export async function cambiarCuenta(codigo,anterior,nuevo) {
  if (!nuevo || anterior===nuevo) throw new Error("Selecciona la cuenta nueva.");
  // Congela la cuenta perdida antes de enumerar sus pertenencias. Un reintento
  // con el mismo destino continúa incluso si se interrumpió entre lotes.
  await runTransaction(db,async tx=>{
    const s=await tx.get(salaRef(codigo)), viejo=await tx.get(jugRef(codigo,anterior)), siguiente=await tx.get(jugRef(codigo,nuevo));
    if (!viejo.exists() || viejo.data().subLoremaster || anterior===s.data().loremasterId || !["activo","pausa"].includes(siguiente.data()?.estado) || siguiente.data()?.reasignandoA) throw new Error("Verifica el origen y la cuenta nueva.");
    if(viejo.data().reasignandoA && viejo.data().reasignandoA!==nuevo) throw new Error("Hay una reasignación pendiente a otra cuenta.");
    tx.update(jugRef(codigo,anterior),{reasignandoA:nuevo});
  });
  const grupos=["personajes","tokens"];
  const docs=await Promise.all(grupos.map(tipo=>getDocsFromServer(collection(db,"salas",codigo,tipo))));
  const propiedades=docs.flatMap((snap,i)=>snap.docs.filter(d=>(i===0 ? d.data().meta.duenoUid : d.data().duenoUid)===anterior).map(d=>({ref:d.ref,esPj:i===0})));
  for(let pos=0; pos<Math.max(propiedades.length,1); pos+=40) {
    const lote=propiedades.slice(pos,pos+40);
    await runTransaction(db,async tx=>{
    const s=await tx.get(salaRef(codigo)), origen=await tx.get(jugRef(codigo,anterior)), destino=await tx.get(jugRef(codigo,nuevo));
    if (!origen.exists() || anterior===s.data().loremasterId || !destino.exists() || !["activo","pausa"].includes(destino.data().estado)) throw new Error("Revisa las cuentas seleccionadas.");
    const actuales=await Promise.all(lote.map(p=>tx.get(p.ref)));
    lote.forEach((p,i)=>{
      const d=actuales[i].data();
      if ((p.esPj ? d?.meta?.duenoUid : d?.duenoUid)===anterior) tx.update(p.ref,{[p.esPj?"meta.duenoUid":"duenoUid"]:nuevo});
    });
    if (pos+lote.length>=propiedades.length) {
      if (s.data().plazas) tx.update(salaRef(codigo),{plazas:s.data().plazas.filter(id=>id!==anterior)});
      tx.delete(jugRef(codigo,anterior));
    }
    });
  }
}
export const rechazar = (codigo, uid) => updateDoc(jugRef(codigo, uid), { estado: "rechazado" });
export function salirDeSala(codigo,uid) {
  return runTransaction(db,async tx=>{
    const s=await tx.get(salaRef(codigo));
    const plazas=s.data()?.plazas;
    if (plazas?.includes(uid)) tx.update(salaRef(codigo),{plazas:plazas.filter(id=>id!==uid)});
    tx.delete(jugRef(codigo,uid));
  });
}
export const expulsar = salirDeSala;

// Escucha el documento de la sala. cb recibe sus datos (o null si no existe).
export function escucharSala(codigo, cb, cbError) {
  return onSnapshot(salaRef(codigo), (d) => cb(d.exists() ? d.data() : null), cbError);
}

// Guarda la URL del fondo. Una URL vacía quita el fondo.
export function cambiarFondo(codigo, url, general=false, rect=null) {
  const limpia = String(url ?? "").trim();
  if (limpia && !limpia.startsWith("https://")) {
    throw new Error("La URL debe empezar con https://");
  }
  if(general==="paisajeUrl") return updateDoc(salaRef(codigo), {"config.paisajeUrl":limpia});
  if(general) return updateDoc(salaRef(codigo), {"config.fondoGeneral":limpia});
  return updateDoc(salaRef(codigo), {
    "config.fondoUrl": limpia,
    "config.fondoRect": limpia && rect && [rect.x,rect.y,rect.w,rect.h].every(Number.isFinite)
      && rect.w>=50 && rect.w<=20000 && rect.h>0 ? {x:rect.x,y:rect.y,w:rect.w,h:rect.h} : null
  });
}

// Guarda la posicion y el tamano del fondo. Se llama una vez, al soltar.
export function guardarFondoRect(codigo, r) {
  if (
    !Number.isFinite(r?.x) ||
    !Number.isFinite(r?.y) ||
    !Number.isFinite(r?.w) ||
    !Number.isFinite(r?.h) ||
    r.w < 50 ||
    r.w > 20000
  ) {
    throw new Error("Posición de fondo inválida.");
  }
  return updateDoc(salaRef(codigo), {
    "config.fondoRect": { x: r.x, y: r.y, w: r.w, h: r.h }
  });
}
