import { useEffect, useState } from 'react';
import {
  fetchPaginasPago, crearPaginaPago, marcarSitioPublicado, anularPaginaPago, marcarPagoManual, deshacerPagoManual,
  marcarContratoPorFuera, guardarDatosContrato, editarMontosPaginaPago,
  fijarPrimerCobroPaginaPago,
  cambiarAvisosCobroPaginaPago,
} from '../../../api/client';

// Página de pago por cliente (pago inicial en 2 partes + mensualidad, con Mercado Pago):
// la tarjeta de cada página con sus acciones y el formulario para crearla. La usan la
// vista "Pagos" y la ficha de Clientes Web. Backend: src/routes/pagosAdmin.js.

const NOMBRE = { INICIAL_1: 'Pago inicial, cuota 1 de 2', INICIAL_2: 'Pago inicial, cuota 2 de 2', MENSUAL: 'Mensualidad' };
// Con una sola cuota inicial, la fila no dice "1 de 2".
const nombreCobro = (tipo, hayParte2) => (tipo === 'INICIAL_1' && !hayParte2 ? 'Pago inicial' : NOMBRE[tipo]);
const soloDigitos = (x) => String(x ?? '').replace(/\D/g, '');
const dosCuotas = (v) => (v.cuotas ?? (Number(v.inicial2) > 0 ? 2 : 1)) === 2;

// Montos del pago inicial (en 1 o 2 cuotas) y de la mensualidad. Lo usan el formulario de
// página nueva y el de editar una ya creada. `bloqueados`: cobros que ya no se pueden cambiar.
function CamposMontos({ v, setV, bloqueados = {} }) {
  const cuotas = dosCuotas(v) ? 2 : 1;
  const fijas = bloqueados.INICIAL_1 || bloqueados.INICIAL_2;
  function cambiarCuotas(n) {
    const total = Number(v.inicial1 || 0) + Number(v.inicial2 || 0);
    if (n === 1) setV({ ...v, cuotas: 1, inicial1: String(total), inicial2: '0' });
    else setV({ ...v, cuotas: 2, inicial1: String(Math.ceil(total / 2)), inicial2: String(Math.floor(total / 2)) });
  }
  const campo = (k, tipo) => ({
    value: v[k], inputMode: 'numeric', disabled: Boolean(bloqueados[tipo]),
    onChange: (e) => setV({ ...v, [k]: soloDigitos(e.target.value) }),
  });
  return (
    <>
      <label>Pago inicial en
        <select value={cuotas} disabled={fijas} onChange={(e) => cambiarCuotas(Number(e.target.value))}>
          <option value={1}>1 cuota</option>
          <option value={2}>2 cuotas (la 2ª al publicar)</option>
        </select>
      </label>
      <label>{cuotas === 2 ? 'Cuota 1 (al contratar)' : 'Pago inicial'}<input {...campo('inicial1', 'INICIAL_1')} /></label>
      {cuotas === 2 && <label>Cuota 2 (al publicar)<input {...campo('inicial2', 'INICIAL_2')} /></label>}
      <label>Mensualidad<input {...campo('mensual', 'MENSUAL')} /></label>
    </>
  );
}

function sumaInicial(v) {
  return Number(v.inicial1 || 0) + (dosCuotas(v) ? Number(v.inicial2 || 0) : 0);
}

