import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { fetchHorasBox, marcarHoraBox } from '../../api/client';
import './HorasBox.css';

// Horas de los boxes (2026-12-29): el administrador del centro toca una hora para tacharla
// (tomada) o liberarla. La app del centro (<slug>_app.html en muestras) lee estas horas y
// las muestra ocupadas. Sin asistente ni agenda completa.
const DIAS = 7;
const sumar = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const fecha = (iso, o) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('es-CL', { timeZone: 'UTC', ...o });
const diaDe = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay();
const dos = (n) => String(n).padStart(2, '0');

export default function HorasBox() {
  const { token } = useAuth();
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const [box, setBox] = useState('');
  const [desde, setDesde] = useState('');
  const [guardando, setGuardando] = useState('');

  const cargar = useCallback(() => fetchHorasBox(token).then((d) => {
    setDatos(d);
    setDesde((x) => x || d.hoy);
    setBox((x) => x || d.centros[0]?.boxes[0]?.id || '');
  }).catch((e) => setError(e.message)), [token]);

  useEffect(() => { cargar(); }, [cargar]);

  if (!datos) return <p>{error || 'Cargando…'}</p>;
  const centro = datos.centros[0];
  const dias = Array.from({ length: DIAS }, (_, i) => sumar(desde, i)).filter((d) => d <= centro.hasta);
  const horas = [];
  for (const d of dias) {
    const r = centro.horario[diaDe(d)];
    if (r) for (let h = r[0]; h <= r[1]; h++) if (!horas.includes(h)) horas.push(h);
  }
  horas.sort((a, b) => a - b);
  const abierta = (d, h) => { const r = centro.horario[diaDe(d)]; return Boolean(r) && h >= r[0] && h <= r[1]; };
  const tomada = (d, h) => centro.tomadas.some((t) => t.box === box && t.f === d && t.h === h);
  const delBox = centro.tomadas.filter((t) => t.box === box && dias.includes(t.f)).length;

  async function tocar(d, h) {
    const k = `${d}|${h}`;
    if (guardando) return;
    setError('');
    setGuardando(k);
    try {
      const vista = await marcarHoraBox(token, { clave: centro.clave, box, fecha: d, hora: h, tomada: !tomada(d, h) });
      setDatos((x) => ({ ...x, centros: x.centros.map((c) => (c.clave === vista.clave ? vista : c)) }));
    } catch (e) {
      setError(e.message);
    } finally {
      setGuardando('');
    }
  }

  return (
    <div className="horas-box">
      <h1>Horas de los boxes</h1>
      <p className="horas-box-ayuda">Toca una hora para tacharla cuando la confirmes a un profesional. Tu app la muestra ocupada al instante. Tócala de nuevo para liberarla.</p>
      {error && <p className="horas-box-error">{error}</p>}
      <div className="horas-box-boxes">
        {centro.boxes.map((b) => (
          <button key={b.id} type="button" className={b.id === box ? 'on' : ''} onClick={() => setBox(b.id)}>{b.nombre}</button>
        ))}
      </div>
      <div className="horas-box-barra">
        <button type="button" className="secundario" disabled={desde <= datos.hoy} onClick={() => setDesde(desde <= sumar(datos.hoy, DIAS) ? datos.hoy : sumar(desde, -DIAS))}>← Semana anterior</button>
        <strong>{fecha(dias[0], { day: 'numeric', month: 'long' })} al {fecha(dias[dias.length - 1], { day: 'numeric', month: 'long' })}</strong>
        <button type="button" className="secundario" disabled={sumar(desde, DIAS) > centro.hasta} onClick={() => setDesde(sumar(desde, DIAS))}>Semana siguiente →</button>
        <span className="horas-box-cuenta">{delBox} {delBox === 1 ? 'hora tomada' : 'horas tomadas'} esta semana</span>
      </div>
      <div className="horas-box-tabla">
        <table>
          <thead>
            <tr><th />{dias.map((d) => <th key={d}>{fecha(d, { weekday: 'short' })}<br />{fecha(d, { day: 'numeric', month: 'short' })}</th>)}</tr>
          </thead>
          <tbody>
            {horas.map((h) => (
              <tr key={h}>
                <th>{dos(h)}:00</th>
                {dias.map((d) => {
                  if (!abierta(d, h)) return <td key={d} className="cerrada" />;
                  const t = tomada(d, h);
                  return (
                    <td key={d}>
                      <button type="button" className={t ? 'tomada' : 'libre'} disabled={guardando === `${d}|${h}`} onClick={() => tocar(d, h)} aria-label={`${fecha(d, { weekday: 'long', day: 'numeric' })} ${dos(h)}:00 ${t ? 'tomada' : 'libre'}`}>
                        {t ? 'Tomada' : 'Libre'}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="horas-box-ayuda">Bloques de 55 minutos. Las solicitudes de los profesionales te llegan por WhatsApp como pendientes de confirmación.</p>
    </div>
  );
}
