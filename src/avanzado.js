import { limiteVariantes } from "./compendio-logica.js";
import {sectores,claveVariante,pesoValido} from "./ruleta-logica.js";
import {misFondos,recordarFondo} from "./preferencias.js";
import {h,traducirError} from "./utils.js";
import {estado} from "./state.js";
import {CATEGORIAS,entradasDe,crearEntrada,borrarEntrada,actualizarEntrada} from "./compendio.js";
import {limite,extrasFicha,modificarExtras} from "./atributos.js";
import {camposRaza,camposAtributos} from "./razas-ui.js";
import {camposVinculos} from "./vinculos-ui.js";
import {STATS,ETIQUETAS} from "./razas.js";
import {db,doc,runTransaction} from "./firebase.js";
import {elegirArchivo,subirImagen,PARA_FONDO} from "./upload.js";
import {cambiarFondo} from "./rooms.js";

const boton=(t,fn)=>h("button",{type:"button",class:"btn chico",onclick:fn},t);
function ventana(titulo,personal=false){
  const d=h("dialog",{class:"archivos panel gestion","aria-label":titulo});
  const aviso=h("p",{role:"status"});
  const cerrar=()=>d.close();
  const salir=()=>{if(!d.querySelector(".pendiente")||confirm("¿Descartar cambios pendientes?")) cerrar();};
  d.oncancel=e=>{e.preventDefault();salir();};
  d.append(h("header",{},h("h2",{},titulo),boton("Cerrar",salir)),aviso);
  const eventos=["vtt:salir","vtt:permisos"];
  eventos.forEach(k=>document.addEventListener(k,cerrar));
  d.onclose=()=>{eventos.forEach(k=>document.removeEventListener(k,cerrar));d.remove();};
  document.body.append(d);d.showModal();
  const codigo=estado.codigo;
  function tarea(fn){
    return async()=>{
      if(d.inert||!d.open||(!personal&&!estado.puedeAdministrar)||codigo!==estado.codigo)return;
      d.inert=true;aviso.textContent="Procesando…";
      try{await fn();aviso.textContent="Guardado.";}
      catch(e){aviso.textContent=traducirError(e);}
      finally{d.inert=false;}
    };
  }
  return {d,aviso,tarea,codigo};
}