// Formulario para cambiar los montos de una página ya creada. Lo pagado no se toca.
function FormEditarMontos({ pagina, token, onListo, onCancelar, setError }) {
  const monto = (tipo) => String(pagina.cobros.find((c) => c.tipo === tipo)?.monto ?? 0);
  const [v, setV] = useState({ inicial1: monto('INICIAL_1'), inicial2: monto('INICIAL_2'), mensual: monto('MENSUAL') });
  const [guardando, setGuardando] = useState(false);
  const bloqueados = Object.fromEntries(pagina.cobros
    .filter((c) => (c.tipo === 'MENSUAL' ? c.estado === 'ACTIVA' && !c.manual : ['PAGADO', 'REVISION'].includes(c.estado)))
    .map((c) => [c.tipo, true]));

  async function guardar(e) {
    e.preventDefault();
    const cuerpo = { inicial1: Number(v.inicial1 || 0), inicial2: dosCuotas(v) ? Number(v.inicial2 || 0) : 0, mensual: Number(v.mensual || 0) };
    const conLink = pagina.cobros.some((c) => c.linkAbierto && !['PAGADO', 'ACTIVA'].includes(c.estado));
    if (conLink && !window.confirm('El cliente ya abrió el pago en Mercado Pago. Se rehace con los montos nuevos; si te pagó por el link anterior, revísalo. ¿Guardar?')) return;
    setGuardando(true);
    setError('');
    try {
      await editarMontosPaginaPago(token, pagina.id, cuerpo);
      await onListo();
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form className="form-vendedor cw-form" onSubmit={guardar}>
      <div className="cw-grilla"><CamposMontos v={v} setV={setV} bloqueados={bloqueados} /></div>
      <p className="texto-ayuda" style={{ marginBottom: 12 }}>
        Total pago inicial {plata(sumaInicial(v), pagina.pais)}. Montos finales, con IVA. Pon 0 en la mensualidad para no cobrarla aquí.
        {Object.keys(bloqueados).length > 0 && ' Lo que ya pagó (o ya activó en Mercado Pago) no se puede cambiar.'}
      </p>
      <div className="cw-acciones">
        <button className="cta-primaria" type="submit" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar montos'}</button>
        <button className="cta-secundaria" type="button" onClick={onCancelar}>Cancelar</button>
      </div>
    </form>
  );
}
const ESTADOS = {
  PAGADO: ['Pagado', 'badge-cw-verde'],
  ACTIVA: ['Activa', 'badge-cw-verde'],
  PENDIENTE: ['Pendiente', 'badge-cw-ambar'],
  VENCIDO: ['Vencido', 'badge-cw-rojo'],
  REVISION: ['En revisión', 'badge-cw-gris'],
  ESPERA: ['Al publicar', 'badge-cw-gris'],
};

export function plata(n, pais = 'CL') {
  return `$${Math.round(n || 0).toLocaleString('es-CL')}${pais === 'CO' ? ' COP' : ''}`;
}
function fecha(iso) {
  return iso ? new Date(iso).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', timeZone: 'America/Santiago' }) : '';
}

function detalle(c) {
  if (c.estado === 'PAGADO') return `${fecha(c.pagadoEn)}${c.medio && c.medio !== 'MERCADOPAGO' ? ` · ${c.medio.toLowerCase()}` : ''}`;
  if (c.estado === 'ACTIVA') return c.manual ? 'por fuera' : [c.proximoCobroEl && `próximo ${fecha(c.proximoCobroEl)}`, `${c.cobrosMensuales || 0} cobradas`].filter(Boolean).join(' · ');
  if (c.estado === 'VENCIDO') return c.diasMora > 0 ? `${c.diasMora} ${c.diasMora === 1 ? 'día' : 'días'} de mora` : 'cobro rechazado hoy';
  if (c.estado === 'PENDIENTE') {
    if (c.tipo === 'MENSUAL' && c.proximoCobroEl) return `primer cobro ${fecha(c.proximoCobroEl)}`;
    return c.venceEl ? `vence ${fecha(c.venceEl)}` : '';
  }
  return '';
}

const hoyChile = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date());

// Pregunta qué día se hizo la transferencia (por defecto hoy); null si cancela o no es válida.
function pedirFechaPago() {
  const hoy = hoyChile();
  const texto = window.prompt('¿Qué día hizo la transferencia? (AAAA-MM-DD)', hoy);
  if (texto === null) return null;
  const dia = texto.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || dia > hoy) {
    window.alert('Fecha no válida: escríbela como AAAA-MM-DD y que no sea futura.');
    return null;
  }
  return dia;
}

// Fecha del primer cobro de la mensualidad; '' vuelve a la regla normal, null si cancela.
function pedirFechaPrimerCobro(actual) {
  const texto = window.prompt('Primer cobro de la mensualidad (AAAA-MM-DD). Déjalo vacío para volver a un mes desde el primer pago.', actual ? String(actual).slice(0, 10) : '');
  if (texto === null) return null;
  const dia = texto.trim();
  if (dia && (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || dia <= hoyChile())) {
    window.alert('Fecha no válida: escríbela como AAAA-MM-DD y que sea futura.');
    return null;
  }
  return dia;
}

