// Panel de clientes (2026-12-15): el panel del sitio web de cada negocio, pensado para el
// celular (se instala como app). Diseño del prototipo aprobado por Ruben. Cada negocio entra
// con su usuario y ve solo lo suyo; las secciones dependen de lo que tiene contratado.
import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { fetchResumenCliente } from '../../api/client';
import { ICONOS } from './comun';
import './panelCliente.css';

export const CLAVE_ULTIMO_PANEL = 'agendabot_ultimo_panel';
const CLAVE_ASISTENTE = 'agendabot_cliente_clave';

const SECCIONES = [
  { id: 'productos', ruta: '/cliente', nombre: 'Productos', fin: true },
  { id: 'contactos', ruta: '/cliente/contactos', nombre: 'Contactos' },
  { id: 'asistente', ruta: '/cliente/asistente', nombre: 'Asistente' },
  { id: 'promociones', ruta: '/cliente/promociones', nombre: 'Promociones' },
];

function colorValido(c) {
  return /^#[0-9a-fA-F]{6}$/.test(c || '') ? c : '#1D4ED8';
}

export default function ClienteLayout() {
  const { token, usuario, cerrarSesion } = useAuth();
  const location = useLocation();
  const [clave, setClaveEstado] = useState(() => localStorage.getItem(CLAVE_ASISTENTE) || '');
  const [resumen, setResumen] = useState(null);
  const [error, setError] = useState(null);
  const [aviso, setAviso] = useState('');

  // Quien entra aquí vuelve aquí la próxima vez que abra el panel (o la app instalada).
  useEffect(() => { localStorage.setItem(CLAVE_ULTIMO_PANEL, 'cliente'); }, []);

  const recargar = useCallback(() => {
    if (!token) return Promise.resolve();
    return fetchResumenCliente(token, clave)
      .then((r) => { setResumen(r); setError(null); })
      .catch((e) => setError(e));
  }, [token, clave]);
  useEffect(() => { recargar(); }, [recargar]);

  function setClave(nueva) {
    localStorage.setItem(CLAVE_ASISTENTE, nueva);
    setResumen(null);
    setClaveEstado(nueva);
  }

  const temporizador = useRef(null);
  const avisar = useCallback((texto) => {
    setAviso(texto);
    window.clearTimeout(temporizador.current);
    temporizador.current = window.setTimeout(() => setAviso(''), 2600);
  }, []);

  const color = colorValido(resumen?.asistente?.color);
  const negocio = resumen?.negocio || '';
  const iniciales = negocio.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '·';
  const seccionActual = SECCIONES.find((s) => (s.fin ? location.pathname === s.ruta : location.pathname.startsWith(s.ruta)))
    || (location.pathname.startsWith('/cliente/visitas') ? { nombre: 'Visitas' } : location.pathname.startsWith('/cliente/mas') || location.pathname.startsWith('/cliente/local') ? { nombre: 'Más' } : SECCIONES[0]);
  const globos = {
    contactos: resumen?.pendientes?.contactosNuevos || 0,
    asistente: resumen?.pendientes?.preguntasSinResponder || 0,
  };
  const logo = resumen?.logoUrl ? <img src={resumen.logoUrl} alt="" /> : iniciales;

  if (error && !resumen) {
    return (
      <div className="pc" style={{ '--marca': color }}>
        <div className="contenido">
          <div className="tarjeta relleno" style={{ marginTop: 40 }}>
            <h1>Panel de tu sitio</h1>
            <p className="sub" style={{ marginTop: 8 }}>
              {error.codigo === 'SIN_ASISTENTE'
                ? 'Tu negocio todavía no tiene un sitio con asistente. Cuando lo tenga, aquí verás tus contactos y lo que te preguntan.'
                : error.message || 'No se pudo cargar el panel. Intenta de nuevo.'}
            </p>
            {usuario?.email && <p className="sub" style={{ marginTop: 8 }}>Entraste con {usuario.email}</p>}
            <div className="acciones">
              {error.codigo !== 'SIN_ASISTENTE' && <button className="btn primario" onClick={recargar}>Reintentar</button>}
              <button className="btn secundario" onClick={cerrarSesion}>Entrar con otro correo</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pc" style={{ '--marca': color }}>
      <div className="app">
        <aside className="lateral" aria-label="Menú del panel">
          <div className="marca-lat"><div className="logo">{logo}</div><b>{negocio}<span>Panel de tu sitio</span></b></div>
          <nav>
            {SECCIONES.map((s) => (
              <NavLink key={s.id} to={s.ruta} end={s.fin} className={({ isActive }) => `item${isActive ? ' activo' : ''}`}>
                {ICONOS[s.id]}{s.nombre}
                {globos[s.id] > 0 && <span className="cuenta">{globos[s.id]}</span>}
              </NavLink>
            ))}
            <NavLink to="/cliente/mas" className={({ isActive }) => `item${isActive ? ' activo' : ''}`}>{ICONOS.mas}Más</NavLink>
          </nav>
          <div className="pie-lat">¿Dudas? Escríbele a Multidigital por WhatsApp.</div>
        </aside>

        <main className="principal">
          <header className="cabecera">
            <div className="logo">{logo}</div>
            <div className="cab-texto"><b>{seccionActual.nombre}</b><span>{negocio}</span></div>
            {resumen?.sitioWeb && /^https:\/\//.test(resumen.sitioWeb) && (
              <a className="btn-ver-sitio" href={resumen.sitioWeb} target="_blank" rel="noopener noreferrer">Ver mi sitio ↗</a>
            )}
          </header>
          <div className="contenido">
            {!resumen ? <div className="cargando">Cargando…</div> : (
              <Outlet context={{ token, clave: resumen.asistente.clave, resumen, recargar, avisar, setClave }} />
            )}
          </div>
        </main>
      </div>

      <nav className="nav-inferior" aria-label="Menú">
        {SECCIONES.map((s) => (
          <NavLink key={s.id} to={s.ruta} end={s.fin} className={({ isActive }) => (isActive ? 'activo' : '')}>
            {ICONOS[s.id]}{s.id === 'promociones' ? 'Promos' : s.nombre}
            {globos[s.id] > 0 && <span className="globo">{globos[s.id]}</span>}
          </NavLink>
        ))}
        <NavLink to="/cliente/mas" className={({ isActive }) => (isActive ? 'activo' : '')}>{ICONOS.mas}Más</NavLink>
      </nav>

      {aviso && <div className="aviso" role="status">{aviso}</div>}
    </div>
  );
}
