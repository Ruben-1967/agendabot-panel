// Reseñas y QR (2026-12-20): una sola sección con el link de reseñas de Google (y el pedido
// automático por correo) y las piezas para imprimir con QR: afiche, cartel de reseñas (4 por hoja)
// y tarjetas (8 por hoja), en hoja carta u oficio. El QR del sitio lleva a su sitio web; el de
// reseñas, a su link de Google. La frase y la línea se recuerdan en este equipo; la foto sale de sus
// productos o la sube para imprimir (no se guarda). Se abre desde Más. Pedir la reseña a un cliente
// se hace en su contacto (Contactos).
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useOutletContext } from 'react-router-dom';
import qrcode from 'qrcode-generator';
import { fetchCatalogo, fetchResenasCliente, guardarResenasCliente } from '../../api/client';
import { achicarImagen } from './comun';

const TITULAR_INICIAL = 'Escanea y conoce lo que tenemos para ti';

/** SVG del QR (escalable) para un texto. */
function svgQr(texto) {
  qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
  const q = qrcode(0, 'M');
  q.addData(String(texto || ''));
  q.make();
  return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
}

function Qr({ texto }) {
  const html = useMemo(() => svgQr(texto), [texto]);
  // El SVG lo genera la librería a partir del link: no trae HTML de afuera.
  return <div className="kit-qr" dangerouslySetInnerHTML={{ __html: html }} />;
}