export function editorAvanzado(){
  if(!estado.puedeAdministrar)return;
  const {d,aviso,tarea,codigo}=ventana("Editor avanzado");
  const grupos={...CATEGORIAS,subrazas:"Subrazas",variantes:"Subhabilidades",stats:"Estadísticas"};
  const filtro=h("select",{"aria-label":"Categoría"},Object.entries(grupos).map(([k,v])=>new Option(v,k)));
  const buscar=h("input",{type:"search",placeholder:"Buscar por nombre"});
  const tabla=h("table"),cuerpo=h("tbody");
  let tipo="razas",categoria,stats,subs,orden=0,dir=1;
  const alta=boton("+ Añadir",()=>{buscar.value="";filtrar();fila({nombre:"",categoria},true);});
  d.append(h("div",{class:"fila"},filtro,buscar,alta,boton("Editar probabilidades",editarProbabilidades),boton("Actualizar",()=>cargar(filtro.value))),
    h("div",{class:"rejilla"},tabla),h("small",{},"Guarda cada fila marcada. Las variantes y evoluciones se escriben una por línea."));
  function filtrar(){
    for(const tr of cuerpo.rows)tr.hidden=!tr.cells[0].querySelector("input").value.toLowerCase().includes(buscar.value.toLowerCase());
  }
  function ordenar(i){
    const valor=r=>r.cells[i].querySelector("input,textarea,select")?.value??r.cells[i].innerText;
    const filas=Array.from(cuerpo.rows).sort((a,b)=>dir*valor(a).localeCompare(valor(b),"es",{numeric:true}));
    cuerpo.append(...filas);
  }
  function cargar(nuevo){
    if(d.querySelector(".pendiente")&&!confirm("¿Descartar cambios pendientes?")){filtro.value=tipo;return;}
    tipo=nuevo;categoria=({subrazas:"razas",variantes:"habilidades"})[tipo]??tipo;
    stats=tipo==="stats";subs=tipo!==categoria;alta.hidden=stats||subs;
    orden=0;dir=1;buscar.value="";aviso.textContent="";
    const cols=stats?["Personaje",...ETIQUETAS,"Vida actual","Magia actual","Estadísticas nuevas"]:subs?
      [CATEGORIAS[categoria],grupos[tipo]]:["Nombre","Descripción",...(categoria==="razas"?["Reglas"]:categoria==="habilidades"?["Evoluciones","Estadísticas"]:[])];
    tabla.replaceChildren(h("thead",{},h("tr",{},cols.map((c,i)=>h("th",{},boton(c+" ↕",()=>{dir=orden===i?-dir:1;orden=i;ordenar(i);}))),h("th",{},"Acciones"))),cuerpo);
    cuerpo.replaceChildren();
    const lista=stats?estado.personajes:entradasDe(categoria);
    lista.forEach(e=>fila(e,false));
    if(!lista.length)aviso.textContent=subs?"Primero crea una entrada en "+CATEGORIAS[categoria]+".":stats?"Crea primero un personaje.":"Sin registros. Pulsa + Añadir.";
  }
  function fila(e,nueva){
    const tr=h("tr"),celda=x=>tr.append(h("td",{},x));
    const nombre=h("input",{value:e.nombre,maxlength:40,readonly:stats||subs,"aria-label":"Nombre"});
    celda(nombre);
    let leer=()=>({}),leerExtras=()=>({});
    const marcar=()=>{tr.classList.add("pendiente");aviso.textContent="Cambios pendientes";};
    tr.oninput=tr.onchange=marcar;
    if(stats){
      const campos=[...STATS,"vidaActual","magiaActual"];
      const controles=campos.map((k,i)=>{
        const input=h("input",{type:"number",required:true,min:0,max:limite(e,k.replace("Actual","")),value:i<4?e.stats[k]:e[k],"aria-label":k});
        celda(input);return input;
      });
      const extras=extrasFicha(e).map(x=>({...x,input:h("input",{type:"number",required:true,min:0,max:x.max,value:x.valor,"aria-label":x.nombre})}));
      celda(h("div",{},extras.length?extras.map(x=>h("label",{},x.nombre+" · "+x.origen+" (máx. "+x.max+")",x.input)):"—"));
      leerExtras=()=>Object.fromEntries(extras.map(x=>[x.clave,x.input.valueAsNumber]));
      leer=()=>Object.fromEntries(campos.map((k,i)=>{
        if(!controles[i].checkValidity()) throw Error("Revisa el rango de "+k);
        return [i<4?"stats."+k:k,controles[i].valueAsNumber];
      }));
    }else if(subs){
      const area=h("textarea",{rows:4,"aria-label":grupos[tipo]},(e.subOpciones??[]).join("\n"));
      const cuenta=h("small");
      area.oninput=()=>{cuenta.textContent=area.value.split("\n").filter(x=>x.trim()).length+" / "+limiteVariantes(categoria);};
      area.oninput();
      celda(h("div",{},area,cuenta));
      leer=()=>({subOpciones:lista(area,limiteVariantes(categoria))});
    }else{
      const desc=h("textarea",{maxlength:300,rows:2,"aria-label":"Descripción"},e.descripcion??"");celda(desc);
      let extra=()=>({});
      if(categoria==="razas"){
        const r=camposRaza(e,entradasDe("habilidades"));
        celda(h("details",{},h("summary",{},"Bono, límites y estadísticas nuevas"),r.vista));
        extra=()=>({reglas:r.leer()});
      }
      if(categoria==="habilidades"){
        const niveles=h("textarea",{rows:3,"aria-label":"Evoluciones"},(e.niveles??[]).join("\n"));celda(niveles);
        const v=camposVinculos(e,marcar),a=camposAtributos(e.atributos);celda(h("div",{},a.vista,v.vista));
        extra=()=>({niveles:lista(niveles,10),estadisticas:v.leer(),atributos:a.leer()});
      }
      leer=()=>({nombre:nombre.value,descripcion:desc.value,...extra()});
    }
    const guardar=boton("Guardar",tarea(async()=>{
      const valores=leer();
      if(stats){
        const ref=doc(db,"salas",codigo,"personajes",e.id);
        const extras=leerExtras();
        const cambios=await runTransaction(db,async tx=>{
          const actual=(await tx.get(ref)).data();
          if(!actual||Object.keys(valores).some(k=>k.includes(".")?actual.stats[k.slice(6)]!==e.stats[k.slice(6)]:actual[k]!==e[k]))throw Error("Ficha modificada. Actualiza la tabla.");
          if(JSON.stringify(extrasFicha(actual))!==JSON.stringify(extrasFicha(e)))throw Error("Las estadísticas cambiaron. Actualiza la tabla.");
          const cambios=modificarExtras(actual,extras);
          tx.update(ref,{...valores,...cambios});
          return cambios;
        });
        e={...e,...cambios,stats:Object.fromEntries(STATS.map(k=>[k,valores["stats."+k]])),vidaActual:valores.vidaActual,magiaActual:valores.magiaActual};
      }else{
        if(subs&&e.subOpciones?.some(s=>!valores.subOpciones.includes(s))&&!confirm("¿Sustituir o quitar las variantes anteriores?"))return;
        const datos={...e,...valores};
        if(nueva)datos.id=await crearEntrada(codigo,datos,estado.uid);
        else await actualizarEntrada(codigo,e.id,datos,e);
        e=entradasDe(categoria).find(x=>x.id===datos.id)??datos;
        nueva=false;nombre.value=e.nombre;
      }
      tr.classList.remove("pendiente");
    }));
    const borrar=boton("Borrar",tarea(async()=>{
      if(!confirm("¿Borrar "+(e.nombre||"esta fila")+"?"))return;
      if(!nueva){
        await borrarEntrada(codigo,e.id,e);
      }
      tr.remove();
    }));
    celda(h("div",{class:"fila"},guardar,stats||subs?null:borrar));
    if(nueva){cuerpo.prepend(tr);marcar();nombre.focus();}else cuerpo.append(tr);
  }
  function lista(area,max){
    const a=area.value.split("\n").map(s=>s.trim()).filter(Boolean);
    if(a.length>max||a.some(s=>s.length>40)||new Set(a.map(s=>s.toLowerCase())).size!==a.length)throw Error("Usa hasta "+max+" líneas distintas de 40 caracteres.");
    return a;
  }
  filtro.onchange=()=>cargar(filtro.value);buscar.oninput=filtrar;cargar(tipo);
}

