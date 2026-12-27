import test from "node:test";
import assert from "node:assert/strict";
import {consultarEstadisticas,validarVinculos} from "../src/vinculos.js";
import {csvBase,leerCSV,validarBase} from "../src/formatos.js";
import {estado} from "../src/state.js";
test("Relaciones únicas, reemplazo, borrado y consulta en vivo de una habilidad",()=>{
 const p={stats:{vida:4,fuerza:6,magia:1,encanto:2},vidaActual:2};
 const a={id:"h",categoria:"habilidades",nombre:"Luz",estadisticas:["vida","magia","fuerza"]};
 const consultar=()=>consultarEstadisticas(p,{origenId:"h"},[a]).map(s=>s.actual);
 assert.deepEqual(consultar(),[2,1,6]);
 assert.deepEqual(validarBase(leerCSV(csvBase([a]))),validarBase([a]));
 assert.throws(()=>validarVinculos([...a.estadisticas,"encanto"]));
 assert.throws(()=>validarVinculos(["vida","vida"]));
 assert.throws(()=>validarVinculos(["otra"]));
 a.estadisticas=["encanto"];assert.deepEqual(consultar(),[2]);
 a.estadisticas=[];assert.deepEqual(consultar(),[]);
});
test("La delegación requiere admisión y no otorga titularidad",()=>{
 estado.yo={subLoremaster:true,estado:"esperando"};
 assert.equal(estado.puedeAdministrar,false);
 estado.yo.estado="activo";assert.equal(estado.puedeAdministrar,true);
 assert.equal(estado.esLoremaster,false);
 estado.yo.subLoremaster=false;assert.equal(estado.puedeAdministrar,false);
});
