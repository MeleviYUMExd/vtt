import {clave,destino,moverEnCola,indiceInicial} from "./cola.js";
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
const enCurso=h("div",{class:"en-curso"});
let sonando="", resolviendo="", espera, sesion=0, confirmado="";
const pendiente=()=>actual?.tipo==="lista"&&!actual.videos?.length;
const video=()=>actual?.tipo==="lista"?actual.videos?.[actual.indice]:actual?.id;
const version=()=>actual?.revision??"";
function reiniciar(){
  clearTimeout(espera);
  sesion++;
  listo=false;resolviendo=cargado=sonando=confirmado="";
  player?.destroy?.();player=null;visor.replaceChildren();
}
function sincronizar(forzar=false){
  if(!actual){
    if(player)reiniciar();
    visor.hidden=sonido.hidden=true;titulo.textContent="Playlist";aviso.textContent="";
    desplegar(abierto);return;
  }
  if(resolviendo&&(!pendiente()||resolviendo!==version()))reiniciar();
  if(pendiente()&&sala&&(!admin()||actual.autor!==estado.uid)){
    if(player)reiniciar();
    panel.hidden=false;visor.hidden=sonido.hidden=true;
    titulo.textContent=actual.nombre;aviso.textContent="Esperando las pistas del director de la sala…";
    return;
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
  if(pendiente()){
    if(resolviendo&&!forzar)return;
    if(!resolviendo&&cargado){reiniciar();crearPlayer();return;}
    const rev=resolviendo=version()||"anterior";
    const ciclo=sesion;
    aviso.textContent="Cargando la lista de YouTube…";
    player.cuePlaylist({list:actual.id,listType:"playlist",index:0});
    let intentos=0;
    function consultar(){
      if(ciclo!==sesion||resolviendo!==rev||!pendiente())return;
      const videos=player.getPlaylist?.()?.filter(id=>/^[a-zA-Z0-9_-]{11}$/.test(id));
      if(videos?.length){
        const indice=indiceInicial(actual.indice,videos.length);
        emitir({...actual,videos},indice,0,actual.pausa,version());
      }else if(++intentos<60)espera=setTimeout(consultar,250);
      else aviso.textContent="No se pudo abrir la lista. Prueba una lista pública o usa Solo esta canción.";
    }
    clearTimeout(espera);espera=setTimeout(consultar,250);
    return;
  }
  const tiempo=posicion(), id=video();
  if(cargado!==id||player.getPlayerState?.()===0||forzar&&player.getVideoData?.().video_id!==id){
    cargado=id;sonando="";aviso.textContent="";
    player[actual.pausa?"cueVideoById":"loadVideoById"]({videoId:id,startSeconds:tiempo});
  }else{
    if(forzar||Math.abs(player.getCurrentTime()-tiempo)>1.5)player.seekTo(tiempo,true);
    if(actual.pausa)player.pauseVideo();else player.playVideo();
  }
  audio();
}
function crearPlayer(){
  if(!actual||player)return;
  const ciclo=++sesion;
  const nodo=h("div");visor.replaceChildren(nodo);
  player=new YT.Player(nodo,{width:"100%",height:"210",playerVars:{playsinline:1,origin:location.origin},
    events:{onReady:()=>{if(ciclo===sesion){listo=true;sincronizar();}},
      onAutoplayBlocked:()=>{if(ciclo===sesion)aviso.textContent="Pulsa Escuchar para activar YouTube.";},
      onError:()=>{if(ciclo===sesion)aviso.textContent="YouTube no permite reproducir este enlace aquí. Prueba otro.";},
      onStateChange:e=>{
        if(ciclo!==sesion||!actual||!listo||pendiente())return;
        const info=player.getVideoData?.()??{};
        if(info.video_id&&info.video_id!==video())return;
        if(e.data===1){
          if(actual.pausa){player.pauseVideo();return;}
          aviso.textContent="";sonando=video();
          if(confirmado!==version()){
            confirmado=version();
            if(Math.abs(player.getCurrentTime()-posicion())>1.5)player.seekTo(posicion(),true);
          }
          if(info.title)titulo.textContent=info.title;
          if(actual.tipo==="lista"&&info.title&&admin()&&actual.autor===estado.uid&&actual.titulos?.[actual.indice]!==info.title){
            const rev=version(),nombre=info.title.slice(0,120);
            cambiar(({actual:a})=>a?.revision===rev?{actual:{...a,titulos:{...a.titulos,[a.indice]:nombre}}}:null);
          }
        }
        if(e.data===0&&sonando===video()&&!actual.pausa&&admin()&&(!sala||actual.autor===estado.uid)){
          sonando="";
          siguiente(1,true);
        }
      }}});
}
// Las correcciones locales nunca publican otra selección en la sala.
setInterval(()=>{
  if(!sala||!actual||pendiente()||!listo||actual.pausa)return;
  if(player.getPlayerState?.()===1){
    const id=player.getVideoData?.().video_id;
    if(id&&id!==video()){sincronizar(true);return;}
    if(Math.abs(player.getCurrentTime()-posicion())>1.5)player.seekTo(posicion(),true);
  }
},3000);
// Procesar los controles del mismo navegador en orden, incluso con latencia.
let orden=Promise.resolve(),conexion=0;
function cambiar(fn){
  const turno=conexion;
  orden=orden.then(()=>turno===conexion?guardarCambio(fn):false);
  return orden;
}
async function guardarCambio(fn){
  if(!admin())return false;
  try{
    if(!sala){
      const cambios=fn({cola,actual});
      if(!cambios)return false;
      if(cambios.cola){cola=personal=cambios.cola;guardar("musica",personal);}
      if("actual" in cambios){actual=cambios.actual;if(actual){const ahora=Date.now();actual.fecha={toMillis:()=>ahora};}sincronizar();}
      pintar();return true;
    }
    const codigo=sala,turno=conexion;
    const ref=doc(db,"salas",codigo,"musica","estado");
    await runTransaction(db,async tx=>{
      const datos=(await tx.get(ref)).data()??{cola:[],actual:null};
      if(turno!==conexion||sala!==codigo||!estado.puedeAdministrar)return;
      const cambios=fn(datos);
      if(cambios)tx.set(ref,{...datos,...cambios});
    });
    return true;
  }catch(e){fallo(e);return false;}
}
function emitir(item,indice=0,segundos=0,pausa=false,esperada){
  const revision=crypto.randomUUID();
  return cambiar(datos=>{
    if(esperada!==undefined&&(datos.actual?.revision??"")!==esperada)return null;
    return {actual:item?{...item,autor:estado.uid,indice,segundos,pausa,revision,fecha:serverTimestamp()}:null};
  });
}
function siguiente(delta,automatico=false){
  if(!actual||!admin())return;
  const previa=version(),revision=crypto.randomUUID();
  return cambiar(datos=>{
    const a=datos.actual;
    if(!a||automatico&&((a.revision??"")!==previa||a.pausa))return null;
    const paso=destino(datos.cola??[],a,delta);
    if(!paso)return automatico?{actual:null}:null;
    return {actual:{...paso.item,autor:estado.uid,indice:paso.indice,segundos:0,
      pausa:!!a.pausa,revision,fecha:serverTimestamp()}};
  });
}
function navegar(texto,delta){
  const control=btn(texto,()=>siguiente(delta));
  control.disabled=!destino(cola,actual,delta);
  return control;
}
function filaCola(item,i){
  const activa=actual&&clave(actual)===clave(item);
  const fila=h("div",{class:"pista entrada-cola","aria-current":activa?"true":"false"},
    h("span",{},(activa?"▶ ":"")+(i+1)+". "+(item.tipo==="lista"?"☷ ":"♪ ")+item.nombre));
  if(!admin())return fila;
  const mover=delta=>cambiar(datos=>({cola:moverEnCola(datos.cola,item,delta)}));
  const arriba=btn("↑",()=>mover(-1)),abajo=btn("↓",()=>mover(1));
  arriba.disabled=i===0;abajo.disabled=i===cola.length-1;
  arriba.setAttribute("aria-label","Subir "+item.nombre);
  abajo.setAttribute("aria-label","Bajar "+item.nombre);
  const coincide=x=>x&&clave(x)===clave(item);
  const editar=btn("Renombrar",()=>{
    const nombre=prompt("Título de la canción o lista",item.nombre)?.trim().slice(0,60);
    if(!nombre||nombre===item.nombre)return;
    cambiar(datos=>({cola:datos.cola.map(x=>coincide(x)?{...x,nombre}:x),
      ...(coincide(datos.actual)?{actual:{...datos.actual,nombre}}:{})}));
  });
  const quitar=btn("Quitar",()=>cambiar(datos=>({cola:datos.cola.filter(x=>!coincide(x)),
    ...(coincide(datos.actual)?{actual:null}:{})})));
  fila.append(btn("Reproducir",()=>emitir(item)),h("div",{class:"orden-cola"},arriba,abajo,editar,quitar));
  return fila;
}
function pintarCurso(){
  enCurso.replaceChildren();
  if(!actual)return;
  const n=actual.videos?.length;
  enCurso.append(h("strong",{},(actual.pausa?"En pausa · ":"Ahora suena · ")+(actual.titulos?.[actual.indice]||actual.nombre)));
  if(!n)return;
  const pistas=h("div",{class:"canciones"});
  actual.videos.forEach((id,i)=>{
    const nombre=actual.titulos?.[i]||id;
    pistas.append(h("div",{class:"pista","aria-current":i===actual.indice?"true":"false"},
      h("span",{},(i===actual.indice?"▶ ":"")+(i+1)+". "+nombre),
      admin()?btn("Elegir",()=>emitir(actual,i,0,false,version())):null));
  });
  enCurso.append(h("small",{},actual.nombre+" · Pista "+(actual.indice+1)+" de "+n),pistas);
  pistas.scrollTop=pistas.children[actual.indice]?.offsetTop-pistas.offsetTop||0;
}
function agregar(items){
  return cambiar(({cola})=>({cola:[...new Map([...cola,...items].map(x=>[clave(x),x])).values()]}));
}
const formulario=h("form");
const importar=btn("Compartir mis listas con esta sala",()=>agregar(personal));
function pintar(){
  pintarCurso();
  formulario.hidden=!admin();
  importar.hidden=!sala||!admin()||!personal.length;
  acciones.replaceChildren();
  if(!actual&&admin()&&cola.length)acciones.append(btn("Iniciar cola",()=>emitir(cola[0])));
  if(actual&&admin()&&!pendiente())acciones.append(navegar("Anterior",-1),
    btn(actual.pausa?"Reanudar":"Pausar",()=>emitir(actual,actual.indice,actual.pausa?actual.segundos:listo?player.getCurrentTime():posicion(),!actual.pausa,version())),
    navegar("Siguiente",1),btn("Detener",()=>emitir(null)));
  if(pendiente()&&admin())acciones.append(navegar("Anterior",-1),btn("Reintentar",()=>emitir(actual)),navegar("Siguiente",1),btn("Detener",()=>emitir(null)));
  lista.replaceChildren(...cola.map(filaCola));
  if(sala){
    const paso=pendiente()?null:destino(cola,actual,1);
    const proxima=paso?.item;
    const nombre=proxima?.titulos?.[paso.indice]??(proxima?.videos?
      proxima.nombre+" · Pista "+(paso.indice+1):proxima?.nombre);
    lista.prepend(h("strong",{},"Cola de la sala · "+cola.length),
      h("small",{class:"sigue-cola"},nombre?(actual?"A continuación · ":"Primera en la cola · ")+nombre:
        pendiente()?"Cargando lista…":"Sin canciones pendientes"),
      ...(admin()?[]:[h("small",{},"Solo el Loremaster y el Sub-Loremaster pueden editar la cola.")]));
  }else if(cola.length)lista.prepend(h("strong",{},"Mis canciones y listas"));
  if(sala&&personal.length){
    lista.append(h("strong",{},"Mis listas del menú · privadas"));
    for(const x of personal)lista.append(h("div",{class:"pista"},h("span",{},x.nombre),
      admin()?btn("Reproducir en sala",()=>emitir(x)):null,
      h("a",{target:"_blank",rel:"noopener noreferrer",href:"https://www.youtube.com/"+(x.tipo==="lista"?"playlist?list=":"watch?v=")+encodeURIComponent(x.id)},"YouTube ↗")));
  }
  if(!cola.length&&!personal.length&&admin())lista.append(h("small",{},admin()?"Añade canciones o listas de YouTube.":"Esperando la selección del Loremaster."));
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
      const origen=enlace.value;
      const item=interpretar(origen,modo.value);
      const pista={...item,nombre:nombre.value.trim()||item.id};
      const destino=sala;
      enviar.disabled=true;
      mensaje.textContent="Guardando…";
      if(await agregar([pista]) && destino===sala){
        if(enlace.value===origen)formulario.reset();
        mensaje.textContent="Guardado · "+pista.nombre;
      }
    }catch{mensaje.textContent="Pega un enlace completo de YouTube.";}finally{enviar.disabled=false;}
  };
  sonido.append(btn("Escuchar",()=>{sincronizar(true);}));
  controles.append(acciones,enCurso,h("a",{href:"https://www.youtube.com/",target:"_blank",rel:"noopener noreferrer"},"Abrir YouTube ↗"),mensaje,lista,formulario,importar);
  panel.append(h("header",{},titulo,btn("×",()=>desplegar(false))),visor,aviso,sonido);
  document.body.append(panel);
  posicionarMini(panel);
  $("#playlist").onclick=()=>desplegar(!abierto);
  document.addEventListener("vtt:permisos",pintar);
  inicio();audio();
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&abierto)desplegar(false);});
}
function inicio(){
  conexion++;
  mensaje.textContent="";sala=null;actual=null;cola=personal;abierto=false;
  $("#musica-inicio").append(controles);sincronizar();controles.hidden=false;pintar();
}
export function conectarMusica(codigo){
  conexion++;
  mensaje.textContent="Conectando con la sala…";sala=codigo;actual=null;cola=[];abierto=false;panel.append(controles);sincronizar();pintar();
  const off=onSnapshot(doc(db,"salas",codigo,"musica","estado"),snap=>{
    if(sala!==codigo)return;
    if(mensaje.textContent.startsWith("Conectando"))mensaje.textContent="";
    const datos=snap.data({serverTimestamps:"estimate"})??{};
    cola=datos.cola??[];
    const anterior=actual;actual=datos.actual??null;
    if(anterior?.revision!==actual?.revision || anterior?.fecha?.toMillis?.()!==actual?.fecha?.toMillis?.() || !!anterior!==!!actual)sincronizar();
    pintar();
  },fallo);
  return ()=>{off();inicio();};
}
