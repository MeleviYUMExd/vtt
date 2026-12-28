import test from "node:test";
import assert from "node:assert/strict";
import {destino,moverEnCola} from "../src/cola.js";

const a={id:"a",tipo:"video"},b={id:"b",tipo:"video"},l={id:"l",tipo:"lista"};
const cola=[a,l,b];
test("La cola recorre la playlist y continúa con la próxima entrada",()=>{
  assert.equal(destino(cola,null,1).item,a);
  assert.equal(destino(cola,a,1).item,l);
  const lista={...l,videos:["uno","dos"],indice:0};
  assert.equal(destino(cola,lista,1).indice,1);
  assert.equal(destino(cola,{...lista,indice:1},1).item,b);
  assert.equal(destino(cola,b,1).item,a);
  assert.equal(destino(cola,lista,-1).item,a);
  assert.equal(destino([a],a,1),null);
});
test("Mover por identidad respeta los extremos y los cambios de otro editor",()=>{
  const orden=moverEnCola(cola,l,-1);
  assert.deepEqual(orden,[l,a,b]);
  assert.equal(destino(orden,a,1).item,b);
  assert.deepEqual(moverEnCola(orden,l,-1),orden);
  assert.deepEqual(moverEnCola([a,b],l,1),[a,b]);
  assert.deepEqual(cola,[a,l,b]);
});

import {indiceInicial} from "../src/cola.js";
test("Anterior entra por la última pista de la lista previa",()=>{
  const paso=destino(cola,b,-1);
  assert.equal(paso.item,l);
  assert.equal(indiceInicial(paso.indice,8),7);
  assert.equal(indiceInicial(0,8),0);
  assert.equal(destino([l],{...l,videos:["uno"],indice:0},1),null);
});
