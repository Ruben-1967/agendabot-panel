// Promociones del panel de clientes: la ventana emergente que el asistente muestra en el sitio.
// Se ve la activa y vigente más reciente; si ninguna lo está, la ventana no aparece.
import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { fetchPromociones, crearPromocion, actualizarPromocion, eliminarPromocion } from '../../api/client';
import { Hoja, ErrorSeccion, fechaCorta, diaInput, achicarImagen } from './comun';

function vigencia(p) {
  const ahora = new Date();
  if (!p.activa) return 'Apagada';
  if (p.desde && new Date(p.desde) > ahora) return `Parte el ${fechaCorta(p.desde)}`;
  if (p.hasta && new Date(p.hasta) <= ahora) return `Terminó el ${fechaCorta(p.hasta)}`;
  if (p.hasta) return `Hasta el ${fechaCorta(p.hasta)}`;
  return 'Sin fecha de término';
}

function Vista({ titulo, texto, boton, imagen }) {
  return (
    <div className="prev-emergente" aria-label="Así se ve en tu sitio">
      <div className="caja">
        <span className="x">✕</span>
        {imagen && <img src={imagen} alt="" />}
        <div className="t">
          <b>{titulo || 'Título de tu promoción'}</b>
          {texto && <span>{texto}</span>}
          <i>{boton || 'Me interesa'}</i>
        </div>
      </div>
    </div>
  );
}

export default function Promociones() {
  const { token, clave, avisar } = useOutletContext();
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);
  const [editando, setEditando] = useState(null);

  const cargar = useCallback(() => fetchPromociones(token, clave)
    .then((d) => { setDatos(d); setError(null); })
    .catch(setError), [token, clave]);
  useEffect(() => { cargar(); }, [cargar]);

  async function cambiarActiva(p) {
    try {
      await actualizarPromocion(token, clave, p.id, { activa: !p.activa });
      avisar(p.activa ? 'Promoción apagada' : 'Promoción encendida');
      cargar();
    } catch (e) {
      avisar(e.message || 'No se pudo cambiar');
    }
  }

  const deHoy = datos?.promociones.find((p) => p.id === datos.deHoy);
  return (
    <>
      <div className="titulo-accion">
        <div><h1>Promociones</h1><p className="sub" style={{ marginBottom: 0 }}>La ventana que ven las personas al entrar a tu sitio.</p></div>
        <button className="btn primario chico" onClick={() => setEditando({})}>+ Nueva promoción</button>
      </div>

      <ErrorSeccion error={error} />
      {!datos && !error && <div className="cargando">Cargando…</div>}
      {datos && (
        <>
          <div className={`estado-ventana ${deHoy ? 'si' : 'no'}`}>
            <span className="ico">{deHoy ? '✅' : '💤'}</span>
            <div>
              <b>{deHoy ? `Hoy se muestra: ${deHoy.titulo}` : 'Hoy no se muestra ninguna ventana'}</b>
              {deHoy ? 'Aparece unos segundos después de entrar, una vez al día por persona.' : 'Enciende una promoción o crea una nueva para que aparezca.'}
            </div>
          </div>

          <div className="tarjeta">
            {datos.promociones.length === 0 ? (
              <div className="vacio-lista">Aún no tienes promociones. Crea una con tu propia imagen.</div>
            ) : datos.promociones.map((p) => (
              <div className="promo" key={p.id}>
                <div className="miniatura">{p.imagenUrl ? <img src={p.imagenUrl} alt="" /> : '📣'}</div>
                <button className="txt" style={{ textAlign: 'left' }} onClick={() => setEditando(p)}>
                  <b>{p.titulo}</b>
                  <span>{vigencia(p)}{p.id === datos.deHoy ? ' · se ve hoy' : ''}</span>
                </button>
                <label className="interruptor">
                  <input type="checkbox" checked={p.activa} onChange={() => cambiarActiva(p)} aria-label="Encendida" />
                </label>
              </div>
            ))}
          </div>
          <p className="nota">Si hay varias encendidas y vigentes, se muestra la más reciente. Si apagas todas, la ventana no aparece.</p>
        </>
      )}

      {editando && (
        <EditorPromocion
          promo={editando}
          token={token}
          clave={clave}
          onCerrar={() => setEditando(null)}
          onListo={(texto) => { setEditando(null); avisar(texto); cargar(); }}
        />
      )}
    </>
  );
}

