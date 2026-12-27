// src/compendio.js
import {
  db, doc, collection, setDoc, runTransaction, onSnapshot, serverTimestamp
} from "./firebase.js";
import { limpiarEntrada, CATEGORIAS } from "./compendio-logica.js";

export { CATEGORIAS };

let cache = [];

export function entradasDe(cat) {
  return cache
    .filter((e) => e.categoria === cat)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

export function escucharCompendio(codigo, cb, cbError) {
  cache = [];
  return onSnapshot(
    collection(db, "salas", codigo, "compendio"),
    (snap) => {
      cache = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
      cb(cache);
      document.dispatchEvent(new Event("vtt:compendio"));
    },
    cbError
  );
}

export async function crearEntrada(codigo, datos, uid) {
  const limpio = limpiarEntrada(datos);
  const ref = doc(collection(db, "salas", codigo, "compendio"));
  await setDoc(ref, { ...limpio, creadoPor: uid, creadoEn: serverTimestamp() });
  return ref.id;
}

function escribir(codigo,id,previa,nueva) {
  const ref=doc(db,"salas",codigo,"compendio",id);
  return runTransaction(db,async tx=>{
    const actual=(await tx.get(ref)).data();
    if(!actual || (previa && JSON.stringify(limpiarEntrada(actual))!==JSON.stringify(limpiarEntrada(previa))))
      throw Error("Otra persona modificó la entrada. Vuelve a abrirla.");
    if(nueva) tx.update(ref,limpiarEntrada(nueva));
    else tx.delete(ref);
  });
}
export function actualizarEntrada(codigo,id,datos,previa) {
  return escribir(codigo,id,previa,datos);
}
export function borrarEntrada(codigo,id,previa) {
  return escribir(codigo,id,previa,null);
}
