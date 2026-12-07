import assert from "node:assert/strict";
import test from "node:test";
import { aplicarFicha, inventarioActual, nombreHabilidad } from "../src/ficha-logica.js";
import { limpiarEntrada } from "../src/compendio-logica.js";
import { sortearRaza, sortearHabilidad } from "../src/sorteo-logica.js";
import { validarBase, csvBase, leerCSV } from "../src/formatos.js";

const p={habilidadesMax:1,habilidadesExtra:0,habilidades:[],inventario:[]};
const obj={id:"pocion",nombre:"Poción",categoria:"objetos"};
test("Pociones antiguas y nuevas se apilan y se pueden consumir, reemplazar y quitar",()=>{
  let pj={...p,inventario:[{origenId:"pocion",nombre:"Poción"},{origenId:"pocion",nombre:"Poción"}]};
  assert.equal(inventarioActual(pj.inventario)[0].cantidad,2);
  Object.assign(pj,aplicarFicha(pj,{tipo:"dar",cantidad:1},obj));
  Object.assign(pj,aplicarFicha(pj,{tipo:"consumir",clave:"id:pocion"}));
  assert.equal(pj.inventario[0].cantidad,2);
  Object.assign(pj,aplicarFicha(pj,{tipo:"consumir",clave:"id:pocion"}));
  assert.equal(pj.inventario[0].cantidad,1);
  Object.assign(pj,aplicarFicha(pj,{tipo:"reemplazarObjeto",clave:"id:pocion"},{...obj,id:"pan",nombre:"Pan"}));
  Object.assign(pj,aplicarFicha(pj,{tipo:"cantidad",clave:"id:pan",cantidad:4}));
  assert.equal(pj.inventario[0].cantidad,4);
  assert.deepEqual(aplicarFicha(pj,{tipo:"quitarObjeto",clave:"id:pan"}).inventario,[]);
  assert.throws(()=>aplicarFicha(pj,{tipo:"dar",cantidad:-1},obj));
});
test("La décima casilla admite otra unidad del mismo tipo",()=>{
  const pj={...p,inventario:Array.from({length:10},(_,i)=>({origenId:"o"+i,nombre:"Objeto "+i,cantidad:1}))};
  assert.throws(()=>aplicarFicha(pj,{tipo:"dar",cantidad:1},obj));
  assert.equal(aplicarFicha(pj,{tipo:"dar",cantidad:1},{...obj,id:"o0"}).inventario[0].cantidad,2);
});
test("Una ranura ganada durante la partida recibe una entrada nueva, variante y nivel",()=>{
  const pj={...p,habilidades:[{origenId:"vieja",nombre:"Vieja",nivelActual:0}]};
  const stand={id:"stand",nombre:"Stand",categoria:"habilidades",niveles:["The World"],subOpciones:["Star Platinum"]};
  const op={tipo:"equipar",indice:1,anterior:null,nombreAnterior:"",variante:"Star Platinum"};
  assert.throws(()=>aplicarFicha(pj,op,stand));
  Object.assign(pj,aplicarFicha(pj,{tipo:"ranura"}));
  Object.assign(pj,aplicarFicha(pj,op,stand));
  const antes={indice:1,anterior:"stand",nombreAnterior:"Star Platinum (Stand)"};
  Object.assign(pj,aplicarFicha(pj,{tipo:"nivel",...antes,nivel:1},stand));
  assert.match(nombreHabilidad(pj.habilidades[1]),/The World/);
  assert.throws(()=>aplicarFicha(pj,{...op,indice:0,anterior:"vieja",nombreAnterior:"Vieja"},stand));
  assert.equal(aplicarFicha(pj,{tipo:"quitarHabilidad",...antes}).habilidades.length,1);
});
test("Subrazas y subhabilidades comparten la segunda ruleta y una raza sola usa un giro", async()=>{
  const giros=[];
  const elfo={id:"r",...limpiarEntrada({categoria:"razas",nombre:"Elfo",subOpciones:["Lunar","Bosque"]})};
  const hab={id:"h",nombre:"Stand",subOpciones:["Star Platinum"]};
  const deps={entradas:c=>[c==="razas"?elfo:hab],rng:()=>0,pausa:async()=>{},girar:async(t,o,i)=>giros.push(o[i])};
  assert.deepEqual(await sortearRaza(deps,"Raza"),{origenId:"r",nombre:"Elfo",subraza:"Lunar"});
  assert.equal((await sortearHabilidad(deps,[],"Habilidad")).nombre,"Star Platinum (Stand)");
  elfo.subOpciones=[];await sortearRaza(deps,"Raza");
  assert.deepEqual(giros,["Elfo","Lunar","Stand","Star Platinum","Elfo"]);
});
test("CSV conserva comas, comillas, saltos, tildes y subopciones",()=>{
  const f={id:"raza",categoria:"razas",nombre:'Elfo, "Lunar"',descripcion:"Una\nprueba",subOpciones:["Ámbar","Bosque"]};
  assert.deepEqual(validarBase(leerCSV(csvBase([f]))),validarBase([f]));
  assert.throws(()=>validarBase([f,f]),/duplicado/);
  assert.throws(()=>validarBase([f],"objetos"),/otra base/);
  assert.throws(()=>leerCSV('id,categoria,nombre\na,razas,"incompleto'));
});
