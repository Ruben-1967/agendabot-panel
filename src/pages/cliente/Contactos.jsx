// Contactos del panel de clientes: quienes dejaron sus datos en el formulario del sitio o en el
// chat del asistente, con su estado (nuevo, contactado, vendido, perdido) y notas.
// Reseñas en Google (20-dic): el link y el mensaje se configuran arriba; a un contacto Vendido se
// le pide la reseña por WhatsApp con un toque, o sola por correo al día siguiente si está activado.
import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  fetchContactosCliente, actualizarContactoCliente, fetchConversacionContacto,
  fetchResenasCliente, guardarResenasCliente, marcarResenaPedida,
} from '../../api/client';
import {
  ESTADOS, estadoPorId, iniciales, hace, fechaLarga, numeroWhatsApp, Hoja, ErrorSeccion,
} from './comun';

function resumenDe(c) {
  if (c.necesidad) return c.necesidad;
  const r = c.respuestas && Object.values(c.respuestas).filter((v) => typeof v === 'string' && v.trim());
  return r && r.length ? r.join(' · ') : (c.tipo === 'CHAT' ? 'Dejó sus datos en el chat' : 'Envió el formulario');
}

export default function Contactos() {
  const { token, clave, recargar, avisar } = useOutletContext();
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);
  const [estado, setEstado] = useState('');
  const [buscar, setBuscar] = useState('');
  const [abierto, setAbierto] = useState(null);
  const [resenas, setResenas] = useState(null);
  useEffect(() => {
    fetchResenasCliente(token, clave).then(setResenas).catch(() => setResenas(null));
  }, [token, clave]);

  const cargar = useCallback(() => fetchContactosCliente(token, clave, { estado, q: buscar.trim() })
    .then((d) => { setDatos(d); setError(null); })
    .catch(setError), [token, clave, estado, buscar]);
  useEffect(() => {
    const t = setTimeout(cargar, buscar ? 300 : 0);
    return () => clearTimeout(t);
  }, [cargar, buscar]);

  function alGuardar(actualizado) {
    setAbierto(null);
    avisar('Contacto actualizado');
    cargar();
    recargar();
    return actualizado;
  }

  return (
    <>
      <div className="titulo-accion">
        <div><h1>Contactos</h1><p className="sub" style={{ marginBottom: 0 }}>Personas que dejaron sus datos en tu sitio.</p></div>
      </div>

      <div className="chips" role="tablist">
        <button className={`chip${estado === '' ? ' activo' : ''}`} onClick={() => setEstado('')}>Todos</button>
        {ESTADOS.map((e) => (
          <button key={e.id} className={`chip${estado === e.id ? ' activo' : ''}`} onClick={() => setEstado(e.id)}>
            {e.nombre}
          </button>
        ))}
      </div>
      {resenas && <TarjetaResenas config={resenas} token={token} clave={clave} avisar={avisar} onCambio={(r) => { setResenas(r); cargar(); }} />}

      <input className="buscador" type="search" placeholder="Buscar por nombre, teléfono o lo que pidió" value={buscar} onChange={(e) => setBuscar(e.target.value)} />

      {datos && datos.estadosDisponibles === false && (
        <div className="franja">ⓘ Muy pronto podrás marcar el estado de cada contacto y dejar notas.</div>
      )}
      <ErrorSeccion error={error} />
      {!datos && !error && <div className="cargando">Cargando…</div>}
      {datos && (
        <div className="tarjeta">
          {datos.contactos.length === 0 ? (
            <div className="vacio-lista">{buscar || estado ? 'No hay contactos con ese filtro.' : 'Todavía no hay contactos. Cuando alguien deje sus datos en tu sitio, aparece aquí.'}</div>
          ) : datos.contactos.map((c) => {
            const e = estadoPorId(c.estado);
            return (
              <button key={`${c.tipo}-${c.id}`} className={`contacto${c.estado === 'NUEVO' ? ' nuevo' : ''}`} onClick={() => setAbierto(c)}>
                <div className="avatar">{iniciales(c.nombre)}</div>
                <div className="cuerpo">
                  <div className="linea1"><b>{c.nombre || 'Sin nombre'}</b><span className="hora">{hace(c.fecha)}</span></div>
                  <div className="resumen">{resumenDe(c)}</div>
                  <div className="etiquetas">
                    <span className={`pill ${e.clase}`}>{e.nombre}</span>
                    <span className="pill info">{c.tipo === 'CHAT' ? 'Asistente' : 'Formulario'}</span>
                    {c.origen && <span className="pill">{c.origen}</span>}
                    {c.estado === 'VENDIDO' && c.resena?.pedidaEn && <span className="pill">⭐ Reseña pedida</span>}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {abierto && (
        <DetalleContacto
          contacto={abierto}
          editable={datos?.estadosDisponibles !== false}
          token={token}
          clave={clave}
          resenas={resenas}
          onCerrar={() => setAbierto(null)}
          onGuardado={alGuardar}
          onResenaPedida={() => { cargar(); fetchResenasCliente(token, clave).then(setResenas).catch(() => {}); }}
        />
      )}
    </>
  );
}

function DetalleContacto({ contacto: c, editable, token, clave, resenas, onCerrar, onGuardado, onResenaPedida }) {
  const [estado, setEstado] = useState(c.estado);
  const [notas, setNotas] = useState(c.notas || '');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [charla, setCharla] = useState(null);

  const wa = numeroWhatsApp(c.telefono || c.telefonoEscrito);
  const primerNombre = String(c.nombre || '').split(/\s+/)[0];
  const textoWa = `Hola${primerNombre ? ` ${primerNombre}` : ''}, te escribo por tu consulta en nuestro sitio web.`;
  const cambio = estado !== c.estado || (notas.trim() || null) !== (c.notas || null);

  async function guardar() {
    setGuardando(true);
    setError('');
    try {
      await actualizarContactoCliente(token, clave, c.tipo, c.id, { estado, notas });
      onGuardado({ ...c, estado, notas });
    } catch (e) {
      setError(e.message || 'No se pudo guardar.');
    } finally {
      setGuardando(false);
    }
  }

  function verConversacion() {
    setCharla('cargando');
    fetchConversacionContacto(token, clave, c.id)
      .then((d) => setCharla(d.mensajes))
      .catch(() => setCharla('error'));
  }

  const respuestas = c.respuestas ? Object.entries(c.respuestas).filter(([, v]) => v !== null && v !== '' && typeof v !== 'object') : [];
  return (
    <Hoja abierta onCerrar={onCerrar} titulo={c.nombre || 'Sin nombre'}>
      <p className="sub" style={{ marginBottom: 10 }}>{c.tipo === 'CHAT' ? 'Por el chat del asistente' : 'Por el formulario del sitio'} · {fechaLarga(c.fecha)}</p>
      {(c.telefono || c.telefonoEscrito) && <div className="dato"><span>Teléfono</span><span>{c.telefono ? `+${c.telefono}` : c.telefonoEscrito}</span></div>}
      {c.correo && <div className="dato"><span>Correo</span><span>{c.correo}</span></div>}
      {c.necesidad && <div className="dato"><span>Necesita</span><span>{c.necesidad}</span></div>}
      {respuestas.map(([k, v]) => <div className="dato" key={k}><span>{k}</span><span>{String(v)}</span></div>)}
      {c.origen && <div className="dato"><span>Llegó desde</span><span>{c.origen}</span></div>}

      <div className="acciones">
        {wa && <a className="btn whatsapp" href={`https://wa.me/${wa}?text=${encodeURIComponent(textoWa)}`} target="_blank" rel="noopener noreferrer">Escribir por WhatsApp</a>}
        {c.correo && <a className="btn borde" href={`mailto:${c.correo}`}>Enviar correo</a>}
      </div>

      {c.estado === 'VENDIDO' && resenas && <PedirResena c={c} wa={wa} resenas={resenas} token={token} clave={clave} onPedida={onResenaPedida} />}

      {c.tipo === 'CHAT' && c.conConversacion && (
        charla === null ? (
          <button className="btn secundario ancho" style={{ marginTop: 10 }} onClick={verConversacion}>Ver la conversación</button>
        ) : charla === 'cargando' ? <p className="nota">Cargando la conversación…</p>
          : charla === 'error' ? <p className="error">No se pudo cargar la conversación.</p>
            : (
              <div className="charla">
                {charla.map((m, i) => <p key={i} className={m.rol === 'cliente' ? 'cli' : ''}>{m.texto}</p>)}
              </div>
            )
      )}

      {editable && (
        <>
          <h3 style={{ margin: '18px 0 8px' }}>Estado</h3>
          <div className="segmento">
            {ESTADOS.map((e) => (
              <button key={e.id} className={estado === e.id ? 'activo' : ''} onClick={() => setEstado(e.id)}>{e.nombre}</button>
            ))}
          </div>
          <label className="campo">
            <span>Notas (solo las ves tú)</span>
            <textarea value={notas} maxLength={2000} placeholder="Ej.: le mandé precios, confirma el lunes" onChange={(e) => setNotas(e.target.value)} />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="btn primario ancho" disabled={!cambio || guardando} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        </>
      )}
    </Hoja>
  );
}

// Texto del pedido de reseña con el nombre del cliente y el link (igual que el correo automático).
function textoResena(plantilla, nombre, link) {
  const n = String(nombre || '').trim().split(/\s+/)[0] || '';
  return String(plantilla || '').split('{nombre}').join(/^sin$/i.test(n) ? '' : n).split('{link}').join(link || '')
    .replace(/Hola ,/g, 'Hola,').replace(/[ \t]{2,}/g, ' ').trim();
}

const fechaCortaResena = (f) => new Intl.DateTimeFormat('es-CL', { timeZone: 'America/Santiago', day: 'numeric', month: 'short' }).format(new Date(f));

function PedirResena({ c, wa, resenas, token, clave, onPedida }) {
  const [pedida, setPedida] = useState(c.resena?.pedidaEn ? { en: c.resena.pedidaEn, por: c.resena.pedidaPor } : null);
  const [copiado, setCopiado] = useState(false);
  if (!resenas.link) {
    return <div className="franja" style={{ marginTop: 12 }}>⭐ Para pedirle una reseña en Google, pon tu link en "Reseñas en Google", arriba de la lista.</div>;
  }
  const texto = textoResena(resenas.mensaje, c.nombre, resenas.link);
  function marcar() {
    marcarResenaPedida(token, clave, c.tipo, c.id)
      .then((r) => { setPedida({ en: r.pedidaEn, por: r.pedidaPor }); onPedida?.(); })
      .catch(() => {});
  }
  async function copiar() {
    try { await navigator.clipboard.writeText(texto); setCopiado(true); marcar(); } catch { setCopiado(false); }
  }
  const estado = pedida
    ? `Reseña pedida el ${fechaCortaResena(pedida.en)}${pedida.por === 'CORREO' ? ' por correo' : pedida.por === 'WHATSAPP' ? ' por WhatsApp' : pedida.por === 'CORREO_FALLIDO' ? ' (el correo no salió)' : ''}.`
    : c.resena?.programada ? 'Se le pedirá sola por correo al día siguiente de marcarlo Vendido.' : 'Todavía no le pides la reseña.';
  return (
    <div className="tarjeta relleno" style={{ marginTop: 12, background: 'var(--superficie-2)' }}>
      <b>⭐ Reseña en Google</b>
      <p className="nota" style={{ margin: '4px 0 10px' }}>{estado}</p>
      <div className="acciones">
        {wa && <a className="btn whatsapp" href={`https://wa.me/${wa}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener noreferrer" onClick={marcar}>{pedida ? 'Pedirla de nuevo' : 'Pedir reseña por WhatsApp'}</a>}
        <button className="btn borde" onClick={copiar}>{copiado ? 'Mensaje copiado' : 'Copiar mensaje'}</button>
      </div>
    </div>
  );
}

function TarjetaResenas({ config, token, clave, avisar, onCambio }) {
  const [abierta, setAbierta] = useState(!config.link);
  const [link, setLink] = useState(config.link || '');
  const [mensaje, setMensaje] = useState(config.mensaje || '');
  const [auto, setAuto] = useState(!!config.autoCorreo);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const cambio = link.trim() !== (config.link || '') || mensaje.trim() !== (config.mensaje || '') || auto !== !!config.autoCorreo;

  async function guardar() {
    setGuardando(true);
    setError('');
    try {
      const r = await guardarResenasCliente(token, clave, { link: link.trim(), mensaje: mensaje.trim(), autoCorreo: auto });
      avisar(r.aviso || 'Guardado');
      onCambio({ ...config, ...r });
    } catch (e) {
      setError(e.message || 'No se pudo guardar.');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="tarjeta relleno" style={{ marginBottom: 12 }}>
      <button className="kit-plegable" onClick={() => setAbierta((a) => !a)} aria-expanded={abierta}>
        <span><b>⭐ Reseñas en Google</b>
          <small>{config.link ? `Pediste ${config.pedidasMes || 0} ${config.pedidasMes === 1 ? 'reseña' : 'reseñas'} este mes` : 'Pídele una reseña a cada cliente que compra'}</small>
        </span>
        <span aria-hidden="true">{abierta ? '▲' : '▼'}</span>
      </button>
      {abierta && (
        <>
          <label className="campo">
            <span>Tu link de reseñas de Google</span>
            <input type="url" value={link} maxLength={300} placeholder="https://g.page/r/..." onChange={(e) => setLink(e.target.value)} />
          </label>
          <p className="nota">Lo copias desde tu perfil de empresa en Google, en "Pedir reseñas".</p>
          <label className="campo">
            <span>Mensaje para pedirla</span>
            <textarea value={mensaje} maxLength={500} rows={4} onChange={(e) => setMensaje(e.target.value)} />
          </label>
          <p className="nota">{'{nombre}'} se cambia por el nombre del cliente y {'{link}'} por tu link.</p>
          <label className="interruptor" style={{ margin: '12px 0 4px' }}>
            <span>Pedirla sola por correo al día siguiente de marcar Vendido</span>
            <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
          </label>
          <p className="nota">Solo a quienes dejaron su correo, de lunes a sábado entre 10:00 y 20:00. Por WhatsApp la pides tú con un toque, desde tu número.</p>
          {error && <p className="error">{error}</p>}
          <button className="btn primario ancho" style={{ marginTop: 10 }} disabled={!cambio || guardando} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        </>
      )}
    </div>
  );
}
