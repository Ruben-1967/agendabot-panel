export function estiloEncuadre(aj) {
  if (!aj) return undefined;
  if (aj.c) return { objectFit: 'contain' };
  const pos = `${aj.x}% ${aj.y}%`;
  const estilo = { objectFit: 'cover', objectPosition: pos };
  if (aj.z > 1) {
    const k = 1 - 1 / aj.z;
    estilo.transformOrigin = pos;
    estilo.transform = `scale(${aj.z})`;
    estilo.clipPath = `inset(${aj.y * k}% ${(100 - aj.x) * k}% ${(100 - aj.y) * k}% ${aj.x * k}% round ${10 / aj.z}px)`;
  }
  return estilo;
}
