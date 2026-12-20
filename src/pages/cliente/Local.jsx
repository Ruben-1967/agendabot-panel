// Kit para el local (2026-12-20): afiche, cartel de reseñas y tarjetas con QR, listos para imprimir
// en una impresora común (hoja carta u oficio). El QR del sitio lleva a su sitio web; el de reseñas,
// a su link de reseñas de Google (se guarda en Contactos > Reseñas en Google).
// La frase y la línea se recuerdan en este equipo; la foto sale de sus productos o la sube para
// imprimir (no se guarda). Se abre desde Más.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useOutletContext } from 'react-router-dom';
import qrcode from 'qrcode-generator';
import { fetchCatalogo, fetchResenasCliente } from '../../api/client';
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
  { id: 'afiche', nombre: 'Afiche', ayuda: 'Para la entrada, el mesón o la vitrina. Una hoja.', Comp: Afiche, porHoja: 1 },
  { id: 'cartel', nombre: 'Cartel de reseñas', ayuda: 'Para las mesas, la caja o junto a la entrega. Salen 4 por hoja.', Comp: Cartel, porHoja: 4 },
  { id: 'tarjetas', nombre: 'Tarjetas', ayuda: 'Para entregar con cada pedido o venta. Salen 8 por hoja.', Comp: Tarjeta, porHoja: 8 },
];

export default function Local() {
  const { token, clave, resumen } = useOutletContext();
  const llave = `kit-local-${clave}`;
  const guardado = useMemo(() => { try { return JSON.parse(localStorage.getItem(llave)) || {}; } catch { return {}; } }, [llave]);
  const [titular, setTitular] = useState(guardado.titular || TITULAR_INICIAL);
  const [linea, setLinea] = useState(guardado.linea ?? '');
  const [fotos, setFotos] = useState([]);
  const [nFoto, setNFoto] = useState(0);
  const [fotoPropia, setFotoPropia] = useState('');
  const [resenas, setResenas] = useState(undefined);
  const [imprimir, setImprimir] = useState(null);

  useEffect(() => {
    fetchResenasCliente(token, clave).then((r) => setResenas(r.link || null)).catch(() => setResenas(null));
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
  const d = {
    negocio: resumen.negocio,
    linea: linea.trim(),
    titular: titular.trim() || TITULAR_INICIAL,
    sitio,
    resenas,
    foto: fotoPropia || fotos[nFoto % Math.max(1, fotos.length)] || '',
  };

  async function subirFoto(archivo) {
    if (!archivo) return;
    try { setFotoPropia(await achicarImagen(archivo, 1400)); } catch { /* imagen no válida: se ignora */ }
  }

  if (!sitio) {
    return (
      <>
        <h1>Kit para tu local</h1>
        <div className="tarjeta relleno vacio-lista">Tu sitio todavía no tiene dirección. Cuando esté publicado, aquí salen tus piezas con QR.</div>
      </>
    );
  }

  const pieza = imprimir && PIEZAS.find((p) => p.id === imprimir);
  return (
    <div className="kit">
      <h1>Kit para tu local</h1>
      <p className="sub">Imprime y pega. Al escanear, tus clientes llegan a tu sitio o te dejan una reseña en Google.</p>

      <div className="tarjeta relleno" style={{ marginBottom: 14 }}>
        <label className="campo" style={{ marginTop: 0 }}>
          <span>Frase grande del afiche</span>
          <input type="text" value={titular} maxLength={60} onChange={(e) => setTitular(e.target.value)} />
        </label>
        <label className="campo">
          <span>Línea bajo tu nombre (opcional)</span>
          <input type="text" value={linea} maxLength={60} placeholder="Ej.: Bar · Restaurant · Antofagasta" onChange={(e) => setLinea(e.target.value)} />
        </label>
        <span className="kit-etiqueta">Foto del afiche</span>
        <div className="acciones" style={{ marginTop: 6 }}>
          {fotos.length > 1 && <button className="btn borde" onClick={() => { setFotoPropia(''); setNFoto((n) => n + 1); }}>Otra de tus productos</button>}
          <label className="btn borde">Subir una foto<input type="file" accept="image/*" hidden onChange={(e) => subirFoto(e.target.files[0])} /></label>
          {(d.foto) && <button className="btn borde" onClick={() => { setFotoPropia(''); setFotos([]); }}>Sin foto</button>}
        </div>
        <p className="nota">El QR del sitio lleva a {dominio(sitio)}.{' '}
          {resenas === null ? <>Para el QR de reseñas, pon tu link en <Link to="/cliente/contactos">Contactos</Link>.</> : resenas ? 'El de reseñas usa tu link de Google.' : ''}
        </p>
      </div>

      {PIEZAS.map(({ id, nombre, ayuda, Comp }) => (
        <div className="tarjeta relleno" key={id} style={{ marginBottom: 14 }}>
          <h3>{nombre}</h3>
          <p className="nota" style={{ margin: '2px 0 10px' }}>{ayuda}</p>
          <Vista><Comp d={d} /></Vista>
          <button className="btn primario ancho" style={{ marginTop: 10 }} disabled={id === 'cartel' && !resenas} onClick={() => setImprimir(id)}>Imprimir {nombre.toLowerCase()}</button>
        </div>
      ))}
      <p className="nota">Se imprimen en hoja carta u oficio, a color o en blanco y negro.</p>

      {pieza && createPortal(
        <div id="kit-imprimir" className={`kit-hoja n${pieza.porHoja}`} style={{ '--marca': getComputedStyle(document.querySelector('.pc') || document.body).getPropertyValue('--marca') }}>
          {Array.from({ length: pieza.porHoja }, (_, i) => <pieza.Comp key={i} d={d} />)}
        </div>,
        document.body,
      )}
    </div>
  );
}
