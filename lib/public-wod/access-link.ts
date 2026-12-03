export function parsePublicAccessLink(value: string) {
  const text=value.trim();
  if(/^[A-Za-z0-9_-]{43}$/.test(text)) return {action:"restore" as const,key:text};
  let url:URL;
  try {url=new URL(text);} catch {throw new Error("Pega tu enlace personal completo, el que copiaste desde Mi perfil.");}
  if(url.origin!=="https://app.fisiofitteam.com" || url.pathname!=="/adaptador-wod") throw new Error("Usa el enlace personal del adaptador de FisioFit.");
  const fragment=new URLSearchParams(url.hash.slice(1));
  const key=fragment.get("acceso") || fragment.get("recuperar");
  if(!key || !/^[A-Za-z0-9_-]{43}$/.test(key)) throw new Error("Este no es un enlace personal de acceso. El enlace de la comunidad sirve para crear y activar un perfil.");
  return {action:fragment.has("acceso")?"restore" as const:"redeem" as const,key};
}
