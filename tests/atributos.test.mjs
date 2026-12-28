import test from "node:test";
import assert from "node:assert/strict";
import {limite,validarAtributos,extrasFicha,modificarExtras} from "../src/atributos.js";
import {referenciaRaza,reglasRaza,aplicarEstadisticas} from "../src/razas.js";
import {aplicarFicha} from "../src/ficha-logica.js";
import {validarBase,leerCSV,csvBase} from "../src/formatos.js";

const atributos={limites:{fuerza:23,magia:10},extras:[{nombre:"Ingenio",valor:3,max:17}]};
const raza=referenciaRaza({id:"r",nombre:"Humana",reglas:reglasRaza({atributos,bono:5})});
const hab={id:"h",categoria:"habilidades",nombre:"Luz",atributos:{
  limites:{magia:40},extras:[{nombre:"Maná",valor:12,max:30}]
}};
test("Hasta tres atributos por origen, validación de límites y CSV",()=>{
  const tres=[...atributos.extras,...hab.atributos.extras,{nombre:"Fe",valor:1,max:2}];
  assert.equal(validarAtributos({extras:tres}).extras.length,3);
  assert.throws(()=>validarAtributos({extras:[...tres,{nombre:"A",valor:1,max:2}]}));
  assert.throws(()=>validarAtributos({extras:[...tres.slice(0,1),...atributos.extras]}));
  assert.throws(()=>validarAtributos({limites:{magia:-1}}));
  assert.throws(()=>validarAtributos({extras:[{nombre:"Fe",valor:5,max:3}]}));
  assert.deepEqual(validarBase(leerCSV(csvBase([hab]))),validarBase([hab]));
});
test("El equipo aplica máximos y conserva valores al cambiar variante, quitarlo revierte sus límites",()=>{
  const p={...aplicarEstadisticas({vida:3,fuerza:21,magia:1,encanto:2},raza),habilidades:[],habilidadesMax:1,vidaActual:2,magiaActual:1};
  assert.equal(p.stats.fuerza,23);
  const cambiar=tipo=>Object.assign(p,aplicarFicha(p,{tipo,indice:0,anterior:p.habilidades[0]?.origenId??null,nombreAnterior:p.habilidades[0]?.nombre??""},hab));
  cambiar("equipar");
  assert.equal(limite(p,"magia"),40);
  const [ingenio,mana]=extrasFicha(p);
  assert.throws(()=>modificarExtras(p,{[mana.clave]:31}));
  Object.assign(p,modificarExtras(p,{[mana.clave]:7,[ingenio.clave]:6}));
  cambiar("equipar");
  assert.deepEqual(extrasFicha(p).map(x=>x.valor),[6,7]);
  p.stats.magia=30;p.magiaActual=20;
  cambiar("quitarHabilidad");
  assert.equal(p.magiaActual,10);
  assert.equal(p.stats.magia,10);
  assert.deepEqual(extrasFicha(p).map(x=>x.nombre),["Ingenio"]);
  assert.equal(hab.atributos.extras[0].valor,12);
});
