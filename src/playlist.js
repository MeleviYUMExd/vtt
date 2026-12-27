import {posicionarMini} from "./mover-playlist.js";
import {db,doc,runTransaction,onSnapshot,serverTimestamp} from "./firebase.js";
import {estado} from "./state.js";
import {$,h,toast,traducirError} from "./utils.js";
import {interpretar} from "./youtube.js";

const btn=(texto,fn)=>h("button",{type:"button",class:"btn chico",onclick:fn},texto);
const leer=(k,def)=>{try{return JSON.parse(localStorage.getItem("dado:"+k))??def;}catch{return def;}};
function guardar(k,v){try{localStorage.setItem("dado:"+k,JSON.stringify(v));}catch{toast("No hay espacio para guardar la preferencia.","error");}}
let personal=leer("musica",[]), sala=null, cola=[], actual=null, player, listo=false, cargado="", abierto=false;
const panel=h("aside",{class:"jukebox",hidden:true,"aria-label":"Playlist"});
const visor=h("div",{class:"visor",hidden:true});
const controles=h("div",{class:"musica-controles"});
const mensaje=h("small",{role:"status",style:"color:var(--laton)"});
function fallo(e){
  mensaje.textContent=e.code==="permission-denied"?"Firebase rechazó el acceso. Publica las reglas de música y recarga la página.":traducirError(e);
}
const aviso=h("small",{role:"status"});
const lista=h("div",{class:"canciones"});
const admin=()=>!sala||estado.puedeAdministrar;
const clave=x=>x.tipo+":"+x.id;
const volumen=h("input",{type:"range",min:0,max:100,value:leer("volumen",55),"aria-label":"Volumen individual"});
let mudo=leer("mudo",false);
const silencio=btn("",()=>{mudo=!mudo;guardar("mudo",mudo);audio();});
function audio(){
  silencio.textContent=mudo?"Activar sonido":"Silenciar";
  if(listo){player.setVolume(+volumen.value);if(mudo)player.mute();else player.unMute();}
}
volumen.oninput=()=>{guardar("volumen",+volumen.value);audio();};
const sonido=h("div",{class:"fila sonido"},silencio,volumen);
const acciones=h("div",{class:"fila"});
const titulo=h("strong");
function desplegar(valor){
  abierto=valor;controles.hidden=!!sala&&!valor;
  panel.hidden=!valor&&!actual;
  panel.classList.toggle("mini",!valor);
  $("#playlist").setAttribute("aria-expanded",String(valor));
}
function posicion(){
  const t=actual?.fecha?.toMillis?.()??Date.now();
  return Math.max(0,(actual?.segundos??0)+(actual?.pausa?0:(Date.now()-t)/1000));
}
function sincronizar(forzar=false){
  if(!actual){
    if(listo)player.stopVideo();
    cargado="";visor.hidden=sonido.hidden=true;titulo.textContent="Playlist";aviso.textContent="";
    desplegar(abierto);return;
  }
  panel.hidden=visor.hidden=sonido.hidden=false;
  titulo.textContent=actual.nombre;
  if(!listo){
    if(!player){
      if(window.YT?.Player)crearPlayer();
      else if(!$("#api-yt")){
        window.onYouTubeIframeAPIReady=crearPlayer;
        const s=h("script",{id:"api-yt",src:"https://www.youtube.com/iframe_api"});
        s.onerror=()=>{s.remove();aviso.textContent="YouTube no respondió. Reintenta con Escuchar.";};
        document.head.append(s);
      }
    }
    return;
  }
  const tiempo=posicion(), llave=clave(actual)+":"+actual.indice;
  if(cargado!==llave){
    cargado=llave;aviso.textContent="";
    const metodo=actual.pausa?"cue":"load";
    if(actual.tipo==="lista")player[metodo+"Playlist"]({list:actual.id,listType:"playlist",index:actual.indice,startSeconds:tiempo});
    else player[metodo+"VideoById"]({videoId:actual.id,startSeconds:tiempo});
  }else{
    if(forzar||Math.abs(player.getCurrentTime()-tiempo)>3)player.seekTo(tiempo,true);
    if(actual.pausa)player.pauseVideo();else player.playVideo();
  }
  audio();
}
function crearPlayer(){
  if(!actual||player)return;
  const nodo=h("div");visor.replaceChildren(nodo);
  player=new YT.Player(nodo,{width:"100%",height:"210",playerVars:{playsinline:1,origin:location.origin},
    events:{onReady:()=>{listo=true;sincronizar();},
      onAutoplayBlocked:()=>{aviso.textContent="Pulsa Escuchar para activar YouTube.";},
      onError:()=>{aviso.textContent="YouTube no permite reproducir este enlace aquí. Prueba otro.";},
      onStateChange:e=>{
        if(!actual||!listo)return;
        if(e.data===1)aviso.textContent="";
        if(sala&&(!estado.puedeAdministrar||actual.autor!==estado.uid))return;
        if(actual.tipo==="lista"&&e.data===1){
          const i=player.getPlaylistIndex();
          if(i>=0&&i!==actual.indice){cargado=clave(actual)+":"+i;emitir(actual,i,player.getCurrentTime());}
        }
        if(e.data===0&&actual.tipo==="video"&&cola.length>1&&cola.some(x=>clave(x)===clave(actual)))siguiente(1);
      }}});
}
async function cambiar(fn){
  if(!admin())return;
  try{
    if(!sala){
      const cambios=fn({cola,actual});
      if(cambios.cola){cola=personal=cambios.cola;guardar("musica",personal);}
      if("actual" in cambios){actual=cambios.actual;if(actual){const ahora=Date.now();actual.fecha={toMillis:()=>ahora};}sincronizar();}
      pintar();return true;
    }
    const ref=doc(db,"salas",sala,"musica","estado");
    await runTransaction(db,async tx=>{
      const datos=(await tx.get(ref)).data()??{cola:[],actual:null};
      tx.set(ref,{...datos,...fn(datos)});
    });
    return true;
  }catch(e){fallo(e);return false;}
}
function emitir(item,indice=0,segundos=0,pausa=false){
  return cambiar(()=>({actual:item?{...item,autor:estado.uid,indice,segundos,pausa,fecha:serverTimestamp()}:null}));
}
function siguiente(delta){
  if(actual?.tipo==="lista"&&listo){
    const n=player.getPlaylist()?.length;
    if(n)return emitir(actual,(player.getPlaylistIndex()+delta+n)%n);
  }
  if(cola.length)emitir(cola[(cola.findIndex(x=>clave(x)===clave(actual))+delta+cola.length)%cola.length]);
}
function agregar(items){
  return cambiar(({cola})=>({cola:[...new Map([...cola,...items].map(x=>[clave(x),x])).values()]}));
}
const formulario=h("form");
const importar=btn("Compartir mis listas con esta sala",()=>agregar(personal));
function pintar(){
  formulario.hidden=!admin();
  importar.hidden=!sala||!admin()||!personal.length;
  acciones.replaceChildren();
  if(actual&&admin())acciones.append(btn("Anterior",()=>siguiente(-1)),
    btn(actual.pausa?"Reanudar":"Pausar",()=>emitir(actual,actual.indice,actual.pausa?actual.segundos:listo?player.getCurrentTime():posicion(),!actual.pausa)),
    btn("Siguiente",()=>siguiente(1)),btn("Detener",()=>emitir(null)));
  lista.replaceChildren(...cola.map(item=>h("div",{class:"pista"},
    h("span",{},(item.tipo==="lista"?"☷ ":"♪ ")+item.nombre),
    admin()?btn("Reproducir",()=>emitir(item)):null,
    admin()?btn("Quitar",()=>cambiar(datos=>({cola:datos.cola.filter(x=>clave(x)!==clave(item)),
      ...(datos.actual&&clave(datos.actual)===clave(item)?{actual:null}:{})}))):null)));
  if(sala&&personal.length){
    lista.append(h("strong",{},"Mis listas del menú · privadas"));
    for(const x of personal)lista.append(h("div",{class:"pista"},h("span",{},x.nombre),
      admin()?btn("Reproducir en sala",()=>emitir(x)):null,
      h("a",{target:"_blank",rel:"noopener noreferrer",href:"https://www.youtube.com/"+(x.tipo==="lista"?"playlist?list=":"watch?v=")+encodeURIComponent(x.id)},"YouTube ↗")));
  }
  if(!cola.length&&!personal.length)lista.append(h("small",{},admin()?"Añade canciones o listas de YouTube.":"Esperando la selección del Loremaster."));
}
export function iniciarMusica(){
  const nombres=["Sir.Boncrack","Guillermina","Koissteton","Cedrick Luke"];
  $("#in-nombre").placeholder="Ej. "+nombres[Math.floor(Math.random()*nombres.length)];
  const fondo=url=>{
    document.body.style.background=url?"linear-gradient(#130b0644,#130b0644),url("+JSON.stringify(url)+") center/cover fixed":"";
    $("#portada-restaurar").hidden=!url;
  };
  $("#portada-elegir").onclick=()=>$("#portada-imagen").click();
  fondo(leer("portada",""));
  $("#portada-restaurar").onclick=()=>{guardar("portada","");fondo("");$("#portada-imagen").value="";};
  $("#portada-imagen").onchange=async ev=>{
    const f=ev.target.files[0];if(!f)return;
    try{
      const img=await createImageBitmap(f),c=h("canvas"),escala=Math.min(1,1600/Math.max(img.width,img.height));
      c.width=img.width*escala;c.height=img.height*escala;c.getContext("2d").drawImage(img,0,0,c.width,c.height);img.close();
      const url=c.toDataURL("image/jpeg",.82);guardar("portada",url);fondo(url);
    }catch{toast("Elige una imagen válida.","error");}
  };
  const enlace=h("input",{placeholder:"Pega un enlace de YouTube",required:true,type:"url"});
  const nombre=h("input",{placeholder:"Título opcional",maxlength:60});
  const modo=h("select",{"aria-label":"Tipo de enlace"},new Option("Lista si está disponible","auto"),new Option("Solo esta canción","video"));
  formulario.append(enlace,nombre,modo,h("button",{class:"btn chico primario"},"+ Añadir"));
  const enviar=formulario.querySelector("button");
  formulario.onsubmit=async e=>{
    e.preventDefault();
    try{
      const item=interpretar(enlace.value,modo.value);
      const pista={...item,nombre:nombre.value.trim()||item.id};
      const destino=sala;
      enviar.disabled=true;
      mensaje.textContent="Guardando…";
      if(await agregar([pista]) && destino===sala){
        formulario.reset();
        mensaje.textContent="Guardado · "+pista.nombre;
      }
    }catch{mensaje.textContent="Pega un enlace completo de YouTube.";}finally{enviar.disabled=false;}
  };
  sonido.append(btn("Escuchar",()=>{if(listo&&actual&&!actual.pausa)player.playVideo();else sincronizar(true);}));
  controles.append(acciones,h("a",{href:"https://www.youtube.com/",target:"_blank",rel:"noopener noreferrer"},"Abrir YouTube ↗"),mensaje,lista,formulario,importar);
  panel.append(h("header",{},titulo,btn("×",()=>desplegar(false))),visor,aviso,sonido);
  document.body.append(panel);
  posicionarMini(panel);
  $("#playlist").onclick=()=>desplegar(!abierto);
  document.addEventListener("vtt:permisos",pintar);
  inicio();audio();
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&abierto)desplegar(false);});
}
function inicio(){
  mensaje.textContent="";sala=null;actual=null;cola=personal;abierto=false;
  $("#musica-inicio").append(controles);sincronizar();controles.hidden=false;pintar();
}
export function conectarMusica(codigo){
  mensaje.textContent="Conectando con la sala…";sala=codigo;actual=null;cola=[];abierto=false;panel.append(controles);sincronizar();pintar();
  const off=onSnapshot(doc(db,"salas",codigo,"musica","estado"),snap=>{
    if(sala!==codigo)return;
    if(mensaje.textContent.startsWith("Conectando"))mensaje.textContent="";
    const datos=snap.data({serverTimestamps:"estimate"})??{};
    cola=datos.cola??[];
    const anterior=actual;actual=datos.actual??null;
    if(JSON.stringify(anterior)!==JSON.stringify(actual))sincronizar();
    pintar();
  },fallo);
  return ()=>{off();inicio();};
}
