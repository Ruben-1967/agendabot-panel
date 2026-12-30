// "Más" del panel de clientes: instalar como app, cambiar de sitio (si el negocio tiene más de
// uno), visitas a tu sitio (23-dic), reseñas y QR (20-dic) y cerrar sesión.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { CLAVE_ULTIMO_PANEL } from './ClienteLayout';
import { fetchNumerosWhatsApp } from '../../api/client';

const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

export default function Mas() {
  const { resumen, setClave, token } = useOutletContext();
  const { cerrarSesion } = useAuth();
  const navigate = useNavigate();
  const [instalador, setInstalador] = useState(null);
  const [verPasos, setVerPasos] = useState(false);
  const [conWhatsApp, setConWhatsApp] = useState(false);

  // La lista de números excluidos solo aplica a quien tiene su WhatsApp conectado.
  useEffect(() => {
    fetchNumerosWhatsApp(token).then((r) => setConWhatsApp(r.numeros.length > 0)).catch(() => null);
  }, [token]);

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
        <Link to="/cliente/visitas">
          <span className="miniatura">📊</span>
          <span>Visitas a tu sitio<small>Cuántas personas entran, qué miran y de dónde llegan</small></span>
        </Link>
        <Link to="/cliente/local">
          <span className="miniatura">⭐</span>
          <span>Reseñas y QR<small>Reseñas en Google y piezas con QR para tu local</small></span>
        </Link>
        {conWhatsApp && (
          <Link to="/cliente/excluidos">
            <span className="miniatura">🔕</span>
            <span>Números que no contesta<small>Familiares o amigos que atiendes tú</small></span>
          </Link>
        )}
        <button onClick={salir}>
          <span className="miniatura">🚪</span>
          <span>Cerrar sesión</span>
        </button>
      </div>

    </>
  );
}
