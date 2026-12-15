// Contactos del panel de clientes: quienes dejaron sus datos en el formulario del sitio o en el
// chat del asistente, con su estado (nuevo, contactado, vendido, perdido) y notas.
import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  fetchContactosCliente, actualizarContactoCliente, fetchConversacionContacto,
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

  const conteo = datos?.conteo || {};
  return (
    <>
      <div className="titulo-accion">
        <div><h1>Contactos</h1><p className="sub" style={{ marginBottom: 0 }}>Personas que dejaron sus datos en tu sitio.</p></div>
      </div>

      <div className="chips" role="tablist">
        <button className={`chip${estado === '' ? ' activo' : ''}`} onClick={() => setEstado('')}>Todos<span className="n">{datos?.total ?? ''}</span></button>
        {ESTADOS.map((e) => (
          <button key={e.id} className={`chip${estado === e.id ? ' activo' : ''}`} onClick={() => setEstado(e.id)}>
            {e.nombre}<span className="n">{conteo[e.id] ?? ''}</span>
          </button>
        ))}
      </div>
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
          onCerrar={() => setAbierto(null)}
          onGuardado={alGuardar}
        />
      )}
    </>
  );
}

function DetalleContacto({ contacto: c, editable, token, clave, onCerrar, onGuardado }) {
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