export function fondos(compartido=false,mapa=false){
  if(mapa&&!estado.puedeAdministrar)return;
  compartido=compartido===true && estado.puedeAdministrar;
  const {d,tarea,codigo}=ventana(mapa?"Mapa de la sala":compartido?"Fondos de la sala":"Mis fondos",!compartido);
  d.append(h("small",{},mapa?"Todos en esta sala verán el mismo mapa, posición y tamaño.":compartido?"Para todos en esta sala. Las preferencias personales tienen prioridad.":"Solo para ti en todas las salas de este navegador. Restablecer muestra el fondo de la sala."));
  if(!mapa&&estado.puedeAdministrar)d.append(boton(compartido?"Mis fondos":"Editar fondos compartidos",()=>{d.close();fondos(!compartido);}));

  d.classList.add("fondos");
  for(const [campo,titulo] of [["paisajeUrl","Paisaje · cielo y pasto"],["fondoGeneral","Interfaz y panel Datos"],["fondoUrl","Mapa sobre el paisaje"]]){
    if((campo==="fondoUrl")!==mapa)continue;
    const anterior=mapa?misFondos():null;
    const valor=(compartido?estado.configSala:misFondos())?.[campo]??"";
    const url=h("input",{type:"url",placeholder:"https://…",value:valor,"aria-label":"URL de "+titulo});
    const imagen=h("img",{alt:"Vista previa",hidden:!valor,...(valor?{src:valor}:{})});
    async function aplicar(texto,rect=null){
      const ruta=texto.trim();
      if(ruta){
        if(!/^https:\/\//i.test(ruta)||ruta.length>500)throw Error("Usa una URL HTTPS válida de hasta 500 caracteres.");
        const prueba=new Image();prueba.src=ruta;
        try{await prueba.decode();}catch{throw Error("La imagen no se pudo abrir.");}
      }
      if(!d.open||estado.codigo!==codigo||(compartido&&!estado.puedeAdministrar))return;
      if(!compartido)recordarFondo(campo,ruta);
      else await cambiarFondo(codigo,ruta,campo==="paisajeUrl"?campo:campo==="fondoGeneral",rect);
      url.value=ruta;imagen.hidden=!ruta;if(ruta)imagen.src=ruta;else imagen.removeAttribute("src");
    }
    const subir=boton("Subir imagen",tarea(async()=>{
      const f=await elegirArchivo();
      if(f)await aplicar(await subirImagen(f,PARA_FONDO));
    }));
    subir.classList.add("primario");
    d.append(h("section",{},h("h3",{},titulo),
      campo==="fondoUrl"?h("small",{},"Doble clic en el mapa para moverlo. Arrastra una esquina para cambiar el tamaño. Esc para terminar."):null,
      h("div",{class:"fila"},subir,boton(mapa?"Quitar mapa":"Restablecer",tarea(()=>aplicar("")))),
      anterior?.fondoUrl?boton("Compartir mi mapa anterior",tarea(()=>aplicar(anterior.fondoUrl,anterior.fondoRect))):null,
      !compartido && estado.configSala?.[campo] ? boton("Usar el de esta sala en todas",tarea(()=>aplicar(estado.configSala[campo]))) : null,
      imagen,h("details",{},h("summary",{},"Usar enlace"),url,
        boton("Aplicar URL",tarea(()=>{if(!url.value.trim())throw Error("Escribe una URL.");return aplicar(url.value);})))));
  }
}

function editarProbabilidades(){
  const {d,aviso,tarea,codigo}=ventana("Editar probabilidades");
  const grupos=new Map();
  for(const cat of ["razas","habilidades"]){
    const lista=entradasDe(cat);
    grupos.set(cat,{titulo:CATEGORIAS[cat],opciones:lista});
    for(const e of lista){
      if(!e.subOpciones?.length)continue;
      grupos.set("sub_"+e.id,{
        titulo:(cat==="razas"?"Subrazas de ":"Subhabilidades de ")+e.nombre,
        opciones:e.subOpciones.map(nombre=>({nombre,id:claveVariante(nombre)}))
      });
    }
  }
  grupos.set("cantidad",{titulo:"Cantidad de habilidades",opciones:["1","2","3"].map(id=>({nombre:id,id}))});
  const selector=h("select",{"aria-label":"Ruleta"},Array.from(grupos,([k,g])=>new Option(g.titulo,k)));
  const cuerpo=h("tbody"), resumen=h("p",{"aria-live":"polite"});
  let grupo,filas;
  const guardar=boton("Guardar probabilidades",tarea(async()=>{
    const valores=Object.fromEntries(filas.map(f=>[f.id,f.input.valueAsNumber]));
    const ref=doc(db,"salas",codigo);
    await runTransaction(db,async tx=>{
      const sala=await tx.get(ref);
      const tablas={...sala.data().config.probabilidades};
      if(Object.values(valores).every(v=>v===1))delete tablas[grupo];
      else tablas[grupo]=valores;
      tx.update(ref,{"config.probabilidades":tablas});
    });
    cuerpo.classList.remove("pendiente");
  }));
  function calcular(cambio=true){
    if(cambio){cuerpo.classList.add("pendiente");aviso.textContent="";}
    const pesos=filas.map(f=>f.input.valueAsNumber);
    const total=pesos.reduce((a,b)=>a+b,0);
    guardar.disabled=!pesos.every(pesoValido)||!(total>0);
    const arcos=sectores(pesos.length,pesos);
    filas.forEach((f,i)=>{
      const p=guardar.disabled?0:arcos[i].ancho*100;
      f.barra.value=p;
      f.texto.textContent=guardar.disabled?"—":p>0&&p<0.01?"<0,01 %":p.toLocaleString("es-PE",{maximumFractionDigits:2})+" %";
    });
    resumen.textContent=!filas.length?"Añade opciones en Datos.":guardar.disabled?
      "Usa valores de 0 a 1 000 000 y deja al menos uno positivo.":
      "Total de pesos: "+Number(total.toFixed(6))+" · Se reparten proporcionalmente hasta el 100 %.";
  }
  function cargar(){
    if(cuerpo.classList.contains("pendiente")&&!confirm("¿Descartar cambios pendientes?")){selector.value=grupo;return;}
    grupo=selector.value;
    cuerpo.classList.remove("pendiente");
    cuerpo.replaceChildren();
    aviso.textContent="";
    const pesos=estado.configSala?.probabilidades?.[grupo]??{};
    filas=grupos.get(grupo).opciones.map(({id,nombre})=>{
      const input=h("input",{type:"number",min:0,max:1000000,step:"any",value:pesos[id]??1,"aria-label":"Peso de "+nombre,oninput:()=>calcular()});
      const barra=h("progress",{max:100,"aria-hidden":"true"}), texto=h("span");
      cuerpo.append(h("tr",{},h("td",{},nombre),h("td",{},input),h("td",{},barra," ",texto)));
      return {id,input,barra,texto};
    });
    calcular(false);
  }
  selector.onchange=cargar;
  const igualar=boton("Igualar",()=>{for(const f of filas)f.input.value=1;calcular();});
  d.append(selector,h("small",{},"Un peso de 0 excluye la opción. Las opciones nuevas empiezan con 1."),
    h("div",{class:"rejilla"},h("table",{},h("thead",{},h("tr",{},["Opción","Peso","Probabilidad real"].map(t=>h("th",{},t)))),cuerpo)),
    resumen,h("div",{class:"fila"},igualar,guardar));
  cargar();
}
