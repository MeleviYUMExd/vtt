import { h } from "./utils.js";
import { STATS, ETIQUETAS, validarAtributos } from "./atributos.js";
import { reglasRaza } from "./razas.js";

const numero=(nombre,value,min=0)=>h("input",{type:"number",min,step:1,value,"aria-label":nombre});
export function camposAtributos(datos={},racial=false){
  const {limites,extras}=validarAtributos(datos);
  const vista=h("fieldset",{class:"reglas-raza atributos"},h("legend",{},"Límites y estadísticas nuevas"));
  const topes=STATS.map((k,i)=>{
    const input=numero("Máximo de "+ETIQUETAS[i],limites[k]??"",1);
    input.placeholder=racial?"15":"Heredado";
    return h("label",{},ETIQUETAS[i],input);
  });
  vista.append(h("small",{},racial?"Máximos de la raza. En blanco se usa 15.":"Un máximo en blanco hereda el de la raza. Si hay varios, manda la primera habilidad que lo defina."),
    h("div",{class:"par-reglas"},topes));
  const lista=h("div");
  const agregar=h("button",{type:"button",class:"btn chico",onclick:()=>fila({})},"+ Nueva estadística");
  function actualizar(){
    agregar.disabled=lista.children.length>=3;
    agregar.textContent="+ Nueva estadística ("+lista.children.length+"/3)";
    vista.dispatchEvent(new Event("input",{bubbles:true}));
  }
  function fila({nombre="",valor=0,max=15}){
    const row=h("div",{class:"extra-stat"},
      h("label",{},"Nombre",h("input",{maxlength:30,value:nombre,placeholder:"Ingenio",required:true})),
      h("label",{},"Inicial",numero("Inicial",valor)),h("label",{},"Máximo",numero("Máximo",max,1)),
      h("button",{type:"button",class:"btn chico","aria-label":"Quitar estadística nueva",onclick:()=>{row.remove();actualizar();}},"×"));
    lista.append(row);actualizar();
  }
  extras.forEach(fila);
  vista.append(lista,agregar);
  function leer(){
    const limites={};
    topes.forEach((label,i)=>{
      const input=label.querySelector("input");
      if(input.validity.badInput)throw Error("Revisa el límite de "+ETIQUETAS[i]);
      if(input.value!=="")limites[STATS[i]]=input.valueAsNumber;
    });
    return validarAtributos({limites,extras:Array.from(lista.children,row=>{
      const [n,v,m]=row.querySelectorAll("input");
      return {nombre:n.value,valor:v.valueAsNumber,max:m.valueAsNumber};
    })});
  }
  return {vista,leer};
}

export function camposRaza(entrada){
  const r=reglasRaza(entrada?.reglas);
  const activo=h("input",{type:"checkbox",checked:r.aplicarBono});
  const stat=h("select",{"aria-label":"Estadística base"},STATS.map((k,i)=>new Option(ETIQUETAS[i],k,false,r.estadistica===k)));
  const bono=numero("Valor del bono",r.bono,Number.MIN_SAFE_INTEGER);
  activo.onchange=()=>{stat.disabled=bono.disabled=!activo.checked;};
  activo.onchange();
  const atributos=camposAtributos({extras:r.atributos?.extras,limites:{...r.atributos?.limites,...(r.aplicarVida?{vida:r.vidaMax}:{})}},true);
  const vista=h("div",{},h("fieldset",{class:"reglas-raza"},h("label",{class:"activar-regla"},activo,"Bono racial"),
    h("div",{class:"par-reglas"},stat,bono)),atributos.vista);
  function leer(){
    const datos=atributos.leer();
    const vidaMax=datos.limites.vida;
    delete datos.limites.vida;
    return reglasRaza({estadistica:stat.value,bono:activo.checked?bono.valueAsNumber:0,aplicarBono:activo.checked,
      aplicarVida:vidaMax!=null,vidaMax:vidaMax??15,atributos:datos});
  }
  return {vista,leer};
}