function EditorPromocion({ promo, token, clave, onCerrar, onListo }) {
  const nueva = !promo.id;
  const [titulo, setTitulo] = useState(promo.titulo || '');
  const [texto, setTexto] = useState(promo.texto || '');
  const [boton, setBoton] = useState(promo.boton || '');
  const [desde, setDesde] = useState(diaInput(promo.desde));
  const [hasta, setHasta] = useState(diaInput(promo.hasta));
  const [imagen, setImagen] = useState(promo.imagenUrl || '');
  const [imagenNueva, setImagenNueva] = useState(null);
  const [quitarImagen, setQuitarImagen] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  async function elegirImagen(e) {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    try {
      const b64 = await achicarImagen(archivo);
      setImagenNueva(b64);
      setImagen(b64);
      setQuitarImagen(false);
    } catch (err) {
      setError(err.message);
    }
  }

  async function guardar() {
    setGuardando(true);
    setError('');
    const datos = {
      titulo, texto, boton,
      desde: desde || null,
      hasta: hasta || null,
      ...(imagenNueva ? { imagenBase64: imagenNueva } : {}),
      ...(!nueva && quitarImagen ? { quitarImagen: true } : {}),
    };
    try {
      if (nueva) await crearPromocion(token, clave, datos);
      else await actualizarPromocion(token, clave, promo.id, datos);
      onListo(nueva ? 'Promoción creada' : 'Cambios guardados');
    } catch (e) {
      setError(e.message || 'No se pudo guardar.');
      setGuardando(false);
    }
  }

  async function borrar() {
    if (!window.confirm('¿Borrar esta promoción?')) return;
    try {
      await eliminarPromocion(token, clave, promo.id);
      onListo('Promoción borrada');
    } catch (e) {
      setError(e.message || 'No se pudo borrar.');
    }
  }

  return (
    <Hoja abierta onCerrar={onCerrar} titulo={nueva ? 'Nueva promoción' : 'Editar promoción'}>
      <label className="campo">
        <span>Título</span>
        <input value={titulo} maxLength={80} placeholder="Ej.: 20% en tortas de cumpleaños" onChange={(e) => setTitulo(e.target.value)} />
      </label>
      <label className="campo">
        <span>Texto (opcional)</span>
        <textarea value={texto} maxLength={240} placeholder="Ej.: Solo esta semana, pidiendo por WhatsApp." onChange={(e) => setTexto(e.target.value)} />
      </label>
      <label className="campo">
        <span>Texto del botón (opcional)</span>
        <input value={boton} maxLength={30} placeholder="Me interesa" onChange={(e) => setBoton(e.target.value)} />
      </label>
      <div className="fila-campos">
        <label className="campo"><span>Desde (opcional)</span><input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
        <label className="campo"><span>Hasta (opcional)</span><input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></label>
      </div>

      <span className="nota" style={{ display: 'block', marginBottom: 6 }}>Imagen (opcional): JPG, PNG o WEBP</span>
      <div className="acciones" style={{ marginTop: 0 }}>
        <label className="subir">
          📷 {imagen ? 'Cambiar imagen' : 'Subir imagen'}
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={elegirImagen} />
        </label>
        {imagen && <button className="btn borde chico" onClick={() => { setImagen(''); setImagenNueva(null); setQuitarImagen(true); }}>Quitar imagen</button>}
      </div>

      <h3 style={{ margin: '16px 0 0' }}>Así se ve en tu sitio</h3>
      <Vista titulo={titulo} texto={texto} boton={boton} imagen={imagen} />
      <p className="nota">El botón abre WhatsApp con el nombre de la promoción.</p>

      {error && <p className="error">{error}</p>}
      <div className="acciones">
        {!nueva && <button className="btn borde peligro" onClick={borrar}>Borrar</button>}
        <button className="btn primario" disabled={guardando || !titulo.trim()} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </Hoja>
  );
}
