import test from "node:test";
import assert from "node:assert/strict";
import {limpiarEntrada} from "../src/compendio-logica.js";
import {validarBase,leerCSV,csvBase} from "../src/formatos.js";
import {sortearRaza} from "../src/sorteo-logica.js";

test("Guarda, exporta y sortea hasta la subraza 200 sin recortar",async()=>{
  const subOpciones=Array.from({length:200},(_,i)=>"Stand "+(i+1));
  const entrada={categoria:"razas",nombre:"Usuario",subOpciones};
  const [raza]=validarBase(leerCSV(csvBase([{id:"r",...limpiarEntrada(entrada)}])));
  assert.deepEqual(raza.subOpciones,subOpciones);
  const elegida=await sortearRaza({entradas:()=>[raza],rng:()=>0.9999,pausa:async()=>{},girar:async()=>{}},"Raza");
  assert.equal(elegida.subraza,"Stand 200");
  assert.throws(()=>limpiarEntrada({...entrada,subOpciones:[...subOpciones,"Otra"]}),/200/);
  assert.throws(()=>limpiarEntrada({...entrada,categoria:"habilidades"}),/30/);
});
