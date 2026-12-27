export function interpretar(texto,modo="auto"){
  const u=new URL(texto.trim());
  const host=u.hostname.replace(/^(www|music|m)\./,"");
  if(!["https:","http:"].includes(u.protocol)||!["youtu.be","youtube.com","youtube-nocookie.com"].includes(host))throw Error("Usa un enlace de YouTube.");
  const partes=u.pathname.split("/");
  const v=host==="youtu.be"?partes[1]:["embed","shorts","live"].includes(partes[1])?partes[2]:u.searchParams.get("v");
  const lista=u.searchParams.get("list");
  if(lista&&modo!=="video"&&/^[\w-]{2,160}$/.test(lista))return {tipo:"lista",id:lista};
  if(v&&/^[\w-]{11}$/.test(v))return {tipo:"video",id:v};
  throw Error("Revisa el enlace de la canción o lista.");
}
