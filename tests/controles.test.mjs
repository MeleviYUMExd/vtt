import assert from "node:assert/strict";
import test from "node:test";
import { cp, copyFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

test("El mapa permite arrastrar y borrar la pieza propia y separa Supr y el pellizco", async () => {
  const eventos = new Map();
  const ctx = new Proxy({
    createImageData: (w,h) => ({data:new Uint8ClampedArray(w*h*4)})
  }, {get:(obj,k)=>obj[k] ?? (()=>{})});
  const canvas = {
    getContext:()=>ctx, getBoundingClientRect:()=>({width:800,height:600,left:0,top:0}),
    focus(){}, setPointerCapture(){},releasePointerCapture(){},
    addEventListener:(tipo,fn)=>eventos.set(tipo,fn)
  };
  globalThis.document={getElementById:()=>canvas,createElement:()=>({getContext:()=>ctx})};
  globalThis.window={devicePixelRatio:1};
  globalThis.ResizeObserver=class {observe(){}};
  globalThis.requestAnimationFrame=()=>1;
  globalThis.confirm=()=>true;
  const mover=(tipo,x,y,id=1)=>eventos.get(tipo)({type:tipo,clientX:x,clientY:y,pointerId:id});
  const suprimir=()=>eventos.get("keydown")({key:"Delete",target:{tagName:"CANVAS"},preventDefault(){}});
  for(const [lm,dueno,mueve,borra] of [[false,"yo",1,1],[false,"otro",0,0],[true,"otro",1,1]]) {
    const m=await import("../src/mapa.js?rol="+lm+dueno);
    m.iniciarMapa(); m.configurarUsuario("yo",lm);
    const token={...m.centroVista(),tam:100,id:"pieza",duenoUid:dueno};
    m.ponerTokens([token]);
    const movimientos=[], borrados=[];
    m.onTokenSoltado((id,r)=>movimientos.push({id,...r})); m.onTokenBorrado(id=>borrados.push(id));
    mover("pointerdown",400,300); mover("pointermove",425,315); mover("pointerup",425,315);
    if (borra) suprimir();
    else {
      // El botón muestra un aviso al intentar borrar la pieza de otro.
      const anterior=globalThis.document;
      globalThis.document={...anterior,createElement:()=>({setAttribute(){},append(){},remove(){}}),createTextNode:s=>s,querySelector:()=>({append(){}})};
      suprimir();
      globalThis.document=anterior;
    }
    assert.equal(movimientos.length,mueve); assert.equal(borrados.length,borra);
    if (mueve) assert.notEqual(movimientos[0].x,token.x);
    mover("pointerdown",410,300); mover("pointerdown",550,300,2); mover("pointermove",580,300,2);
    mover("pointerup",580,300,2); mover("pointerup",410,300);
    assert.equal(movimientos.length,mueve);
  }
});

test("Supr en la ficha respeta propietario, foco en controles y cancelación",async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),"vtt-controles-"));
  try {
    await cp(new URL("../src/",import.meta.url),dir,{recursive:true});
    await copyFile(new URL("./ayudas/firebase-memoria.mjs",import.meta.url),path.join(dir,"firebase.js"));
    await writeFile(path.join(dir,"package.json"),'{"type":"module"}');
    const cargar=n=>import(pathToFileURL(path.join(dir,n)).href);
    function elemento(tag) {
      return {nodeType:1,tagName:tag,dataset:{},hijos:[],eventos:{},
        setAttribute(k,v){if(k==="data-ficha")this.dataset.ficha=v;},
        addEventListener(k,v){this.eventos[k]=v;},append(...h){this.hijos.push(...h);},
        replaceChildren(...h){this.hijos=h;}
      };
    }
    globalThis.document={createElement:elemento,createTextNode:s=>({nodeType:3,textContent:s}),addEventListener(){}};
    const {estado}=await cargar("state.js"), {pintarPersonajes}=await cargar("cards.js"), {datos}=await cargar("firebase.js");
    Object.assign(estado,{uid:"ana",codigo:"SALA",jugadores:[]});
    const p={id:"pj",nombre:"Elfo",estado:"vivo",stats:{vida:2,fuerza:2,magia:2,encanto:2},vidaActual:2,magiaActual:2,meta:{duenoUid:"ana"}};
    const clave="salas/SALA/personajes/pj", panel=elemento("ul");
    for(const [lm,dueno,acepta,foco,borra] of [
      [false,"ana",true,"ficha",true],[false,"otro",true,"ficha",false],
      [true,"otro",false,"ficha",false],[true,"otro",true,"input",false],[true,"otro",true,"ficha",true]
    ]){
      estado.esLoremaster=lm;p.meta.duenoUid=dueno;datos.set(clave,p);
      globalThis.confirm=()=>acepta;
      pintarPersonajes([p],panel);
      const tarjeta=panel.hijos[0];
      tarjeta.eventos.keydown({key:"Delete",target:foco==="ficha"?tarjeta:elemento("input"),currentTarget:tarjeta,preventDefault(){}});
      await Promise.resolve();
      assert.equal(!datos.has(clave),borra);
    }
  } finally {await rm(dir,{recursive:true,force:true});}
});
