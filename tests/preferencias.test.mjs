import test from "node:test";
import assert from "node:assert/strict";
import {recordarFondo,fondosVisibles} from "../src/preferencias.js";
test("Preferencias entre salas aisladas por navegador y reversibles",()=>{
 const navegador=()=>{const store=new Map();return {getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};};
 globalThis.document=new EventTarget();
 const primero=navegador();
 Object.defineProperty(globalThis,"localStorage",{value:primero,writable:true,configurable:true});
 const sala={fondoGeneral:"sala",fondoRect:{x:1}};
 recordarFondo("fondoGeneral","personal");
 assert.equal(fondosVisibles(sala).fondoGeneral,"personal");
 assert.equal(fondosVisibles({}).fondoGeneral,"personal");
 globalThis.localStorage=navegador();
 assert.equal(fondosVisibles(sala).fondoGeneral,"sala");
 globalThis.localStorage=primero;
 recordarFondo("fondoGeneral","");
 assert.equal(fondosVisibles(sala).fondoGeneral,"sala");
});
