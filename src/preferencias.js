export function misFondos(){
  try{return JSON.parse(localStorage.getItem("dado:fondos"))||{};}catch{return {};}
}
export function recordarFondo(campo,valor){
  const fondos=misFondos();
  if(campo==="fondoUrl" && valor!==fondos.fondoUrl)delete fondos.fondoRect;
  if(valor)fondos[campo]=valor;else delete fondos[campo];
  localStorage.setItem("dado:fondos",JSON.stringify(fondos));
  document.dispatchEvent(new Event("vtt:fondos"));
}
export function fondosVisibles(config={}){
  const propios=misFondos();
  // Los mapas locales de versiones anteriores solo se usan al compartirlos expresamente.
  const visibles={...config};
  for(const campo of ["paisajeUrl","fondoGeneral"])if(propios[campo])visibles[campo]=propios[campo];
  return visibles;
}
