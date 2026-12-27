export function misFondos(){
  try{return JSON.parse(localStorage.getItem("dado:fondos"))||{};}catch{return {};}
}
export function recordarFondo(campo,url){
  const fondos=misFondos();
  if(url)fondos[campo]=url;else delete fondos[campo];
  localStorage.setItem("dado:fondos",JSON.stringify(fondos));
  document.dispatchEvent(new Event("vtt:fondos"));
}
export function fondosVisibles(config={}){
  const propios=misFondos();
  return {...config,...propios,fondoRect:propios.fondoUrl?null:config.fondoRect};
}
