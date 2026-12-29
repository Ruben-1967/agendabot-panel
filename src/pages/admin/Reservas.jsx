import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { fetchReservasNoche, crearReservaNoche, cambiarReservaNoche } from '../../api/client';
import './Reservas.css';

const DIAS_VISIBLES = 14;
const hoyChile = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date());

function sumar(iso, n) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const fecha = (iso, opciones) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('es-CL', { timeZone: 'UTC', ...opciones });
const corta = (iso) => fecha(iso, { day: 'numeric', month: 'short' });

export default function Reservas() {
  const { token } = useAuth();
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const [desde, setDesde] = useState(hoyChile);
  const [elegida, setElegida] = useState(null); // reserva abierta
  const [nueva, setNueva] = useState(null); // formulario de reserva anotada a mano
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(() => fetchReservasNoche(token).then(setDatos).catch((e) => setError(e.message)), [token]);

  useEffect(() => {
    cargar();
    // Las reservas del bot aparecen solas sin recargar la página.
    const intervalo = setInterval(cargar, 30_000);
    return () => clearInterval(intervalo);
  }, [cargar]);

  async function ejecutar(accion) {
    setError('');
    setGuardando(true);
    try {
      await accion();
      await cargar();
      setElegida(null);
      setNueva(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setGuardando(false);
    }
  }

  if (!datos) return <p>{error || 'Cargando…'}</p>;

  const dias = Array.from({ length: DIAS_VISIBLES }, (_, i) => sumar(desde, i));
  // numeros (29-dic): los números propios del negocio (Visita Quillón: 1 al 16); sin ellos, 1..cantidad.
  const filas = datos.cabanas.flatMap((c) => (c.numeros?.length ? c.numeros : Array.from({ length: c.cantidad }, (_, i) => i + 1))
    .map((numero) => ({ tipo: c.nombre, numero })));
  const reservaEn = (fila, dia) => datos.reservas.find((r) => r.tipo === fila.tipo && r.numero === fila.numero
    && r.llegada <= dia && dia < sumar(r.llegada, r.noches));
  const pendientes = datos.reservas.filter((r) => r.estado === 'PENDIENTE');

  return (
    <div className="reservas">
      <h1>Reservas</h1>
      <p className="reservas-ayuda">
        Toca un día libre para anotar una reserva, o una ocupada para ver el detalle.
      </p>
      {error && <p className="reservas-error">{error}</p>}

      <div className="reservas-barra">
        <button type="button" onClick={() => setDesde(sumar(desde, -7))}>‹ Semana anterior</button>
        <input type="date" value={desde} onChange={(e) => e.target.value && setDesde(e.target.value)} />
        <button type="button" onClick={() => setDesde(sumar(desde, 7))}>Semana siguiente ›</button>
        <span className="reservas-leyenda"><i className="pendiente" /> Falta abono <i className="confirmada" /> Confirmada</span>
      </div>

      {elegida && (
        <div className="reservas-ficha">
          <strong>{elegida.nombre}</strong>
          <span>{elegida.tipo} N° {elegida.numero} · {corta(elegida.llegada)} al {corta(sumar(elegida.llegada, elegida.noches))} · {elegida.noches} noche(s) · {elegida.personas} persona(s)</span>
          {elegida.telefono && <span>Teléfono: {elegida.telefono}</span>}
          <span>{elegida.estado === 'CONFIRMADA' ? 'Confirmada' : 'Falta el abono'}</span>
          <div>
            {elegida.estado === 'PENDIENTE' && (
              <button type="button" disabled={guardando} onClick={() => ejecutar(() => cambiarReservaNoche(token, elegida.id, 'CONFIRMADA'))}>Abono recibido</button>
            )}
            <button type="button" className="secundario" disabled={guardando} onClick={() => {
              if (window.confirm(`¿Cancelar la reserva de ${elegida.nombre}?`)) ejecutar(() => cambiarReservaNoche(token, elegida.id, 'CANCELADA'));
            }}>Cancelar reserva</button>
            <button type="button" className="secundario" onClick={() => setElegida(null)}>Cerrar</button>
          </div>
        </div>
      )}

      {nueva && (
        <form className="reservas-ficha" onSubmit={(e) => { e.preventDefault(); ejecutar(() => crearReservaNoche(token, nueva)); }}>
          <strong>Nueva reserva: {nueva.tipo} N° {nueva.numero}, llega el {corta(nueva.llegada)}</strong>
          <label>Nombre <input required value={nueva.nombre} onChange={(e) => setNueva({ ...nueva, nombre: e.target.value })} /></label>
          <label>Noches <input type="number" min="1" max="30" required value={nueva.noches} onChange={(e) => setNueva({ ...nueva, noches: e.target.value })} /></label>
          <label>Personas <input type="number" min="1" max="20" required value={nueva.personas} onChange={(e) => setNueva({ ...nueva, personas: e.target.value })} /></label>
          <label>Teléfono (opcional) <input value={nueva.telefono} onChange={(e) => setNueva({ ...nueva, telefono: e.target.value })} /></label>
          <div>
            <button type="submit" disabled={guardando}>Guardar</button>
            <button type="button" className="secundario" onClick={() => setNueva(null)}>Cerrar</button>
          </div>
        </form>
      )}

      <div className="reservas-tabla">
        <table>
          <thead>
            <tr>
              <th>Cabaña</th>
              {dias.map((d) => <th key={d}>{fecha(d, { weekday: 'short' })}<br />{corta(d)}</th>)}
            </tr>
          </thead>
          <tbody>
            {filas.map((fila) => (
              <tr key={`${fila.tipo}-${fila.numero}`}>
                <th>{fila.tipo} · N° {fila.numero}</th>
                {dias.map((d) => {
                  const r = reservaEn(fila, d);
                  return (
                    <td key={d}>
                      <button
                        type="button"
                        className={r ? r.estado.toLowerCase() : 'libre'}
                        aria-label={`${fila.tipo} ${fila.numero}, ${corta(d)}: ${r ? r.nombre : 'libre'}`}
                        onClick={() => {
                          setNueva(r ? null : { ...fila, llegada: d, noches: 2, personas: 2, nombre: '', telefono: '' });
                          setElegida(r || null);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                      >
                        {r ? r.nombre.split(' ')[0] : ''}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Esperando abono ({pendientes.length})</h2>
      {pendientes.length === 0 ? <p className="reservas-ayuda">No hay reservas pendientes.</p> : (
        <ul className="reservas-pendientes">
          {pendientes.map((r) => (
            <li key={r.id}>
              <button type="button" className="secundario" onClick={() => { setDesde(r.llegada); setElegida(r); setNueva(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                {r.nombre} · {r.tipo} N° {r.numero} · llega el {corta(r.llegada)} · {r.noches} noche(s)
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
