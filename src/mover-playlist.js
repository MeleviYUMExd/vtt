// Reservar sitio en la columna sin cambiar de padre el iframe de YouTube.
export function posicionarMini(panel){
  const mapa=document.querySelector("#mapa"), lateral=document.querySelector(".lateral");
  const mesa=document.querySelector("#lista-mesa").closest("section");
  const sitio=document.createElement("section");
  sitio.className="panel sitio-playlist";
  sitio.hidden=true;
  sitio.innerHTML="<h2>Playlist</h2><div></div>";
  mesa.after(sitio);
  const hueco=sitio.lastElementChild;
  let fijo=false,punto=null,moviendo=false,dx=0,dy=0;
  const limitar=(n,a,b)=>Math.max(a,Math.min(n,b));
  const visible=()=>!panel.hidden&&panel.classList.contains("mini")&&!!lateral.closest("#vista-juego").getClientRects().length;
  function colocar(){
    const activo=visible(), r=mapa.getBoundingClientRect();
    const anclado=activo&&fijo&&!moviendo&&lateral.clientWidth>0;
    sitio.hidden=!anclado;
    panel.style.cssText="";
    if(!activo)return;
    panel.style.bottom="auto";
    if(anclado){
      const l=lateral.getBoundingClientRect();
      panel.style.width=hueco.clientWidth+"px";
      hueco.style.height=panel.offsetHeight+"px";
      const b=hueco.getBoundingClientRect();
      Object.assign(panel.style,{left:b.left+"px",top:b.top+"px",
        clipPath:"inset("+Math.max(0,l.top-b.top)+"px 0 "+Math.max(0,b.bottom-Math.min(innerHeight,l.bottom))+"px 0)"});
      return;
    }
    if(!r.width){panel.style.cssText="";return;}
    panel.style.maxWidth=r.width+"px";
    panel.style.maxHeight=Math.min(r.height,innerHeight)+"px";
    const x=limitar(punto?.x??r.left+10,r.left,Math.min(innerWidth,r.right)-panel.offsetWidth);
    const y=limitar(punto?.y??r.bottom-panel.offsetHeight-10,r.top,r.bottom-panel.offsetHeight);
    panel.style.left=x+"px";panel.style.top=y+"px";
  }
  function terminar(anclar){
    moviendo=false;
    panel.classList.remove("moviendo");
    lateral.classList.remove("destino-lista");
    if(anclar!==undefined)fijo=anclar;
    colocar();
    if(fijo&&!sitio.hidden)lateral.scrollTop=lateral.scrollHeight;
  }
  const destino=e=>{
    const b=lateral.getBoundingClientRect();
    return b.width>0&&e.clientX>=b.left&&e.clientX<=b.right&&e.clientY>=b.top&&e.clientY<=b.bottom;
  };
  panel.addEventListener("dblclick",e=>{
    if(!visible()||e.target.closest("button,input,iframe,select,a"))return;
    const b=panel.getBoundingClientRect();
    dx=e.clientX-b.left;dy=e.clientY-b.top;
    moviendo=true;panel.classList.add("moviendo");
    colocar();
  });
  window.addEventListener("pointermove",e=>{
    if(!moviendo)return;
    punto={x:e.clientX-dx,y:e.clientY-dy};
    lateral.classList.toggle("destino-lista",destino(e));
    colocar();
  },true);
  window.addEventListener("pointerdown",e=>{
    if(!moviendo)return;
    e.preventDefault();e.stopImmediatePropagation();
    const bloquear=click=>{click.preventDefault();click.stopImmediatePropagation();};
    window.addEventListener("click",bloquear,{capture:true,once:true});
    window.addEventListener("pointerup",()=>setTimeout(()=>window.removeEventListener("click",bloquear,true),0),{once:true,capture:true});
    punto={x:e.clientX-dx,y:e.clientY-dy};
    terminar(destino(e));
  },true);
  window.addEventListener("keydown",e=>{if(moviendo&&e.key==="Escape")terminar();});
  lateral.addEventListener("scroll",()=>{if(fijo)colocar();});
  window.addEventListener("resize",colocar);
  window.addEventListener("scroll",colocar);
  const observer=new ResizeObserver(colocar);
  for(const el of [mapa,panel,lateral,...lateral.children])observer.observe(el);
  new MutationObserver(()=>{if(!visible()&&moviendo)terminar();else colocar();})
    .observe(panel,{attributes:true,attributeFilter:["hidden","class"]});
}
