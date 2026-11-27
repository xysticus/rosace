// Un tableau dans l'adresse de la page : JSON compressé (deflate) puis encodé en base64 « url ».

async function flux(octets, transformation) {
  return new Uint8Array(await new Response(new Blob([octets]).stream().pipeThrough(transformation)).arrayBuffer());
}

export async function encode(objet) {
  const octets = await flux(new TextEncoder().encode(JSON.stringify(objet)), new CompressionStream('deflate-raw'));
  let bin = '';
  for (const o of octets) bin += String.fromCharCode(o);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function decode(texte) {
  const bin = atob(texte.replace(/-/g, '+').replace(/_/g, '/'));
  const octets = Uint8Array.from(bin, c => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(await flux(octets, new DecompressionStream('deflate-raw'))));
}