const CAMPOS_CONTRATO = [
  ['razonSocial', 'Nombre o razón social'], ['rut', 'RUT'], ['domicilio', 'Domicilio'], ['email', 'Correo'], ['nombre', 'Quién acepta'],
];

export function TarjetaPagina({ pagina, token, onCambio, setError, conNombre = false }) {
  const [copiado, setCopiado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [datos, setDatos] = useState(null); // datos del contrato en edición
  const [editando, setEditando] = useState(false);
  const { cliente } = pagina;

  async function hacer(accion, confirmacion) {
    if (confirmacion && !window.confirm(confirmacion)) return;
    setOcupado(true);
    setError('');
    try {
      await accion();
      await onCambio();
    } catch (err) {
      setError(err.message);
    } finally {
      setOcupado(false);
    }
  }
  async function copiar() {
    try {
      await navigator.clipboard.writeText(pagina.link);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      window.prompt('Copia el enlace:', pagina.link);
    }
  }
  const saludo = `Hola${cliente.contactoNombre ? ` ${cliente.contactoNombre.split(' ')[0]}` : ''}, aquí puedes ver y pagar lo de tu sitio web: ${pagina.link}`;
  const hayParte2 = pagina.cobros.some((c) => c.tipo === 'INICIAL_2');
  const sinActivar = pagina.cobros.find((c) => c.tipo === 'MENSUAL' && c.estado !== 'ACTIVA' && !c.activadaEn);

  return (
    <div className="tarjeta-demo">
      {conNombre && (
        <p>
          <strong>{cliente.negocio}</strong>{cliente.contactoNombre ? ` · ${cliente.contactoNombre}` : ''}
          {pagina.conAtraso && <> <span className="badge-cw-rojo">Atrasado {pagina.diasMora > 0 ? `${pagina.diasMora} d` : 'hoy'}</span></>}
        </p>
      )}
      {pagina.pais === 'CL' && (
        // Casilla "Avisos de cobro" (Rubén, 27-dic): desmarcada, este cliente no recibe los correos de cobro
        // por pago vencido (3, 7, 15 y 30 días) y se cancelan los que estaban programados.
        <label className="texto-ayuda" style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '0 0 8px' }}>
          <input
            type="checkbox"
            checked={pagina.avisosCobro !== false}
            disabled={ocupado}
            onChange={(e) => {
              const activos = e.target.checked;
              hacer(
                () => cambiarAvisosCobroPaginaPago(token, pagina.id, activos),
                activos ? null : '¿Dejar de enviarle los correos de cobro por pago vencido? Se cancelan los que estaban programados.',
              );
            }}
          />
          Avisos de cobro por correo si se atrasa
          {pagina.avisosCobro === false && <span className="badge-cw-gris">Desmarcado</span>}
        </label>
      )}
      {pagina.pais === 'CL' && (
        <p className="texto-ayuda" style={{ margin: '0 0 8px' }}>
          {!pagina.contrato && (
            <>
              <span className="badge-cw-ambar">Contrato sin aceptar</span>{' '}
              <button type="button" className="btn-link" disabled={ocupado} onClick={() => hacer(() => marcarContratoPorFuera(token, pagina.id, true), '¿Ya firmó el contrato o lo aceptó por WhatsApp o correo? Se habilitan los botones de pago.')}>
                Lo aceptó por fuera
              </button>{' '}
              <button type="button" className="btn-link" onClick={() => setDatos(datos ? null : pagina.datosContrato)}>
                {datos ? 'Cerrar' : 'Rellenar sus datos'}
              </button>
            </>
          )}
          {pagina.contrato?.version === 'por-fuera' && (
            <>
              <span className="badge-cw-verde">Contrato aceptado por fuera</span> {fecha(pagina.contrato.aceptadoEn)}{' '}
              <button type="button" className="btn-link" disabled={ocupado} onClick={() => hacer(() => marcarContratoPorFuera(token, pagina.id, false), '¿Quitar la marca de contrato aceptado?')}>
                Deshacer
              </button>
            </>
          )}
          {pagina.contrato && pagina.contrato.version !== 'por-fuera' && (
            <>
              <span className="badge-cw-verde">Contrato aceptado</span> {fecha(pagina.contrato.aceptadoEn)} · {pagina.contrato.nombre} · {pagina.contrato.razonSocial} · RUT {pagina.contrato.rut} · {pagina.contrato.email} · {pagina.contrato.domicilio} · {pagina.contrato.version}
            </>
          )}
        </p>
      )}
      {datos && !pagina.contrato && (
        <form
          className="form-vendedor cw-form"
          onSubmit={(e) => { e.preventDefault(); hacer(async () => { await guardarDatosContrato(token, pagina.id, datos); setDatos(null); }); }}
        >
          <div className="cw-grilla">
            {CAMPOS_CONTRATO.map(([campo, etiqueta]) => (
              <label key={campo}>{etiqueta}<input value={datos[campo]} onChange={(e) => setDatos({ ...datos, [campo]: e.target.value })} /></label>
            ))}
          </div>
          <p className="texto-ayuda" style={{ marginBottom: 12 }}>El cliente los verá escritos en su página y puede corregirlos antes de aceptar.</p>
          <button className="cta-primaria" type="submit" disabled={ocupado}>Guardar datos</button>
        </form>
      )}
      {editando && (
        <FormEditarMontos
          pagina={pagina}
          token={token}
          setError={setError}
          onCancelar={() => setEditando(false)}
          onListo={async () => { setEditando(false); await onCambio(); }}
        />
      )}
      <div className="cw-tabla-scroll">
        <table className="tabla-admin-vendedor">
          <tbody>
            {pagina.cobros.map((c) => (
              <tr key={c.id}>
                <td>{nombreCobro(c.tipo, hayParte2)}</td>
                <td>{plata(c.monto, pagina.pais)}</td>
                <td><span className={ESTADOS[c.estado][1]}>{ESTADOS[c.estado][0]}</span></td>
                <td className="texto-muted">{detalle(c)}</td>
                <td>
                  {c.manual ? (
                    <button type="button" className="btn-link" disabled={ocupado} onClick={() => hacer(() => deshacerPagoManual(token, c.id), '¿Deshacer el pago que marcaste a mano?')}>Deshacer</button>
                  ) : !['PAGADO', 'ACTIVA'].includes(c.estado) && (
                    <button
                      type="button"
                      className="btn-link"
                      disabled={ocupado}
                      onClick={() => {
                        if (c.tipo === 'MENSUAL') {
                          hacer(() => marcarPagoManual(token, c.id, { medio: 'TRANSFERENCIA' }), '¿Este cliente ya paga la mensualidad por fuera de esta página?');
                          return;
                        }
                        // La fecha real de la transferencia decide cuándo se cobra por primera vez la mensualidad.
                        const dia = pedirFechaPago();
                        if (dia) hacer(() => marcarPagoManual(token, c.id, { medio: 'TRANSFERENCIA', fecha: dia }), `¿Marcar ${plata(c.monto, pagina.pais)} como pagado por transferencia el ${dia}?`);
                      }}
                    >
                      {c.tipo === 'MENSUAL' ? 'Paga por fuera' : 'Pagó por transferencia'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="cw-acciones" style={{ alignItems: 'baseline' }}>
        <button type="button" className="cta-secundaria" onClick={copiar}>{copiado ? '¡Copiado!' : 'Copiar enlace'}</button>
        {cliente.telefono && (
          <a className="cta-secundaria" href={`https://wa.me/${cliente.telefono}?text=${encodeURIComponent(saludo)}`} target="_blank" rel="noreferrer">Enviar por WhatsApp</a>
        )}
        <a className="cta-secundaria" href={pagina.link} target="_blank" rel="noreferrer">Ver página</a>
        <button type="button" className="cta-secundaria" disabled={ocupado} onClick={() => setEditando(!editando)}>
          {editando ? 'Cerrar edición' : 'Editar montos y cuotas'}
        </button>
        {sinActivar && (
          <button
            type="button"
            className="cta-secundaria"
            disabled={ocupado}
            onClick={() => {
              const dia = pedirFechaPrimerCobro(sinActivar.proximoCobroEl);
              if (dia !== null) hacer(() => fijarPrimerCobroPaginaPago(token, pagina.id, dia));
            }}
          >
            Fecha del primer cobro
          </button>
        )}
        {pagina.pais === 'CL' && <a className="cta-secundaria" href={`${pagina.link}/contrato`} target="_blank" rel="noreferrer">Ver contrato</a>}
        {hayParte2 && (
          <button
            type="button"
            className="cta-secundaria"
            disabled={ocupado}
            onClick={() => hacer(
              () => marcarSitioPublicado(token, pagina.id, !pagina.sitioPublicadoEn),
              pagina.sitioPublicadoEn ? '¿Quitar la marca de sitio publicado?' : '¿El sitio ya está publicado? Se habilita la parte 2, con 3 días de plazo.',
            )}
          >
            {pagina.sitioPublicadoEn ? 'Quitar "publicado"' : 'Marcar sitio publicado'}
          </button>
        )}
        <button
          type="button"
          className="cta-secundaria"
          style={{ color: 'var(--red)' }}
          disabled={ocupado}
          onClick={() => hacer(
            () => anularPaginaPago(token, pagina.id),
            '¿Anular esta página? El enlace deja de funcionar. Una mensualidad ya activada sigue cobrando: se cancela en Mercado Pago.',
          )}
        >
          Anular
        </button>
      </div>
    </div>
  );
}

export function FormNuevaPagina({ clientes, clienteWebId, montos, token, onCambio, setError }) {
  const [cliente, setCliente] = useState(clienteWebId || '');
  const [pais, setPais] = useState('CL');
  const [valores, setValores] = useState(null);
  const [diasPlazo, setDiasPlazo] = useState(3);
  const [creando, setCreando] = useState(false);
  const def = montos?.[pais];
  const v = valores || (def ? { inicial1: String(def.inicial1), inicial2: String(def.inicial2), mensual: String(def.mensual) } : { inicial1: '', inicial2: '', mensual: '' });

  async function crear(e) {
    e.preventDefault();
    setCreando(true);
    setError('');
    try {
      const n = (x) => Number(x || 0);
      await crearPaginaPago(token, {
        clienteWebId: cliente, pais, inicial1: n(v.inicial1), inicial2: dosCuotas(v) ? n(v.inicial2) : 0, mensual: n(v.mensual), diasPlazo: n(diasPlazo),
      });
      if (!clienteWebId) setCliente('');
      setValores(null);
      await onCambio();
    } catch (err) {
      setError(err.message);
    } finally {
      setCreando(false);
    }
  }

  return (
    <form className="form-vendedor cw-form" onSubmit={crear}>
      <div className="cw-grilla">
        {!clienteWebId && (
          <label>Cliente
            <select value={cliente} onChange={(e) => setCliente(e.target.value)} required>
              <option value="">— Elige —</option>
              {clientes.map((c) => <option key={c.id} value={c.id}>{c.negocio}</option>)}
            </select>
          </label>
        )}
        <label>País
          <select value={pais} onChange={(e) => { setPais(e.target.value); setValores(null); }}>
            <option value="CL">Chile</option>
            <option value="CO">Colombia</option>
          </select>
        </label>
        <CamposMontos v={v} setV={setValores} />
        <label>Plazo cuota 1 (días)<input type="number" min="0" max="60" value={diasPlazo} onChange={(e) => setDiasPlazo(e.target.value)} /></label>
      </div>
      <p className="texto-ayuda" style={{ marginBottom: 12 }}>
        Total pago inicial {plata(sumaInicial(v), pais)}. Montos finales, con IVA. Pon 0 en la mensualidad para no cobrarla aquí. Después de crearla puedes cambiarlos con «Editar montos y cuotas». La mensualidad se cobra por primera vez un mes después del primer pago inicial, aunque el cliente la active más tarde.
      </p>
      <button className="cta-primaria" type="submit" disabled={creando}>{creando ? 'Creando…' : 'Crear página de pago'}</button>
    </form>
  );
}

// Sección dentro de la ficha de Clientes Web.
export function SeccionPaginaPago({ clienteWebId, token, setError }) {
  const [datos, setDatos] = useState(null);
  const cargar = () => fetchPaginasPago(token).then(setDatos).catch((err) => setError(err.message));
  useEffect(() => { cargar(); }, [clienteWebId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!datos) return <p className="texto-ayuda">Cargando…</p>;
  const pagina = datos.paginas.find((p) => p.cliente.id === clienteWebId);
  return pagina
    ? <TarjetaPagina pagina={pagina} token={token} onCambio={cargar} setError={setError} />
    : <FormNuevaPagina clienteWebId={clienteWebId} clientes={[]} montos={datos.montosPorDefecto} token={token} onCambio={cargar} setError={setError} />;
}
