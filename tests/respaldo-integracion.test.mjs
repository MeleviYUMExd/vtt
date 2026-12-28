import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,cp,copyFile,writeFile,rm} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {pathToFileURL} from "node:url";
import {validarPartida} from "../src/partida-logica.js";

test("Adaptador de sala y respaldo: cupo, dos editores, archivos, interrupción y reintento",async()=>{
  const dir=await mkdtemp(path.join(os.tmpdir(),"vtt-prueba-"));
  try {
    await cp(new URL("../src/",import.meta.url),dir,{recursive:true});
    await copyFile(new URL("./ayudas/firebase-memoria.mjs",import.meta.url),path.join(dir,"firebase.js"));
    await writeFile(path.join(dir,"package.json"),'{"type":"module"}');
    const cargar=n=>import(pathToFileURL(path.join(dir,n)).href);
    const db=await cargar("firebase.js"), rooms=await cargar("rooms.js"), copia=await cargar("respaldo.js"), pj=await cargar("characters.js");
    const {datos,estadisticas,serverTimestamp}=db;
    const uid="cuenta_original", jugador="cuenta_jugador", tercero="cuenta_tercero";
    await rooms.crearSala("ORIG","Mel",uid); await rooms.cambiarCupo("ORIG",2);
    await Promise.all([rooms.unirseSala("ORIG","Ana",jugador),rooms.unirseSala("ORIG","Luis",tercero)]);
    const admitidos=await Promise.allSettled([rooms.admitir("ORIG",jugador),rooms.admitir("ORIG",tercero)]);
    assert.equal(admitidos.filter(x=>x.status==="fulfilled").length,1);
    assert.equal(datos.get("salas/ORIG").plazas.length,2);
    const probabilidades={cantidad:{"1":50,"2":25,"3":10}};
    datos.get("salas/ORIG").config.probabilidades=probabilidades;
    const fecha=serverTimestamp();
    const entrada={id:"pocion",nombre:"Poción",categoria:"objetos",subOpciones:[],descripcion:""};
    const raza={id:"elfo",nombre:"Elfo",categoria:"razas",subOpciones:["Bosque","Lunar"],descripcion:""};
    const stand={id:"stand",nombre:"Stand",categoria:"habilidades",subOpciones:["Star Platinum"],niveles:["The World"],descripcion:""};
    const base=await copia.compararBase("ORIG",[entrada,raza,stand]);
    await copia.guardarBase("ORIG",uid,base.cambios);
    assert.deepEqual((await copia.compararBase("ORIG",[entrada,raza,stand])).conteo,{altas:0,actualizaciones:0,iguales:3});
    const ficha={nombre:"Ana",estado:"vivo",stats:{vida:3,fuerza:1,magia:2,encanto:4},vidaActual:3,magiaActual:2,
      raza:{origenId:"elfo",nombre:"Elfo",subraza:"Lunar"},habilidadesMax:1,habilidadesExtra:0,
      habilidades:[{origenId:"vieja",nombre:"Vieja",nivelActual:0}],
      inventario:[{nombre:"Poción",origenId:"pocion",cantidad:3}],meta:{duenoUid:jugador,creadoEn:fecha}};
    datos.set("salas/ORIG/personajes/ana",ficha);
    await pj.cambiarFicha("ORIG","ana",{tipo:"ranura"});
    await pj.cambiarFicha("ORIG","ana",{tipo:"equipar",indice:1,anterior:null,nombreAnterior:"",entradaId:"stand",variante:"Star Platinum"});
    const equipada=datos.get("salas/ORIG/personajes/ana");
    assert.equal(equipada.habilidadesExtra,1);
    assert.equal(equipada.habilidades[1].variante,"Star Platinum");
    assert.deepEqual(equipada.habilidades[1].niveles,["The World"]);
    const gastar=()=>pj.cambiarFicha("ORIG","ana",{tipo:"consumir",clave:"id:pocion"});
    await Promise.all([gastar(),gastar()]);assert.equal(datos.get("salas/ORIG/personajes/ana").inventario[0].cantidad,1);
    datos.set("salas/ORIG/tokens/t",{nombre:"Token",imagenUrl:"https://example.com/t.png",x:1,y:-2,tam:100,duenoUid:jugador,creadoEn:fecha});
    datos.set("salas/ORIG/turnos/estado",{orden:["ana"],actual:"ana",ronda:4,tiradasRestantes:2,diaRondas:3,nocheRondas:2,infinitas:false,pendientes:{}});
    for(let i=0;i<205;i++) datos.set("salas/ORIG/tiradas/t"+i,{nombre:"Ana",uid:jugador,resultado:i%20+1,creadoEn:fecha});
    const pack=await copia.exportarPartida("ORIG");
    assert.equal(pack.tiradas.length,205);assert.ok(!JSON.stringify(pack).includes("cuenta_"));
    const invalido=structuredClone(pack);invalido.personajes[0].stats.vida=99;
    await assert.rejects(()=>copia.restaurarPartida("OTRA",invalido,"nueva","Mel"));assert.ok(!datos.has("salas/OTRA"));
    estadisticas.falloTras=2;
    await assert.rejects(()=>copia.restaurarPartida("COPI",pack,"nueva","Mel"),/Corte simulado/);
    assert.equal(datos.get("salas/COPI").config.avance,40);
    await assert.rejects(()=>rooms.unirseSala("COPI","Visita","visita"),/curso/);
    await copia.restaurarPartida("COPI",pack,"nueva","Mel");
    const vuelta=await copia.exportarPartida("COPI");
    validarPartida(vuelta);
    assert.equal(vuelta.tiradas.length,205);assert.equal(vuelta.personajes[0].raza.subraza,"Lunar");
    assert.deepEqual(vuelta.personajes[0].inventario,pack.personajes[0].inventario);
    assert.deepEqual(vuelta.turnos,pack.turnos);
    assert.deepEqual(vuelta.tiradas.map(t=>[t.id,t.nombre,t.resultado,t.creadoEn]),pack.tiradas.map(t=>[t.id,t.nombre,t.resultado,t.creadoEn]));
    assert.equal(datos.get("salas/COPI/personajes/ana").meta.duenoUid,null);
    assert.equal(datos.get("salas/COPI/tokens/t").duenoUid,"");
    assert.equal(datos.get("salas/COPI").config.turnosEnEspera,true);
    assert.deepEqual(datos.get("salas/COPI").config.probabilidades,probabilidades);
    assert.ok(!datos.has("salas/COPI/jugadores/"+jugador));
    assert.deepEqual((await copia.exportarBase("COPI","razas")).entradas,[raza]);
    await rooms.cambiarCupo("ORIG",3);await rooms.admitir("ORIG",tercero);
    await rooms.cambiarCuenta("ORIG",jugador,tercero);
    assert.equal(datos.get("salas/ORIG/tokens/t").duenoUid,tercero);
    assert.equal(datos.get("salas/ORIG/personajes/ana").meta.duenoUid,tercero);
    assert.ok(!datos.has("salas/ORIG/jugadores/"+jugador));
    await rooms.salirDeSala("ORIG",tercero);assert.deepEqual(datos.get("salas/ORIG").plazas,[uid]);
  } finally {await rm(dir,{recursive:true,force:true});}
});
