// Visitas a tu sitio (2026-12-23): cuántas personas entran, cuánto se quedan, qué páginas miran
// y de dónde llegan (Google, Instagram, anuncios con sus campañas). Los datos los junta el
// script /chat-web/visitas.js del sitio, sin cookies. Se abre desde Más.
import { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { fetchVisitasCliente } from '../../api/client';
import { ErrorSeccion, fechaCorta } from './comun';

const RANGOS = [
  { dias: 1, nombre: 'Hoy' },
  { dias: 7, nombre: '7 días' },
  { dias: 30, nombre: '30 días' },
];

/** "45 s", "2 min 5 s". */
function duracion(seg) {
  const s = Math.max(0, Math.round(Number(seg) || 0));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? `${m} min ${r} s` : `${m} min`;
}

const nombrePagina = (ruta) => (ruta === '/' ? 'Inicio' : ruta.replace(/^\/|\/$/g, '') || ruta);
const diaSemana = new Intl.DateTimeFormat('es-CL', { weekday: 'short', timeZone: 'UTC' });
const etiquetaDia = (iso, muchos) => {
  const d = new Date(`${iso}T12:00:00Z`);
  return muchos ? String(d.getUTCDate()) : diaSemana.format(d).replace('.', '');
};

function Barras({ filas, total, valor, etiqueta }) {
  const max = Math.max(1, ...filas.map(valor));
  return filas.map((f) => (
    <div className="fila-barra" key={etiqueta(f)}>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{etiqueta(f)}</span>
      <div className="pista"><div className="lleno" style={{ width: `${(valor(f) / max) * 100}%` }} /></div>
      <span className="pct">{total ? valor(f) : ''}</span>
    </div>
  ));
}

export default function Visitas() {
  const { token, clave } = useOutletContext();
  const [dias, setDias] = useState(7);
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let vigente = true;
    setDatos(null);
    setError(null);
    fetchVisitasCliente(token, clave, dias)
      .then((r) => { if (vigente) setDatos(r); })
      .catch((e) => { if (vigente) setError(e); });
    return () => { vigente = false; };
  }, [token, clave, dias]);

  const muchos = (datos?.porDia?.length || 0) > 10;
  const maxDia = Math.max(1, ...(datos?.porDia || []).map((d) => d.personas));

  return (
    <>
      <h1>Visitas a tu sitio</h1>
      <p className="sub">Cuántas personas entran, qué miran y de dónde llegan.</p>

      <div className="segmento" role="tablist" style={{ margin: '14px 0' }}>
        {RANGOS.map((r) => (
          <button key={r.dias} role="tab" aria-selected={dias === r.dias} className={dias === r.dias ? 'activo' : ''} onClick={() => setDias(r.dias)}>{r.nombre}</button>
        ))}
      </div>

      <ErrorSeccion error={error} />
      {!datos && !error && <div className="cargando">Cargando…</div>}

      {datos && !datos.midiendoDesde && (
        <div className="tarjeta relleno vacio-lista">
          Todavía no hay visitas registradas. Se empiezan a contar cuando tu sitio tiene el código de medición; si no lo tiene, pídeselo a Multidigital.
        </div>
      )}

      {datos && datos.midiendoDesde && (
        <>
          <div className="numeros">
            <div className="tarjeta numero"><div className="etq">Personas</div><div className="valor">{datos.personas}</div>
              {datos.ahora > 0 && <div className="delta">{datos.ahora} en el sitio ahora</div>}</div>
            <div className="tarjeta numero"><div className="etq">Tiempo promedio por visita</div><div className="valor" style={{ fontSize: 22 }}>{duracion(datos.segundosPromedio)}</div></div>
            <div className="tarjeta numero"><div className="etq">Páginas vistas</div><div className="valor">{datos.paginasVistas}</div>
              <div className="delta igual">{datos.paginasPorVisita} por visita</div></div>
          </div>

          {dias > 1 && (
            <div className="tarjeta relleno" style={{ marginTop: 14 }}>
              <h2>Personas por día</h2>
              <div className="grafico" style={{ gap: muchos ? 3 : 10 }}>
                {datos.porDia.map((d) => (
                  <div className="barra-col" key={d.dia} title={`${fechaCorta(`${d.dia}T12:00:00Z`)}: ${d.personas}`}>
                    {!muchos && <span className="val">{d.personas}</span>}
                    <div className="barra" style={{ height: `${(d.personas / maxDia) * 100}%` }} />
                  </div>
                ))}
              </div>
              <div className="ejes" style={{ gap: muchos ? 3 : 10 }}>
                {datos.porDia.map((d, i) => <span key={d.dia}>{!muchos || i % 5 === 0 || i === datos.porDia.length - 1 ? etiquetaDia(d.dia, muchos) : ''}</span>)}
              </div>
            </div>
          )}

          <div className="tarjeta relleno" style={{ marginTop: 14 }}>
            <h2>De dónde llegan</h2>
            {datos.canales.length ? (
              <Barras filas={datos.canales} total={datos.visitas} valor={(c) => c.visitas}
                etiqueta={(c) => (c.pagadas ? `${c.nombre} · ${c.pagadas === c.visitas ? 'anuncio' : `${c.pagadas} por anuncio`}` : c.nombre)} />
            ) : <p className="nota">Sin visitas en este período.</p>}
            <p className="nota">“Directo” es quien escribió la dirección o abrió un link guardado. Se cuenta cada visita por cómo llegó.</p>
          </div>

          {datos.campanas.length > 0 && (
            <div className="tarjeta relleno" style={{ marginTop: 14 }}>
              <h2>Campañas y anuncios</h2>
              {datos.campanas.map((c) => (
                <div className="dato" key={`${c.canal}|${c.campana}|${c.anuncio || ''}`}>
                  <span>{c.campana}{c.anuncio ? ` · ${c.anuncio}` : ''}<br /><small style={{ color: 'var(--texto-3)' }}>{c.canal}{c.pagado ? ' · anuncio' : ''}</small></span>
                  <span>{c.visitas} {c.visitas === 1 ? 'visita' : 'visitas'}</span>
                </div>
              ))}
            </div>
          )}

          <div className="tarjeta relleno" style={{ marginTop: 14 }}>
            <h2>Páginas más vistas</h2>
            {datos.paginas.length ? datos.paginas.map((p) => (
              <div className="dato" key={p.ruta}>
                <span>{nombrePagina(p.ruta)}</span>
                <span>{p.vistas} · {duracion(p.segundosPromedio)}</span>
              </div>
            )) : <p className="nota">Sin visitas en este período.</p>}
            <p className="nota">Veces que se abrió cada página y tiempo promedio en ella.</p>
          </div>

          <div className="tarjeta relleno" style={{ marginTop: 14 }}>
            <h2>Desde qué equipo</h2>
            <Barras filas={[{ n: 'Celular', v: datos.dispositivos.celular }, { n: 'Computador', v: datos.dispositivos.computador }]}
              total={datos.visitas} valor={(f) => f.v} etiqueta={(f) => f.n} />
          </div>

          <p className="nota">
            Midiendo desde el {fechaCorta(datos.midiendoDesde)}. Sin cookies: una persona que vuelve otro día cuenta de nuevo.
            Para que tus propias visitas no cuenten, abre una vez tu sitio con #yo al final del link en cada navegador que uses.
          </p>
        </>
      )}
    </>
  );
}
