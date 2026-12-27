import test from "node:test";
import assert from "node:assert/strict";
import {
  reglasRaza, referenciaRaza, limiteVida, capacidad, aplicarEstadisticas, TOPE
} from "../src/razas.js";
import { elegirRaza, prepararHabilidades, sortearPersonaje, tirarEstadisticas } from "../src/sorteo-logica.js";
import { aplicarFicha } from "../src/ficha-logica.js";
import { validarBase, leerCSV, csvBase } from "../src/formatos.js";
import { validarPartida } from "../src/partida-logica.js";

const habilidades = ["Visión", "Escudo", "Salto", "Huida", "Flecha"].map((nombre,i) => ({
  categoria:"habilidades", id:"h"+i, nombre, niveles:["Experto"], subOpciones:i===4?["Solar","Lunar"]:[]
}));
const basicas = habilidades.slice(0,4).map(h=>h.id);
function raza(opciones={}) {
  return { categoria:"razas", id:"r", nombre:"Elfo", subOpciones:["Bosque","Lunar"],
    reglas:reglasRaza({estadistica:"fuerza", bono:3, vidaMax:23, basicasActivas:true, basicas, ...opciones}) };
}
function mesa(r = raza()) {
  const base = [r,...habilidades,{categoria:"spawn",id:"s",nombre:"Aldea"}];
  const eventos = [];
  const deps = {
    entradas:cat=>base.filter(e=>e.categoria===cat),
    pausa:async()=>{}, rng:()=>0.2,
    girar:async(t,ops,i)=>eventos.push(ops[i]),
    dados:async(t,n,v)=>eventos.push([...v])
  };
  return {deps,eventos};
}
const dados = {vida:4, fuerza:2, magia:3, encanto:1};

test("Primero raza y subraza, luego habilidades con sus variantes y por último los dados", async()=>{
  const {deps,eventos}=mesa();
  const resultado=await sortearPersonaje(deps,"Iris");
  assert.deepEqual(eventos,["Elfo","Bosque","1","Flecha","Solar","Aldea",[1,1,1,1]]);
  assert.equal(resultado.stats.fuerza,4);
  assert.equal(resultado.tirada.fuerza,1);
  assert.deepEqual(resultado.habilidades.map(h=>h.origenId),[...basicas,"h4"]);
  assert.equal(resultado.habilidadesMax,1);
  assert.equal(capacidad(resultado),5);
  assert.equal(resultado.habilidades[4].variante,"Solar");
  assert.equal(resultado.spawnId,"s");
});

test("La elección manual omite las ruletas elegidas y repetir dados no acumula el bono",async()=>{
  const {deps,eventos}=mesa();
  const elegida=await elegirRaza(deps,"Mel",{razaId:"r",subraza:"Lunar"});
  const prep=await prepararHabilidades(deps,"Mel",elegida,[{id:"h4",variante:"Lunar"}]);
  assert.deepEqual(eventos,["Aldea"]);
  assert.equal(prep.raza.subraza,"Lunar");
  const uno=await tirarEstadisticas(deps,"Mel",prep);
  const dos=await tirarEstadisticas(deps,"Mel",prep);
  assert.deepEqual(uno,dos);
  assert.equal(uno.stats.fuerza,4);
  assert.equal(prep.raza.bonoAplicado,undefined);
  await assert.rejects(prepararHabilidades(deps,"Mel",elegida,[{id:"h0"}]),/básica/);
  await assert.rejects(elegirRaza(deps,"Mel",{razaId:"r",subraza:"Falsa"}),/Subraza/);
});

test("Casillas de bono y de vida independientes, tope racial en lugar del general",()=>{
  const r = reglasRaza();
  assert.ok(r.aplicarBono && r.aplicarVida && !r.basicasActivas);
  for (const aplicarVida of [false,true]) for (const aplicarBono of [false,true]) {
    const ref = referenciaRaza(raza({aplicarBono, aplicarVida}));
    const {stats} = aplicarEstadisticas(dados,ref);
    assert.equal(stats.fuerza,aplicarBono ? 5 : 2);
    assert.equal(limiteVida(ref),aplicarVida ? 23 : 15);
    assert.equal(stats.vida,4);
  }
  assert.equal(aplicarEstadisticas(dados,raza({estadistica:"vida",bono:2,vidaMax:5})).stats.vida,5);
  assert.equal(aplicarEstadisticas(dados,raza({vidaMax:2})).stats.vida,2);
  assert.equal(aplicarEstadisticas(dados,raza({bono:50})).stats.fuerza,TOPE);
  assert.equal(limiteVida({nombre:"Raza antigua"}),15);
  assert.deepEqual(aplicarEstadisticas(dados,null).stats,dados);
});

