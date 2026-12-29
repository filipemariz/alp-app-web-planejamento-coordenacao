/** Código de 11 caracteres de um vídeo do YouTube */
export const CODIGO_VIDEO = /^[\w-]{11}$/;
const SITES = ['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com'];

/** Tira o código de um link do YouTube (normal, curto, shorts, ao vivo ou incorporado). null = não é um vídeo. */
export function codigoVideo(link: string): string | null {
  const t = link.trim();
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`); } catch { return null; }
  const site = u.hostname.toLowerCase().replace(/^www\./, '');
  const partes = u.pathname.split('/').filter(Boolean);
  const id = site === 'youtu.be' ? partes[0]
    : !SITES.includes(site) ? undefined
    : partes[0] === 'watch' ? u.searchParams.get('v')
    : ['shorts', 'live', 'embed'].includes(partes[0]) ? partes[1] : undefined;
  return id && CODIGO_VIDEO.test(id) ? id : null;
}
export const linkVideo = (id: string) => `https://youtu.be/${id}`;