const Estrellas = () => <div className="kit-est" aria-hidden="true">★★★★★</div>;
const dominio = (url) => String(url || '').replace(/^https?:\/\//, '').replace(/\/$/, '');

function Afiche({ d }) {
  return (
    <div className="kit-pieza kit-afiche">
      <div className="kit-banda"><h2>{d.negocio}</h2>{d.linea && <p>{d.linea}</p>}</div>
      {d.foto && <img src={d.foto} alt="" />}
      <h3>{d.titular}</h3>
      <div className="kit-qrs">
        <div className="kit-q1"><Qr texto={d.sitio} /><b>Escanea con tu cámara</b></div>
        {d.resenas && <div className="kit-q2"><Qr texto={d.resenas} /><Estrellas /><b>¿Te gustó? Déjanos tu reseña</b></div>}
      </div>
      <div className="kit-pie">{dominio(d.sitio)}</div>
    </div>
  );
}

function Cartel({ d }) {
  return (
    <div className="kit-pieza kit-cartel">
      <Estrellas />
      <h3>¿Te gustó?</h3>
      <p>Déjanos tu reseña en Google</p>
      {d.resenas ? <Qr texto={d.resenas} /> : <p className="kit-falta">Pon tu link de reseñas en Contactos</p>}
      <div className="kit-pie">Gracias por preferir {d.negocio}</div>
    </div>
  );
}

function Tarjeta({ d }) {
  return (
    <div className="kit-pieza kit-tarjeta">
      <div className="kit-tx"><h3>{d.negocio}</h3>{d.linea && <p>{d.linea}</p>}<div className="kit-pie">{dominio(d.sitio)}</div></div>
      <div className="kit-tq"><Qr texto={d.sitio} /><small>Visítanos</small></div>
    </div>
  );
}

// Vista previa achicada de una pieza en milímetros reales.
function Vista({ children }) {
  const marco = useRef(null);
  const [escala, setEscala] = useState({ k: 0.3, alto: 120 });
  useEffect(() => {
    const el = marco.current;
    if (!el) return undefined;
    const medir = () => {
      const pieza = el.querySelector('.kit-pieza');
      if (!pieza || !pieza.offsetWidth) return;
      const k = Math.min(1, el.clientWidth / pieza.offsetWidth);
      setEscala({ k, alto: Math.ceil(pieza.offsetHeight * k) });
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="kit-vista" ref={marco} style={{ height: escala.alto }}>
      <div className="kit-escala" style={{ transform: `scale(${escala.k})` }}>{children}</div>
    </div>
  );
}

const PIEZAS = [
  { id: 'afiche', nombre: 'Afiche', ayuda: 'Una hoja', Comp: Afiche, porHoja: 1 },
  { id: 'cartel', nombre: 'Cartel', ayuda: '4 por hoja', Comp: Cartel, porHoja: 4 },
  { id: 'tarjetas', nombre: 'Tarjetas', ayuda: '8 por hoja', Comp: Tarjeta, porHoja: 8 },
];

function ConfigResenas({ config, token, clave, avisar, onCambio }) {
  const [link, setLink] = useState(config.link || '');
  const [mensaje, setMensaje] = useState(config.mensaje || '');
  const [verMensaje, setVerMensaje] = useState(false);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  async function guardar(cambios) {
    setGuardando(true);
    setError('');
    try {
      const r = await guardarResenasCliente(token, clave, cambios);
      onCambio({ ...config, ...r });
      avisar(r.aviso || 'Guardado');
    } catch (e) {
      setError(e.message || 'No se pudo guardar.');
    } finally {
      setGuardando(false);
    }
  }
  const linkCambio = link.trim() !== (config.link || '');
  const msjCambio = mensaje.trim() !== (config.mensaje || '');
  return (
    <div className="tarjeta relleno" style={{ marginBottom: 14 }}>
      <label className="campo" style={{ marginTop: 0 }}>
        <span>Tu link de reseñas de Google</span>
        <input type="url" value={link} maxLength={300} placeholder="https://g.page/r/..." onChange={(e) => setLink(e.target.value)} />
      </label>
      {linkCambio && <button className="btn primario ancho" disabled={guardando} onClick={() => guardar({ link: link.trim() })}>Guardar link</button>}
      {config.link && (
        <label className="interruptor" style={{ margin: '12px 0 0' }}>
          <span>Pedirla sola por correo al día siguiente de una venta</span>
          <input type="checkbox" checked={!!config.autoCorreo} disabled={guardando} onChange={(e) => guardar({ autoCorreo: e.target.checked })} />
        </label>
      )}
      {config.link && (verMensaje ? (
        <>
          <label className="campo">
            <span>Mensaje ({'{nombre}'} y {'{link}'} se completan solos)</span>
            <textarea value={mensaje} maxLength={500} rows={4} onChange={(e) => setMensaje(e.target.value)} />
          </label>
          {msjCambio && <button className="btn primario ancho" disabled={guardando} onClick={() => guardar({ mensaje: mensaje.trim() })}>Guardar mensaje</button>}
        </>
      ) : <button className="kit-enlace" onClick={() => setVerMensaje(true)}>Cambiar el mensaje</button>)}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

export default function Local() {
  const { token, clave, resumen, avisar } = useOutletContext();
  const llave = `kit-local-${clave}`;
  const guardado = useMemo(() => { try { return JSON.parse(localStorage.getItem(llave)) || {}; } catch { return {}; } }, [llave]);
  const [titular, setTitular] = useState(guardado.titular || TITULAR_INICIAL);
  const [linea, setLinea] = useState(guardado.linea ?? '');
  const [fotos, setFotos] = useState([]);
  const [nFoto, setNFoto] = useState(0);
  const [fotoPropia, setFotoPropia] = useState('');
  const [sinFoto, setSinFoto] = useState(false);
  const [config, setConfig] = useState(undefined);
  const [pieza, setPieza] = useState('afiche');
  const [editar, setEditar] = useState(false);
  const [imprimir, setImprimir] = useState(null);

  useEffect(() => {
    fetchResenasCliente(token, clave).then(setConfig).catch(() => setConfig(null));
    fetchCatalogo(token, clave)
      .then((r) => setFotos((r.catalogo?.productos || []).filter((p) => p.visible !== false && /^https:\/\//.test(p.img || '')).map((p) => p.img)))
      .catch(() => setFotos([]));
  }, [token, clave]);

  useEffect(() => {
    try { localStorage.setItem(llave, JSON.stringify({ titular, linea })); } catch { /* sin espacio: no importa */ }
  }, [llave, titular, linea]);

  // Imprime solo la hoja elegida: se arma fuera del panel y se oculta el resto mientras dura.
  useEffect(() => {
    if (!imprimir) return undefined;
    document.body.classList.add('kit-imprimiendo');
    const fin = () => { document.body.classList.remove('kit-imprimiendo'); setImprimir(null); };
    window.addEventListener('afterprint', fin);
    const t = setTimeout(() => window.print(), 300); // deja cargar la foto
    return () => { clearTimeout(t); window.removeEventListener('afterprint', fin); document.body.classList.remove('kit-imprimiendo'); };
  }, [imprimir]);

  const sitio = resumen.sitioWeb;
  const resenas = config?.link || null;
  const d = {
    negocio: resumen.negocio,
    linea: linea.trim(),
    titular: titular.trim() || TITULAR_INICIAL,
    sitio,
    resenas,
    foto: sinFoto ? '' : (fotoPropia || fotos[nFoto % Math.max(1, fotos.length)] || ''),
  };

  async function subirFoto(archivo) {
    if (!archivo) return;
    try { setFotoPropia(await achicarImagen(archivo, 1400)); setSinFoto(false); } catch { /* imagen no válida: se ignora */ }
  }

  const elegida = PIEZAS.find((p) => p.id === pieza);
  const enImpresion = imprimir && PIEZAS.find((p) => p.id === imprimir);
  const sinLinkCartel = pieza === 'cartel' && !resenas;
  return (
    <div className="kit">
      <h1>Reseñas y QR</h1>
      <p className="sub">{config?.link ? `Pediste ${config.pedidasMes || 0} ${config.pedidasMes === 1 ? 'reseña' : 'reseñas'} este mes.` : 'Consigue reseñas en Google y clientes en tu local.'}</p>

      {config === null && <div className="tarjeta relleno vacio-lista">Las reseñas se están activando. Vuelve a intentarlo en unos minutos.</div>}
      {config && <ConfigResenas config={config} token={token} clave={clave} avisar={avisar} onCambio={setConfig} />}

      {sitio && (
        <div className="tarjeta relleno">
          <div className="segmento" role="tablist">
            {PIEZAS.map((p) => (
              <button key={p.id} className={pieza === p.id ? 'activo' : ''} onClick={() => setPieza(p.id)}>{p.nombre}</button>
            ))}
          </div>
          <div style={{ marginTop: 12 }}><Vista key={pieza}><elegida.Comp d={d} /></Vista></div>
          <button className="btn primario ancho" style={{ marginTop: 12 }} disabled={sinLinkCartel} onClick={() => setImprimir(pieza)}>
            {sinLinkCartel ? 'Pon tu link de reseñas para imprimirlo' : `Imprimir (${elegida.ayuda})`}
          </button>
          {pieza !== 'cartel' && (editar ? (
            <>
              {pieza === 'afiche' && (
                <label className="campo">
                  <span>Frase</span>
                  <input type="text" value={titular} maxLength={60} onChange={(e) => setTitular(e.target.value)} />
                </label>
              )}
              <label className="campo">
                <span>Línea bajo tu nombre</span>
                <input type="text" value={linea} maxLength={60} placeholder="Ej.: Bar · Restaurant · Antofagasta" onChange={(e) => setLinea(e.target.value)} />
              </label>
              {pieza === 'afiche' && (
                <div className="acciones" style={{ marginTop: 10 }}>
                  {fotos.length > 1 && <button className="btn borde" onClick={() => { setFotoPropia(''); setSinFoto(false); setNFoto((n) => n + 1); }}>Otra foto</button>}
                  <label className="btn borde">Subir foto<input type="file" accept="image/*" hidden onChange={(e) => subirFoto(e.target.files[0])} /></label>
                  {d.foto && <button className="btn borde" onClick={() => setSinFoto(true)}>Sin foto</button>}
                </div>
              )}
            </>
          ) : <button className="kit-enlace" onClick={() => setEditar(true)}>Cambiar textos{pieza === 'afiche' ? ' o foto' : ''}</button>)}
        </div>
      )}

      {enImpresion && createPortal(
        <div id="kit-imprimir" className={`kit-hoja n${enImpresion.porHoja}`} style={{ '--marca': getComputedStyle(document.querySelector('.pc') || document.body).getPropertyValue('--marca') }}>
          {Array.from({ length: enImpresion.porHoja }, (_, i) => <enImpresion.Comp key={i} d={d} />)}
        </div>,
        document.body,
      )}
    </div>
  );
}
