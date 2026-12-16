// Encuadre de imágenes sin modificar el original: posición, acercamiento o imagen completa.
import { useRef, useState } from 'react';
import { estiloEncuadre } from './estiloEncuadre';

export function Imagen({ src, aj, ...resto }) {
  return <img src={src} style={estiloEncuadre(aj)} {...resto} />;
}

export function Ajustar({ src, actual, onListo, onCancelar }) {
  const [a, setA] = useState(actual || { x: 50, y: 50, z: 1, c: false });
  const img = useRef(null);
  const inicio = useRef(null);

  function mover(e) {
    const i = inicio.current;
    const im = img.current;
    if (!i || a.c || !im?.naturalWidth) return;
    const marco = e.currentTarget;
    const f = Math.max(marco.clientWidth / im.naturalWidth, marco.clientHeight / im.naturalHeight);
    const sobraX = im.naturalWidth * f * a.z - marco.clientWidth;
    const sobraY = im.naturalHeight * f * a.z - marco.clientHeight;
    const limite = (v) => Math.min(100, Math.max(0, v));
    setA({
      ...a,
      x: sobraX > 1 ? limite(i.x - ((e.clientX - i.px) / sobraX) * 100) : a.x,
      y: sobraY > 1 ? limite(i.y - ((e.clientY - i.py) / sobraY) * 100) : a.y,
    });
  }

  return (
    <div className="cat-modal">
      <div role="dialog" aria-label="Ajustar imagen">
        <b>Ajustar imagen</b>
        <p className="cat-ayuda">Arrástrala con el dedo y usa la barra para acercar.</p>
        <div className="cat-marco" onPointerMove={mover}
          onPointerDown={(e) => { inicio.current = { px: e.clientX, py: e.clientY, x: a.x, y: a.y }; e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerUp={() => { inicio.current = null; }} onPointerCancel={() => { inicio.current = null; }}>
          <img ref={img} src={src} alt="" style={estiloEncuadre(a)} />
        </div>
        <input type="range" min="1" max="3" step="0.05" value={a.z} aria-label="Acercar" onChange={(e) => setA({ ...a, z: Number(e.target.value), c: false })} />
        <label className="cat-check"><input type="checkbox" checked={a.c} onChange={(e) => setA({ ...a, c: e.target.checked })} />Mostrar la imagen completa</label>
        <div className="acciones">
          <button className="btn borde" onClick={onCancelar}>Cancelar</button>
          <button className="btn primario" onClick={() => onListo(a)}>Listo</button>
        </div>
      </div>
    </div>
  );
}
