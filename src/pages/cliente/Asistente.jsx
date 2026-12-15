// Asistente del panel de clientes: de qué preguntan en el chat del sitio, las preguntas que el
// asistente no supo responder (responderlas se las enseña) y "Enseñarle algo nuevo" (un
// producto, servicio o aviso, con fecha de vigencia opcional).
import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  fetchPreguntasAsistente, fetchConocimiento, crearConocimiento, actualizarConocimiento, eliminarConocimiento,
} from '../../api/client';
import { Hoja, ErrorSeccion, fechaCorta, diaInput, hace } from './comun';

export default function Asistente() {
  const { token, clave, recargar, avisar } = useOutletContext();
  const [preguntas, setPreguntas] = useState(null);
  const [errorPreguntas, setErrorPreguntas] = useState(null);
  const [actualizando, setActualizando] = useState(false);
  const [entradas, setEntradas] = useState(null);
  const [errorEntradas, setErrorEntradas] = useState(null);
  const [respuestas, setRespuestas] = useState({});
  const [editando, setEditando] = useState(null); // null | {} (nueva) | entrada

  const cargarPreguntas = useCallback((actualizar = false) => {
    setActualizando(actualizar);
    return fetchPreguntasAsistente(token, clave, { actualizar })
      .then((d) => { setPreguntas(d); setErrorPreguntas(null); })
      .catch(setErrorPreguntas)
      .finally(() => setActualizando(false));
  }, [token, clave]);
  const cargarEntradas = useCallback(() => fetchConocimiento(token, clave)
    .then((d) => { setEntradas(d.entradas); setErrorEntradas(null); })
    .catch(setErrorEntradas), [token, clave]);
  useEffect(() => { cargarPreguntas(); cargarEntradas(); }, [cargarPreguntas, cargarEntradas]);

  async function responder(pregunta) {
    const respuesta = (respuestas[pregunta] || '').trim();
    if (respuesta.length < 3) return;
    try {
      await crearConocimiento(token, clave, { tema: pregunta, respuesta, origen: 'PREGUNTA' });
      setRespuestas((r) => ({ ...r, [pregunta]: '' }));
      avisar('Listo, tu asistente ya lo sabe');
      cargarPreguntas();
      cargarEntradas();
      recargar();
    } catch (e) {
      avisar(e.message || 'No se pudo guardar');
    }
  }

  async function cambiarActivo(entrada) {
    try {
      await actualizarConocimiento(token, clave, entrada.id, { activo: !entrada.activo });
      avisar(entrada.activo ? 'Tu asistente dejará de usarlo' : 'Tu asistente vuelve a usarlo');
      cargarEntradas();
    } catch (e) {
      avisar(e.message || 'No se pudo cambiar');
    }
  }

  const uso = preguntas?.uso;
  const usoPct = uso?.tope ? Math.min(100, Math.round((uso.conversaciones / uso.tope) * 100)) : 0;
  const maxTema = Math.max(1, ...(preguntas?.temas || []).map((t) => t.cantidad));
  const vencida = (e) => e.venceEn && new Date(e.venceEn) <= new Date();

  return (
    <>
      <h1>Tu asistente</h1>
      <p className="sub">Lo que le preguntan en tu sitio y lo que sabe responder.</p>

      {uso && (
        <div className="tarjeta relleno" style={{ marginBottom: 14 }}>
          <h3>Conversaciones de este mes</h3>
          <div className="medidor"><div style={{ width: `${usoPct}%` }} /></div>
          <p style={{ fontSize: 14 }}><b>{uso.conversaciones}</b> de {uso.tope} incluidas en tu plan</p>
        </div>
      )}

      <div className="titulo-accion" style={{ marginTop: 22 }}>
        <h2 style={{ margin: 0 }}>Preguntas sin respuesta</h2>
        <button className="btn chico borde" disabled={actualizando} onClick={() => cargarPreguntas(true)}>{actualizando ? 'Revisando…' : 'Revisar de nuevo'}</button>
      </div>
      <ErrorSeccion error={errorPreguntas} />
      {!preguntas && !errorPreguntas && <div className="cargando">Revisando las conversaciones de los últimos 30 días…</div>}
      {preguntas && (
        <div className="tarjeta">
          {preguntas.sinRespuesta.length === 0 ? (
            <div className="vacio-lista">
              {preguntas.conversaciones === 0 ? 'Todavía no hay conversaciones en los últimos 30 días.' : 'Tu asistente supo responder todo lo que le preguntaron. 👏'}
            </div>
          ) : preguntas.sinRespuesta.map((p) => (
            <div className="pregunta" key={p}>
              <q>{p}</q>
              <div className="meta">Tu asistente no tenía este dato. Escribe la respuesta y la sabrá desde ahora.</div>
              <textarea
                value={respuestas[p] || ''}
                maxLength={1200}
                placeholder="Escribe la respuesta como se la dirías a un cliente"
                onChange={(e) => setRespuestas((r) => ({ ...r, [p]: e.target.value }))}
              />
              <div className="acciones">
                <button className="btn primario chico" disabled={(respuestas[p] || '').trim().length < 3} onClick={() => responder(p)}>Guardar respuesta</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {preguntas?.generadoEn && <p className="nota">Revisado {hace(preguntas.generadoEn)} · {preguntas.conversaciones} conversaciones de los últimos {preguntas.dias} días.</p>}

      {preguntas?.temas?.length > 0 && (
        <>
          <h2>De qué te preguntan</h2>
          <div className="tarjeta relleno">
            {preguntas.temas.map((t) => (
              <div className="fila-barra" key={t.tema}>
                <span>{t.tema}</span>
                <div className="pista"><div className="lleno" style={{ width: `${Math.round((t.cantidad / maxTema) * 100)}%` }} /></div>
                <span className="pct">{t.cantidad}</span>
              </div>
            ))}
            <p className="nota">Cantidad de conversaciones en que apareció cada tema.</p>
          </div>
        </>
      )}

      <div className="titulo-accion" style={{ marginTop: 22 }}>
        <div>
          <h2 style={{ margin: 0 }}>Lo que le enseñaste</h2>
          <p className="nota" style={{ marginTop: 4 }}>Un producto nuevo, un lanzamiento o un aviso que tu asistente debe saber.</p>
        </div>
        <button className="btn primario chico" onClick={() => setEditando({})}>+ Enseñarle algo nuevo</button>
      </div>
      <ErrorSeccion error={errorEntradas} />
      {entradas && (
        <div className="tarjeta">
          {entradas.length === 0 ? (
            <div className="vacio-lista">Aún no le enseñas nada. Usa “Enseñarle algo nuevo” para contarle de un lanzamiento o una novedad.</div>
          ) : entradas.map((e) => (
            <div className={`pregunta${!e.activo || vencida(e) ? ' apagado' : ''}`} key={e.id}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ display: 'block' }}>{e.tema}</b>
                  <div className="meta" style={{ margin: '3px 0 0', whiteSpace: 'pre-line' }}>{e.respuesta}</div>
                  <div className="meta" style={{ marginBottom: 0 }}>
                    {vencida(e) ? `Venció el ${fechaCorta(e.venceEn)}` : e.venceEn ? `Vigente hasta el ${fechaCorta(e.venceEn)}` : 'Sin fecha de término'}
                    {e.origen === 'PREGUNTA' ? ' · respuesta a una pregunta' : ''}
                  </div>
                </div>
                <label className="interruptor" title={e.activo ? 'Activo' : 'Apagado'}>
                  <input type="checkbox" checked={e.activo} onChange={() => cambiarActivo(e)} aria-label="Activo" />
                </label>
              </div>
              <div className="acciones" style={{ marginTop: 8 }}>
                <button className="btn chico borde" onClick={() => setEditando(e)}>Editar</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {editando && (
        <EditorConocimiento
          entrada={editando}
          token={token}
          clave={clave}
          onCerrar={() => setEditando(null)}
          onListo={(texto) => { setEditando(null); avisar(texto); cargarEntradas(); cargarPreguntas(); recargar(); }}
        />
      )}
    </>
  );
}

function EditorConocimiento({ entrada, token, clave, onCerrar, onListo }) {
  const nueva = !entrada.id;
  const [tema, setTema] = useState(entrada.tema || '');
  const [respuesta, setRespuesta] = useState(entrada.respuesta || '');
  const [conFecha, setConFecha] = useState(!!entrada.venceEn);
  const [venceEn, setVenceEn] = useState(diaInput(entrada.venceEn));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  async function guardar() {
    setGuardando(true);
    setError('');
    const datos = { tema, respuesta, venceEn: conFecha && venceEn ? venceEn : null };
    try {
      if (nueva) await crearConocimiento(token, clave, datos);
      else await actualizarConocimiento(token, clave, entrada.id, datos);
      onListo(nueva ? 'Listo, tu asistente ya lo sabe' : 'Cambios guardados');
    } catch (e) {
      setError(e.message || 'No se pudo guardar.');
      setGuardando(false);
    }
  }

  async function borrar() {
    if (!window.confirm('¿Borrar esto? Tu asistente dejará de saberlo.')) return;
    try {
      await eliminarConocimiento(token, clave, entrada.id);
      onListo('Borrado');
    } catch (e) {
      setError(e.message || 'No se pudo borrar.');
    }
  }

  return (
    <Hoja abierta onCerrar={onCerrar} titulo={nueva ? 'Enseñarle algo nuevo' : 'Editar lo que sabe'}>
      <label className="campo">
        <span>¿De qué se trata?</span>
        <input value={tema} maxLength={120} placeholder="Ej.: Lanzamiento de tiendas online" onChange={(e) => setTema(e.target.value)} />
      </label>
      <label className="campo">
        <span>Lo que tu asistente debe responder</span>
        <textarea value={respuesta} maxLength={1200} placeholder="Ej.: Desde enero también hacemos tiendas online. Los valores se conversan por WhatsApp." onChange={(e) => setRespuesta(e.target.value)} />
      </label>
      <label className="interruptor" style={{ margin: '8px 0' }}>
        <span>Tiene fecha de término</span>
        <input type="checkbox" checked={conFecha} onChange={(e) => setConFecha(e.target.checked)} />
      </label>
      {conFecha && (
        <label className="campo">
          <span>Vigente hasta (incluido)</span>
          <input type="date" value={venceEn} onChange={(e) => setVenceEn(e.target.value)} />
        </label>
      )}
      <p className="nota">Si contradice algo que tu asistente ya sabía, usará esto.</p>
      {error && <p className="error">{error}</p>}
      <div className="acciones">
        {!nueva && <button className="btn borde peligro" onClick={borrar}>Borrar</button>}
        <button className="btn primario" disabled={guardando || !tema.trim() || respuesta.trim().length < 3 || (conFecha && !venceEn)} onClick={guardar}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </Hoja>
  );
}