test("La configuración rechaza básicas repetidas, datos inválidos y referencias activas perdidas",async()=>{
  for (const d of [{vidaMax:0},{bono:1.5},{estadistica:"salto"},{aplicarBono:"no"},
    {basicasActivas:true,basicas:basicas.slice(0,3)}, {basicas:["a","a"]}]) assert.throws(()=>reglasRaza(d));
  const {deps}=mesa(raza({basicas:["h0","h1","h2","perdida"]}));
  await assert.rejects(sortearPersonaje(deps,"Iris"),/Falta una habilidad/);
  const desactivada=mesa(raza({basicasActivas:false}));
  const p=await sortearPersonaje(desactivada.deps,"Iris");
  assert.equal(p.habilidades.length,1);
  assert.equal(p.habilidades[0].basicaRacial,undefined);
});

test("Cambiar de raza conserva recursos, habilidades adquiridas, variantes y niveles sin duplicar",async()=>{
  const {deps}=mesa();
  const p={...await sortearPersonaje(deps,"Iris"),vidaActual:0,magiaActual:1,habilidadesExtra:0};
  const aplicar=e=>Object.assign(p,aplicarFicha(p,{tipo:"raza",variante:"Lunar"},e,habilidades));
  p.habilidades[0].nivelActual=1;
  p.habilidades[4].nivelActual=1;
  aplicar(raza());
  aplicar(raza());
  assert.equal(p.stats.fuerza,4);
  assert.equal(p.vidaActual,0);
  assert.equal(p.habilidades[0].nivelActual,1);
  assert.equal(p.habilidades.length,5);
  const op={tipo:"quitarHabilidad",indice:0,anterior:"h0",nombreAnterior:"Visión"};
  assert.throws(()=>aplicarFicha(p,op),/pertenece a la raza/);
  aplicar(raza({basicasActivas:false,estadistica:"magia",bono:3}));
  assert.equal(p.stats.fuerza,1);
  assert.equal(p.stats.magia,4);
  assert.equal(p.magiaActual,4);
  assert.equal(p.habilidades.length,1);
  assert.equal(p.habilidades[0].nivelActual,1);
  assert.equal(p.habilidades[0].variante,"Solar");
  aplicar(raza({basicas:["h1","h2","h3","h4"]}));
  assert.equal(p.habilidades.length,4);
  assert.equal(p.habilidades.filter(h=>h.origenId==="h4").length,1);
  p.stats.fuerza=0;
  aplicar(raza());
  assert.equal(p.stats.fuerza,0);
});

test("CSV y respaldo v1 conservan vida superior a 15 y toda la configuración racial",async()=>{
  const entrada=raza();
  assert.deepEqual(validarBase(leerCSV(csvBase([entrada]))),validarBase([entrada]));
  const antigua=validarBase(leerCSV("id,categoria,nombre\nr,razas,Humano"))[0];
  assert.ok(!Object.hasOwn(antigua,"reglas"));
  const {deps}=mesa();
  const {stats,raza:r,habilidades,habilidadesMax}=await sortearPersonaje(deps,"Mel");
  const pj={id:"p",nombre:"Mel",estado:"vivo",stats,vidaActual:23,magiaActual:stats.magia,
    raza:r,habilidades,habilidadesMax,habilidadesExtra:0,inventario:[],creadoEn:{seconds:123,nanoseconds:0}};
  const pack={tipo:"vtt-partida",version:1,config:{admision:"manual"},jugadores:[],tokens:[],tiradas:[],turnos:null,
    compendio:[entrada,...deps.entradas("habilidades")],personajes:[pj]};
  assert.deepEqual(validarPartida(JSON.parse(JSON.stringify(pack))),pack);
  pj.vidaActual=24;
  assert.throws(()=>validarPartida(pack),/fuera de rango/);
  pj.vidaActual=23;
  pj.raza.reglas.aplicarVida=false;
  assert.throws(()=>validarPartida(pack),/fuera de rango/);
});
