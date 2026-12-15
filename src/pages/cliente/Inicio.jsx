// Inicio del panel de clientes: cómo va el mes, qué está pendiente y los últimos 6 meses.
import { Link, useOutletContext } from 'react-router-dom';

function Delta({ actual, anterior }) {
  if (!anterior && !actual) return <div className="delta igual">Sin datos el mes pasado</div>;
  if (!anterior) return <div className="delta">Nuevo este mes</div>;
  const pct = Math.round(((actual - anterior) / anterior) * 100);
  if (pct === 0) return <div className="delta igual">Igual que el mes pasado</div>;
  return <div className={`delta${pct < 0 ? ' baja' : ''}`}>{pct > 0 ? '▲' : '▼'} {Math.abs(pct)}% vs. mes pasado</div>;
}

export default function Inicio() {
  const { resumen } = useOutletContext();
  const { mes, historial, pendientes } = resumen;
  const maximo = Math.max(1, ...historial.map((h) => h.contactos));
  const usoPct = mes.tope ? Math.min(100, Math.round((mes.conversaciones / mes.tope) * 100)) : 0;
  const hora = Number(new Intl.DateTimeFormat('es-CL', { timeZone: 'America/Santiago', hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
  const saludo = hora < 12 ? 'Buenos días' : hora < 20 ? 'Buenas tardes' : 'Buenas noches';

  const items = [];
  if (pendientes.contactosNuevos > 0) {
    items.push({ a: '/cliente/contactos', ico: '💬', fondo: 'var(--marca-suave)', titulo: `${pendientes.contactosNuevos} ${pendientes.contactosNuevos === 1 ? 'contacto nuevo' : 'contactos nuevos'}`, texto: 'Personas que dejaron sus datos y aún no gestionas' });
  }
  if (pendientes.preguntasSinResponder > 0) {
    items.push({ a: '/cliente/asistente', ico: '❓', fondo: 'var(--aviso-suave)', titulo: `${pendientes.preguntasSinResponder} ${pendientes.preguntasSinResponder === 1 ? 'pregunta' : 'preguntas'} sin respuesta`, texto: 'Respóndelas y tu asistente las sabrá desde ahora' });
  }
  if (usoPct >= 80) {
    items.push({ a: '/cliente/asistente', ico: '📈', fondo: 'var(--info-suave)', titulo: `Llevas ${mes.conversaciones} de ${mes.tope} conversaciones`, texto: 'Tu plan del mes está por completarse' });
  }

  return (
    <>
      <h1>{saludo}</h1>
      <p className="sub">Así va tu sitio este mes.</p>

      <div className="numeros">
        <div className="tarjeta numero">
          <div className="etq">Conversaciones con tu asistente</div>
          <div className="valor">{mes.conversaciones}</div>
          <Delta actual={mes.conversaciones} anterior={mes.conversacionesAnterior} />
        </div>
        <div className="tarjeta numero">
          <div className="etq">Personas que dejaron sus datos</div>
          <div className="valor">{mes.contactos}</div>
          <Delta actual={mes.contactos} anterior={mes.contactosAnterior} />
        </div>
        <div className="tarjeta numero">
          <div className="etq">Por gestionar</div>
          <div className="valor">{pendientes.contactosNuevos}</div>
          <div className="delta igual">Contactos nuevos</div>
        </div>
      </div>

      <h2>Pendientes</h2>
      <div className="tarjeta">
        {items.length === 0 ? (
          <div className="vacio-lista">Todo al día. Cuando alguien deje sus datos, aparece aquí.</div>
        ) : items.map((it) => (
          <Link key={it.titulo} className="pendiente" to={it.a}>
            <div className="ico" style={{ background: it.fondo }}>{it.ico}</div>
            <div className="txt"><b>{it.titulo}</b><span>{it.texto}</span></div>
            <span className="flecha">›</span>
          </Link>
        ))}
      </div>

      <div className="rejilla r2" style={{ marginTop: 22 }}>
        <div className="tarjeta relleno">
          <h3>Contactos por mes</h3>
          <div className="grafico" style={{ marginTop: 12 }}>
            {historial.map((h) => (
              <div className="barra-col" key={h.etiqueta} title={`${h.contactos} contactos, ${h.conversaciones} conversaciones`}>
                <span className="val">{h.contactos}</span>
                <div className="barra" style={{ height: `${Math.round((h.contactos / maximo) * 100)}%` }} />
              </div>
            ))}
          </div>
          <div className="ejes">{historial.map((h) => <span key={h.etiqueta}>{h.etiqueta}</span>)}</div>
          <p className="nota">Formulario del sitio y chat del asistente.</p>
        </div>
        <div className="tarjeta relleno">
          <h3>Uso de tu asistente</h3>
          <div className="medidor"><div style={{ width: `${usoPct}%` }} /></div>
          <p style={{ fontSize: 14 }}><b>{mes.conversaciones}</b> de {mes.tope} conversaciones este mes</p>
          <p className="nota">Las conversaciones ya iniciadas siguen aunque llegues al tope. El contador vuelve a cero el día 1.</p>
        </div>
      </div>
    </>
  );
}
