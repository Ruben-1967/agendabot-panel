import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { fetchReservasNoche } from '../../api/client';
import { resumenReservas, sumarDias } from './resumenReservas';
import './Dashboard.css';

// Dashboard de los negocios con reservas por noche (Visita Quillón, 2026-12-30): el de citas
// quedaba entero en cero. Usa los mismos datos del calendario de "Reservas".
const hoyChile = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date());
const corta = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('es-CL', { timeZone: 'UTC', day: 'numeric', month: 'short' });

export default function DashboardReservas() {
  const { token, usuario } = useAuth();
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const cargar = () => fetchReservasNoche(token).then(setDatos).catch((e) => setError(e.message));
    cargar();
    const intervalo = setInterval(cargar, 30_000);
    return () => clearInterval(intervalo);
  }, [token]);

  if (!datos) return <p>{error || 'Cargando…'}</p>;

  const hoy = hoyChile();
  const r = resumenReservas(datos, hoy);
  const tarjetas = [
    ['Ocupados esta noche', `${r.ocupadosHoy} de ${r.total}`, `${r.total - r.ocupadosHoy} libres`],
    ['Llegan hoy', r.llegadasHoy, `${r.salidasHoy} salida(s) hoy`],
    ['Falta el abono', r.pendientes, 'reservas por confirmar'],
    ['Llegadas próximos 7 días', r.proximas.length, `hasta el ${corta(sumarDias(hoy, 6))}`],
  ];

  return (
    <div className="dashboard-container">
      <div className="dashboard-header">
        <h1>Hola, {usuario?.empresaNombre || 'equipo'}</h1>
        <p className="dashboard-header-sub">Hoy · {corta(hoy)}</p>
      </div>

      <div className="dashboard-grid">
        {tarjetas.map(([titulo, valor, detalle]) => (
          <div className="metric-card filled" key={titulo}>
            <span className="metric-label">{titulo}</span>
            <span className="metric-value">{valor}</span>
            <span className="metric-description">{detalle}</span>
          </div>
        ))}
      </div>

      <div className="dashboard-main">
        <div className="agenda-section">
          <div className="agenda-header">
            <h2>Próximas llegadas</h2>
            <a href="/admin/reservas">ver calendario →</a>
          </div>
          <div className="agenda-list">
            {r.proximas.length ? r.proximas.map((x) => (
              <div key={x.id} className="agenda-item">
                <div className="agenda-hora">{corta(x.llegada)}</div>
                <div className="agenda-detalle">
                  <div className="agenda-nombre">{x.nombre}</div>
                  <div className="agenda-servicio">{x.tipo} N° {x.numero} · {x.noches} noche(s) · {x.personas} persona(s)</div>
                </div>
                <div className="agenda-badge">{x.estado === 'CONFIRMADA' ? 'Confirmada' : 'Falta abono'}</div>
              </div>
            )) : (
              <div className="agenda-vacia"><p>No hay llegadas en los próximos 7 días.</p></div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
