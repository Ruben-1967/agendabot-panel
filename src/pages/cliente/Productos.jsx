// Productos (o servicios) del sitio del cliente (2026-12-16). Se guarda el catálogo completo en
// cada cambio; "version" evita que dos teléfonos se pisen. El sitio lo lee con catalogo.js.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { fetchCatalogo, guardarCatalogo, subirImagenSitio, firmarVideoSitio } from '../../api/client';
import { Hoja, ErrorSeccion, achicarImagen } from './comun';
import { Imagen, Ajustar } from './encuadre';

const MAX_SECCIONES = 8;
const MAX_PRODUCTOS = 50;
const MAX_OPCIONES = 10;
const MAX_FOTOS = 10;
const MAX_SEGUNDOS = 15;
const MAX_MB = 30;

const nuevoId = (prefijo) => `${prefijo}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const plata = (n) => `$${Number(n || 0).toLocaleString('es-CL')}`;
const precioTexto = (p) => (Number(p.precio) > 0 ? `${plata(p.precio)}${p.cu ? ' c/u' : ''}${p.envio ? ' + envío' : ''}` : 'Sin precio');
const linkValido = (u) => !u || /^https:\/\/[^\s]+\.[^\s]+$/i.test(u);
// Destacados primero, igual que en el sitio.
const deSeccion = (productos, id) => productos.filter((p) => p.seccion === id).sort((a, b) => Number(b.destacado) - Number(a.destacado));

function intercambiar(lista, a, b) {
  const copia = [...lista];
  const i = copia.indexOf(a);
  const j = copia.indexOf(b);
  copia[i] = b;
  copia[j] = a;
  return copia;
}

function Flechas({ anterior, siguiente, onMover, bloqueado }) {
  return (
    <div className="cat-flechas">
      <button aria-label="Subir" disabled={bloqueado || !anterior} onClick={(e) => { e.stopPropagation(); onMover(anterior); }}>▲</button>
      <button aria-label="Bajar" disabled={bloqueado || !siguiente} onClick={(e) => { e.stopPropagation(); onMover(siguiente); }}>▼</button>
    </div>
  );
}

function Interruptor({ activo, etiqueta, onCambiar, bloqueado }) {
  return (
    <button type="button" className="cat-sw" role="switch" aria-checked={activo} aria-label={etiqueta} disabled={bloqueado}
      onClick={(e) => { e.stopPropagation(); onCambiar(!activo); }} />
  );
}

async function subirVideo(token, clave, archivo) {
  if (archivo.size > MAX_MB * 1048576) throw new Error(`El video pesa más de ${MAX_MB} MB.`);
  const segundos = await new Promise((resolver, rechazar) => {
    const url = URL.createObjectURL(archivo);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => { URL.revokeObjectURL(url); resolver(v.duration); };
    v.onerror = () => { URL.revokeObjectURL(url); rechazar(new Error('No se pudo leer ese video.')); };
    v.src = url;
  });
  if (segundos > MAX_SEGUNDOS + 0.5) throw new Error(`El video debe durar hasta ${MAX_SEGUNDOS} segundos.`);
  const firma = await firmarVideoSitio(token, clave);
  const datos = new FormData();
  Object.entries(firma.campos).forEach(([k, v]) => datos.append(k, v));
  datos.append('file', archivo);
  const res = await fetch(firma.url, { method: 'POST', body: datos });
  const r = await res.json().catch(() => null);
  if (!res.ok || !r?.secure_url) throw new Error('No se pudo subir el video. Intenta de nuevo.');
  // Se entrega con la transformación guardada: corto, liviano y sin sonido.
  return r.secure_url.replace('/video/upload/', '/video/upload/du_15,c_limit,w_720,q_auto,ac_none/').replace(/\.\w+$/, '.mp4');
}

function Editor({ producto, secciones, nuevo, token, clave, avisar, onGuardar, onEliminar, onCerrar }) {
  const [p, setP] = useState(producto);
  const [ocupado, setOcupado] = useState('');
  const [ajuste, setAjuste] = useState(null);
  const cambiar = (datos) => setP((antes) => ({ ...antes, ...datos }));
  const cambiarOpcion = (i, datos) => setP((antes) => ({ ...antes, opciones: antes.opciones.map((o, j) => (j === i ? { ...o, ...datos } : o)) }));

  async function subir(tipo, archivo, aplicar) {
    if (!archivo) return;
    setOcupado(tipo === 'video' ? 'Subiendo el video…' : 'Subiendo la imagen…');
    try {
      const url = tipo === 'video'
        ? await subirVideo(token, clave, archivo)
        : (await subirImagenSitio(token, clave, await achicarImagen(archivo, 1400))).url;
      aplicar(url);
    } catch (e) {
      avisar(e.message || 'No se pudo subir');
    } finally {
      setOcupado('');
    }
  }

  const archivoInput = (accept, alElegir) => (
    <input type="file" accept={accept} className="oculto" onChange={(e) => { alElegir(e.target.files[0]); e.target.value = ''; }} />
  );
  const fotos = p.fotos || [];

  // Varias fotos de una vez: se suben en orden y se agregan una a una.
  async function subirFotos(lista) {
    for (const archivo of [...lista].slice(0, MAX_FOTOS - fotos.length)) {
      await subir('imagen', archivo, (url) => setP((antes) => ({ ...antes, fotos: [...(antes.fotos || []), url] })));
    }
  }

  async function guardar() {
    const limpio = { ...p, nombre: p.nombre.trim(), precio: Number(p.precio), link: (p.link || '').trim() };
    if (!limpio.nombre) return avisar('Falta el nombre');
    if (!(limpio.precio >= 0)) return avisar('Revisa el precio');
    if (limpio.link && !(limpio.precio > 0)) return avisar('Para usar un link de pago, pon el precio');
    if (!limpio.img) return avisar('Falta la imagen');
    if (limpio.opciones.some((o) => !o.nombre.trim())) return avisar('Ponle nombre a cada opción');
    if (!linkValido(limpio.link) || limpio.opciones.some((o) => !linkValido((o.link || '').trim()))) return avisar('El link debe empezar con https://');
    return onGuardar(limpio);
  }

  return (
    <Hoja abierta onCerrar={onCerrar} titulo={nuevo ? 'Nuevo producto' : 'Editar producto'}>
      {ocupado && <p className="sub">{ocupado}</p>}

      <div className="campo"><span>Imagen</span></div>
      <div className="cat-foto">
        {p.img ? <Imagen src={p.img} aj={p.aj} alt="" /> : <div className="cat-sin" />}
        <label className="btn borde">Subir imagen{archivoInput('image/*', (f) => subir('imagen', f, (url) => cambiar({ img: url, aj: null })))}</label>
        {p.img && <button className="btn borde" onClick={() => setAjuste({ src: p.img, aj: p.aj, listo: (aj) => cambiar({ aj }) })}>Ajustar</button>}
      </div>

      <div className="campo"><span>Más fotos (opcional, hasta {MAX_FOTOS})</span></div>
      {fotos.map((f, i) => (
        <div className="cat-foto" key={f + i}>
          <img src={f} alt="" />
          <button className="btn borde" onClick={() => cambiar({ img: f, aj: null, fotos: fotos.map((x, j) => (j === i ? p.img : x)) })}>Usar de portada</button>
          <button className="cat-x" aria-label="Quitar foto" onClick={() => cambiar({ fotos: fotos.filter((_, j) => j !== i) })}>✕</button>
        </div>
      ))}
      {fotos.length < MAX_FOTOS && (
        <div className="cat-foto">
          <label className="btn borde">+ Agregar fotos
            <input type="file" accept="image/*" multiple className="oculto" onChange={(e) => { const lista = [...e.target.files]; e.target.value = ''; subirFotos(lista); }} />
          </label>
        </div>
      )}

      <div className="campo"><span>Video (opcional)</span></div>
      {p.video && <video className="cat-video" src={p.video} controls muted playsInline preload="metadata" />}
      <div className="cat-foto">
        <label className="btn borde">{p.video ? 'Cambiar video' : 'Subir video'}{archivoInput('video/*', (f) => subir('video', f, (url) => cambiar({ video: url })))}</label>
        {p.video && <button className="btn borde" onClick={() => cambiar({ video: '' })}>Quitar video</button>}
      </div>
      <p className="cat-ayuda">Hasta {MAX_SEGUNDOS} segundos y {MAX_MB} MB. En tu sitio se ve sin sonido y en repetición.</p>

      <label className="campo"><span>Sección donde se ve</span>
        <select value={p.seccion} onChange={(e) => cambiar({ seccion: e.target.value })}>
          {secciones.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
        </select>
      </label>
      <label className="cat-check"><input type="checkbox" checked={p.destacado} onChange={(e) => cambiar({ destacado: e.target.checked })} />Destacado: sale primero en su sección</label>
      <label className="campo"><span>Nombre</span><input value={p.nombre} maxLength={80} onChange={(e) => cambiar({ nombre: e.target.value })} /></label>
      <label className="campo"><span>Descripción</span><textarea rows={5} maxLength={600} value={p.detalle} onChange={(e) => cambiar({ detalle: e.target.value })} /></label>
      <label className="campo"><span>Etiqueta (opcional)</span><input value={p.etiqueta || ''} maxLength={30} placeholder="Ej.: Conversable, Oferta" onChange={(e) => cambiar({ etiqueta: e.target.value })} /></label>
      <label className="campo"><span>Precio (déjalo vacío si aún no lo defines)</span><input type="number" inputMode="numeric" min="0" value={p.precio} onChange={(e) => cambiar({ precio: e.target.value })} /></label>
      <label className="cat-check"><input type="checkbox" checked={p.cu} onChange={(e) => cambiar({ cu: e.target.checked })} />Es precio por cada uno (c/u)</label>
      <label className="cat-check"><input type="checkbox" checked={p.envio} onChange={(e) => cambiar({ envio: e.target.checked })} />El envío se cobra aparte</label>
      <label className="campo"><span>Link de pago</span><input type="url" value={p.link} placeholder="https://mpago.la/..." onChange={(e) => cambiar({ link: e.target.value })} /></label>
      <p className="cat-ayuda">Mercado Pago, Flow, Webpay u otro. Sin link, queda solo el botón Consultar. Revisa que el monto del link sea igual al precio.</p>

      <div className="campo"><span>Opciones (color, aroma, talla)</span></div>
      {p.opciones.map((o, i) => (
        <div className="cat-opcion" key={i}>
          <div className="cat-foto">
            <input value={o.nombre} maxLength={30} placeholder="Nombre, ej.: Lavanda" onChange={(e) => cambiarOpcion(i, { nombre: e.target.value })} />
            <Interruptor activo={o.visible !== false} etiqueta="Mostrar opción" onCambiar={(v) => cambiarOpcion(i, { visible: v })} />
            <button className="cat-x" aria-label="Quitar opción" onClick={() => cambiar({ opciones: p.opciones.filter((_, j) => j !== i) })}>✕</button>
          </div>
          <input type="url" value={o.link} placeholder="Link de pago de esta opción" onChange={(e) => cambiarOpcion(i, { link: e.target.value })} />
          <div className="cat-foto">
            {o.img && <Imagen src={o.img} aj={o.aj} alt="" />}
            <label className="btn borde">{o.img ? 'Subir imagen' : '+ Imagen de esta opción'}{archivoInput('image/*', (f) => subir('imagen', f, (url) => cambiarOpcion(i, { img: url, aj: null })))}</label>
            {o.img && <button className="btn borde" onClick={() => setAjuste({ src: o.img, aj: o.aj, listo: (aj) => cambiarOpcion(i, { aj }) })}>Ajustar</button>}
            {o.img && <button className="btn borde" onClick={() => cambiarOpcion(i, { img: '', aj: null })}>Quitar</button>}
          </div>
        </div>
      ))}
      {p.opciones.length < MAX_OPCIONES && (
        <button className="btn borde cat-ancho" onClick={() => cambiar({ opciones: [...p.opciones, { nombre: '', link: '', img: '', aj: null, visible: true }] })}>+ Agregar opción</button>
      )}
      {p.opciones.length > 0 && (
        <label className="campo"><span>Nombre del producto principal (opcional)</span><input value={p.nombreBase} maxLength={30} placeholder="Ej.: Negro" onChange={(e) => cambiar({ nombreBase: e.target.value })} /></label>
      )}

      <div className="acciones">
        <button className="btn primario" disabled={!!ocupado} onClick={guardar}>Guardar</button>
        {!nuevo && <button className="btn borde" disabled={!!ocupado} onClick={onEliminar}>Eliminar producto</button>}
      </div>
      {ajuste && <Ajustar src={ajuste.src} actual={ajuste.aj} onListo={(aj) => { ajuste.listo(aj); setAjuste(null); }} onCancelar={() => setAjuste(null)} />}
    </Hoja>
  );
}

function Secciones({ secciones, productos, guardando, avisar, onCambiar, onCerrar }) {
  const [nueva, setNueva] = useState('');
  function crear() {
    const nombre = nueva.trim();
    if (!nombre) return avisar('Escribe el nombre');
    if (secciones.length >= MAX_SECCIONES) return avisar(`El máximo son ${MAX_SECCIONES} secciones`);
    setNueva('');
    return onCambiar([...secciones, { id: nuevoId('s'), nombre, visible: true }]);
  }
  const cambiarUna = (id, datos) => onCambiar(secciones.map((s) => (s.id === id ? { ...s, ...datos } : s)));
  return (
    <Hoja abierta onCerrar={onCerrar} titulo="Secciones de tu sitio">
      {secciones.map((s, i) => {
        const cantidad = productos.filter((p) => p.seccion === s.id).length;
        return (
          <div className="cat-opcion" key={s.id}>
            <div className="cat-foto">
              <Flechas anterior={secciones[i - 1]} siguiente={secciones[i + 1]} bloqueado={guardando} onMover={(o) => onCambiar(intercambiar(secciones, s, o))} />
              <input key={s.nombre} defaultValue={s.nombre} maxLength={30} aria-label="Nombre de la sección"
                onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== s.nombre) cambiarUna(s.id, { nombre: v }); else e.target.value = s.nombre; }} />
              <Interruptor activo={s.visible !== false} etiqueta="Mostrar sección" bloqueado={guardando} onCambiar={(v) => cambiarUna(s.id, { visible: v })} />
            </div>
            <button className="btn borde" disabled={guardando} onClick={() => {
              if (cantidad) return avisar('Primero mueve sus productos a otra sección');
              return window.confirm(`¿Eliminar la sección "${s.nombre}"?`) && onCambiar(secciones.filter((x) => x.id !== s.id));
            }}>Eliminar</button>
          </div>
        );
      })}
      <label className="campo"><span>Nueva sección</span><input value={nueva} maxLength={30} placeholder="Ej.: Regalos de Navidad" onChange={(e) => setNueva(e.target.value)} /></label>
      <button className="btn primario cat-ancho" disabled={guardando} onClick={crear}>Crear sección</button>
    </Hoja>
  );
}

export default function Productos() {
  const { token, clave, avisar } = useOutletContext();
  const [catalogo, setCatalogo] = useState(null);
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [editando, setEditando] = useState(null);
  const [verSecciones, setVerSecciones] = useState(false);
  const [filtro, setFiltro] = useState('');
  const version = useRef(0);
  const enCurso = useRef(false);

  const cargar = useCallback(() => fetchCatalogo(token, clave)
    .then((r) => { version.current = r.version; setCatalogo(r.catalogo); setError(null); })
    .catch(setError), [token, clave]);
  useEffect(() => { cargar(); }, [cargar]);

  async function guardar(nuevo, mensaje) {
    if (enCurso.current) return false;
    enCurso.current = true;
    setGuardando(true);
    try {
      const r = await guardarCatalogo(token, clave, { catalogo: nuevo, version: version.current });
      version.current = r.version;
      setCatalogo(r.catalogo);
      if (mensaje) avisar(mensaje);
      return true;
    } catch (e) {
      avisar(e.message || 'No se pudo guardar');
      if (e.codigo === 'VERSION') cargar();
      return false;
    } finally {
      enCurso.current = false;
      setGuardando(false);
    }
  }

  if (error) return <><h1>Productos</h1><ErrorSeccion error={error} /></>;
  if (!catalogo) return <div className="cargando">Cargando…</div>;
  const { secciones, productos } = catalogo;

  function agregar() {
    if (productos.length >= MAX_PRODUCTOS) return avisar(`Llegaste al máximo de ${MAX_PRODUCTOS}`);
    const seccion = secciones[0]?.id || nuevoId('s');
    return setEditando({
      nuevo: true,
      secciones: secciones.length ? secciones : [{ id: seccion, nombre: 'Productos', visible: true }],
      producto: { id: nuevoId('p'), nombre: '', detalle: '', precio: '', cu: false, envio: false, img: '', aj: null, fotos: [], etiqueta: '', video: '', link: '', nombreBase: '', seccion, destacado: false, visible: true, opciones: [] },
    });
  }

  async function guardarProducto(p) {
    const lista = editando.nuevo ? [p, ...productos] : productos.map((x) => (x.id === p.id ? p : x));
    if (await guardar({ secciones: editando.secciones, productos: lista }, 'Guardado')) setEditando(null);
  }

  async function eliminarProducto() {
    const { producto } = editando;
    if (!window.confirm(`¿Eliminar "${producto.nombre}"? Si solo se agotó, puedes ocultarlo.`)) return;
    if (await guardar({ secciones, productos: productos.filter((x) => x.id !== producto.id) }, 'Producto eliminado')) setEditando(null);
  }

  const busca = filtro.trim().toLowerCase();
  return (
    <>
      <div className="titulo-accion">
        <div><h1>Productos</h1><p className="sub" style={{ marginBottom: 0 }}>Lo que ofreces en tu sitio. Toca uno para editarlo.</p></div>
        <button className="btn primario chico" onClick={agregar}>+ Agregar</button>
      </div>
      <div className="cat-barra">
        <input placeholder="Buscar" aria-label="Buscar producto" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
        <button className="btn borde" onClick={() => setVerSecciones(true)}>Secciones</button>
      </div>
      {!productos.length && <div className="tarjeta relleno vacio-lista">Todavía no tienes productos. Agrega el primero.</div>}

      {secciones.map((s) => {
        const todos = deSeccion(productos, s.id);
        const lista = todos.filter((p) => p.nombre.toLowerCase().includes(busca));
        if (!lista.length) return null;
        return (
          <section key={s.id}>
            <h2>{s.nombre}{s.visible === false && ' (oculta)'}</h2>
            {lista.map((p, i) => {
              const par = (o) => (o && !!o.destacado === !!p.destacado ? o : null);
              return (
                <div key={p.id} className={`tarjeta cat-fila${p.visible === false ? ' apagado' : ''}`} role="button" tabIndex={0}
                  onClick={() => setEditando({ producto: p, secciones })}
                  onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) setEditando({ producto: p, secciones }); }}>
                  {!busca && <Flechas anterior={par(lista[i - 1])} siguiente={par(lista[i + 1])} bloqueado={guardando}
                    onMover={(o) => guardar({ secciones, productos: intercambiar(productos, p, o) })} />}
                  <Imagen src={p.img} aj={p.aj} alt="" />
                  <div className="cat-texto"><b>{p.destacado ? '★ ' : ''}{p.nombre}</b><small>{precioTexto(p)}</small>
                    <small>{p.visible === false ? 'Oculto' : p.opciones.length ? 'Con opciones' : p.link ? 'Con pago' : 'Sin link de pago'}</small></div>
                  <Interruptor activo={p.visible !== false} etiqueta={`Mostrar ${p.nombre}`} bloqueado={guardando}
                    onCambiar={(v) => guardar({ secciones, productos: productos.map((x) => (x.id === p.id ? { ...x, visible: v } : x)) }, v ? 'Visible en tu sitio' : 'Oculto en tu sitio')} />
                </div>
              );
            })}
          </section>
        );
      })}

      {editando && (
        <Editor key={editando.producto.id} {...editando} token={token} clave={clave} avisar={avisar}
          onGuardar={guardarProducto} onEliminar={eliminarProducto} onCerrar={() => setEditando(null)} />
      )}
      {verSecciones && (
        <Secciones secciones={secciones} productos={productos} guardando={guardando} avisar={avisar}
          onCambiar={(lista) => guardar({ secciones: lista, productos })} onCerrar={() => setVerSecciones(false)} />
      )}
    </>
  );
}
