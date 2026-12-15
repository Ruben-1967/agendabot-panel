// "Más" del panel de clientes: instalar como app, cambiar de sitio (si el negocio tiene más de
// uno), ir al panel de gestión, cerrar sesión y lo que viene.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { CLAVE_ULTIMO_PANEL } from './ClienteLayout';

const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

export default function Mas() {
  const { resumen, setClave } = useOutletContext();
  const { cerrarSesion } = useAuth();
  const navigate = useNavigate();
  const [instalador, setInstalador] = useState(null);
  const [verPasos, setVerPasos] = useState(false);

  useEffect(() => {
    const guardar = (e) => { e.preventDefault(); setInstalador(e); };
    window.addEventListener('beforeinstallprompt', guardar);
    return () => window.removeEventListener('beforeinstallprompt', guardar);
  }, []);

  async function instalar() {
    if (instalador) {
      instalador.prompt();
      await instalador.userChoice.catch(() => null);
      setInstalador(null);
    } else {
      setVerPasos(true);
    }
  }

  function salir() {
    localStorage.removeItem(CLAVE_ULTIMO_PANEL);
    cerrarSesion();
    navigate('/login', { replace: true });
  }

  const proximas = [
    { ico: '🖼️', nombre: 'Mi sitio', texto: 'Cambiar textos y fotos de tu sitio' },
    { ico: '🛍️', nombre: 'Catálogo', texto: 'Tus productos con precio y stock' },
    ...(resumen.secciones.agenda ? [{ ico: '📅', nombre: 'Agenda', texto: 'Las horas que agenda tu asistente' }] : []),
  ];

  return (
    <>
      <h1>Más</h1>
      <p className="sub">{resumen.negocio}</p>

      <div className="tarjeta instalar solo-navegador">
        <img className="icono-app" src="/icon-192.png" alt="" />
        <div className="txt"><b>Instala el panel en tu celular</b>Ábrelo como una app, sin buscar el enlace.</div>
        <button className="btn primario chico" onClick={instalar}>Instalar</button>
      </div>
      {verPasos && (
        <div className="tarjeta relleno solo-navegador" style={{ marginBottom: 14 }}>
          {esIOS() ? (
            <>
              <div className="paso-num"><span>1</span>Abre esta página en Safari.</div>
              <div className="paso-num"><span>2</span>Toca el botón Compartir (el cuadrado con la flecha hacia arriba).</div>
              <div className="paso-num"><span>3</span>Elige “Agregar a inicio”.</div>
            </>
          ) : (
            <>
              <div className="paso-num"><span>1</span>Abre esta página en Chrome.</div>
              <div className="paso-num"><span>2</span>Toca el menú ⋮ arriba a la derecha.</div>
              <div className="paso-num"><span>3</span>Elige “Instalar aplicación” o “Agregar a la pantalla principal”.</div>
            </>
          )}
        </div>
      )}

      {resumen.asistentes.length > 1 && (
        <div className="tarjeta relleno" style={{ marginBottom: 14 }}>
          <label className="campo" style={{ margin: 0 }}>
            <span>Sitio que estás viendo</span>
            <select value={resumen.asistente.clave} onChange={(e) => setClave(e.target.value)}>
              {resumen.asistentes.map((a) => <option key={a.clave} value={a.clave}>{a.nombreNegocio || a.titulo}</option>)}
            </select>
          </label>
        </div>
      )}

      <div className="tarjeta relleno menu-mas">
        <Link to="/admin">
          <span className="miniatura">⚙️</span>
          <span>Panel de gestión<small>Información del negocio, WhatsApp y más ajustes</small></span>
        </Link>
        <button onClick={salir}>
          <span className="miniatura">🚪</span>
          <span>Cerrar sesión</span>
        </button>
      </div>

      <h2>Muy pronto</h2>
      <div className="tarjeta relleno menu-mas">
        {proximas.map((p) => (
          <div key={p.nombre} style={{ display: 'flex', gap: 14, alignItems: 'center', padding: '14px 4px', borderBottom: '1px solid var(--borde)' }}>
            <span className="miniatura">{p.ico}</span>
            <span>{p.nombre}<small>{p.texto}</small></span>
          </div>
        ))}
      </div>
    </>
  );
}
