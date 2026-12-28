import test from "node:test";
import assert from "node:assert/strict";
import {sectores,rotacionFinal} from "../src/ruleta-logica.js";
import {sortearRaza,prepararHabilidades,sortearHabilidad} from "../src/sorteo-logica.js";

test("Los sectores ponderados coinciden con el puntero, incluso con opciones nulas",()=>{
  const arcos=sectores(4,[15,0,20,65]);
  assert.deepEqual(arcos.map(a=>a.fin),[0.15,0.15,0.35,1]);
  for(const i of [0,2,3])for(const jitter of [-0.3,0,0.3]){
    const rot=rotacionFinal(4,i,1,5,jitter,arcos);
    const pos=1-(rot/(2*Math.PI))%1;
    assert.equal(arcos.findIndex(s=>pos<s.fin),i);
  }
});
test("Razas, variantes, cantidad, habilidades sin repetir y spawn uniforme",async()=>{
  const datos={
    razas:[{id:"h",nombre:"Humana"},{id:"k",nombre:"Kaiju",subOpciones:["A","B"]}],
    habilidades:["a","b","c"].map(id=>({id,nombre:id})),
    spawn:[{id:"x",nombre:"X"},{id:"y",nombre:"Y"}]
  };
  const giros=[];
  const deps={entradas:c=>datos[c],rng:()=>0.6,pausa:async()=>{},girar:async(...args)=>giros.push(args),
    probabilidades:{razas:{h:15,k:20},sub_k:{"v:A":1,"v:B":0},cantidad:{1:50,2:25,3:10},
      habilidades:{a:10,b:1,c:0},spawn:{x:1,y:0}}};
  const raza=await sortearRaza(deps,"Raza");
  assert.equal(raza.subraza,"A");
  const p=await prepararHabilidades(deps,"Mel",raza);
  assert.equal(p.habilidadesMax,2);
  assert.deepEqual(p.habilidades.map(h=>h.origenId),["a","b"]);
  assert.equal(p.spawnId,"y");
  assert.deepEqual(giros.map(g=>g[3]),[[15,20],[1,0],[50,25,10],[10,1,0],[1,0],undefined]);
  assert.equal(await sortearHabilidad(deps,["a","b"],"Extra"),null);
});
