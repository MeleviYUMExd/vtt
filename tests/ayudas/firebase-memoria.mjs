// Doble local del adaptador: conserva rutas, transacciones, paginación y fechas.
// Las políticas del servidor de Firestore se comprueban por separado.
export const db = {};
export const datos = new Map();
export const estadisticas = { paginas:0, transacciones:0, falloTras:-1 };
let cola=Promise.resolve();
export class Timestamp {
  constructor(seconds,nanoseconds) {this.seconds=seconds;this.nanoseconds=nanoseconds;}
}
export const serverTimestamp=()=>new Timestamp(1777000000,123456789);
const copia=v=>structuredClone(v);
export const doc=(_, ...partes)=>({path:partes.join("/"),id:partes.at(-1)});
export const collection=doc;
export const orderBy=(...args)=>({orderBy:args});
export const documentId=()=>"id";
export const limit=n=>({limit:n});
export const startAfter=d=>({startAfter:d});
export const query=(ref,...filtros)=>({...ref,filtros});
function leer(ref) {
  const v=copia(datos.get(ref.path));
  return {id:ref.id,ref,exists:()=>v!==undefined,data:()=>copia(v)};
}
export const getDoc=async ref=>leer(ref);
export const getDocFromServer=getDoc;
export function getDocsFromServer(q) {
  estadisticas.paginas++;
  const desde=q.filtros?.find(f=>f.startAfter)?.startAfter.id;
  const max=q.filtros?.find(f=>f.limit)?.limit ?? Infinity;
  const docs=Array.from(datos.keys()).filter(k=>k.startsWith(q.path+"/") && !k.slice(q.path.length+1).includes("/"))
    .sort().map(k=>leer({path:k,id:k.split("/").at(-1)})).filter(d=>!desde || d.id>desde).slice(0,max);
  return Promise.resolve({docs,size:docs.length});
}
export const setDoc=async(r,v)=>{datos.set(r.path,copia(v));};
export const deleteDoc=async r=>{datos.delete(r.path);};
export const updateDoc=async(r,v)=>{
  const d=datos.get(r.path);
  if(!d)throw Error("Documento inexistente");
  for(const [key,value] of Object.entries(v)){
    const parts=key.split(".");let target=d;
    for(const part of parts.slice(0,-1))target=target[part]??={};
    target[parts.at(-1)]=copia(value);
  }
};
export function runTransaction(_,fn) {
  const trabajo=cola.then(async()=>{
    const ops=[];
    const tx={get:getDoc,set:(...a)=>ops.push(()=>setDoc(...a)),delete:r=>ops.push(()=>deleteDoc(r)),update:(...a)=>ops.push(()=>updateDoc(...a))};
    const res=await fn(tx);
    if(estadisticas.falloTras===0){estadisticas.falloTras=-1;throw Error("Corte simulado");}
    if(estadisticas.falloTras>0)estadisticas.falloTras--;
    estadisticas.transacciones++;
    for(const op of ops)await op();
    return res;
  });
  cola=trabajo.catch(()=>{});return trabajo;
}
export const onSnapshot=()=>{throw Error("Listener fuera del alcance de este doble");};
