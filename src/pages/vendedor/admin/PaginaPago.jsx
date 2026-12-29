import { useEffect, useState } from 'react';
import {
  fetchPaginasPago, crearPaginaPago, marcarSitioPublicado, anularPaginaPago, marcarPagoManual, deshacerPagoManual,
  marcarContratoPorFuera, guardarDatosContrato, editarMontosPaginaPago,
  fijarPrimerCobroPaginaPago,
  cambiarAvisosCobroPaginaPago,
  guardarServiciosPaginaPago,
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
// `propuesta` (29-dic): montos con IVA que suman los servicios contratados, para revisarlos antes de guardar.
function FormEditarMontos({ pagina, token, onListo, onCancelar, setError, propuesta }) {
  const monto = (tipo) => String(pagina.cobros.find((c) => c.tipo === tipo)?.monto ?? 0);
  const [v, setV] = useState(() => {
    const actual = { inicial1: monto('INICIAL_1'), inicial2: monto('INICIAL_2'), mensual: monto('MENSUAL') };
    if (!propuesta) return actual;
    const dos = Number(actual.inicial2) > 0;
    return {
      cuotas: dos ? 2 : 1,
      inicial1: String(dos ? Math.ceil(propuesta.inicial / 2) : propuesta.inicial),
      inicial2: String(dos ? Math.floor(propuesta.inicial / 2) : 0),
      mensual: String(propuesta.mensual),
    };
  });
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

// ---------- Servicios contratados (Anexo 1 del contrato V10, Rubén 29-dic) ----------
// Cada servicio se marca Sí o No con su valor neto acordado con ese cliente. Guardarlo no cambia los
// cobros: si la suma no calza con la página, se ofrece pasarla a "Editar montos y cuotas".
const PERIODICIDADES = { MENSUAL: 'Mensual', ANUAL: 'Anual', PRIMER_ANIO: 'Primer año', UNICO: 'Una vez' };
const conIva = (n) => Math.round(Number(n || 0) * 1.19);

// Misma cuenta que calcularAnexo del backend (src/lib/anexoServicios.js): lo que está en meses gratis,
// o con fecha de inicio posterior al inicio del contrato, no entra al primer pago ni a la mensualidad
// inicial (Rubén, 29-dic, Mezam: la app con inicio 4 meses después se paga desde el mes 5).
const mesesEntre = (desde, hasta) => {
  const [y1, m1, d1] = desde.split('-').map(Number);
  const [y2, m2, d2] = hasta.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
};
const diaChile = (f) => (f ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date(f)) : '');
function sumarServicios(items, desde) {
  const si = items.filter((x) => x.contrata);
  const base = [...si.map((x) => x.inicio).filter(Boolean), diaChile(desde)].filter(Boolean).sort()[0];
  const gratis = (x) => Math.max(Number(x.mesesGratis || 0), base && x.inicio ? Math.max(0, mesesEntre(base, x.inicio)) : 0);
  const suma = (lista) => lista.reduce((t, x) => t + Number(x.valor || 0), 0);
  const mensuales = si.filter((x) => x.periodicidad === 'MENSUAL');
  const alMes = (mes) => suma(mensuales.filter((x) => gratis(x) < mes));
  const mensual = suma(mensuales);
  const inicialMes = alMes(1);
  const otros = suma(si.filter((x) => x.periodicidad !== 'MENSUAL' && !gratis(x)));
  const meses = [...new Set(mensuales.filter((x) => gratis(x) > 0 && Number(x.valor) > 0).map((x) => gratis(x) + 1))].sort((a, b) => a - b);
  return {
    mensualNeto: mensual,
    mensualInicialNeto: inicialMes,
    mensualInicialConIva: conIva(inicialMes),
    inicialNeto: inicialMes + otros,
    inicialConIva: conIva(inicialMes + otros),
    subidas: meses.map((desdeMes) => ({ desdeMes, mensualNeto: alMes(desdeMes) })),
  };
}
const textoSubidas = (subidas) => subidas.map((x) => `desde el mes ${x.desdeMes}, ${plata(x.mensualNeto)} + IVA`).join('; ');

function FormServicios({ pagina, token, onListo, onCancelar, setError }) {
  const s = pagina.servicios;
  const [items, setItems] = useState(() => s.anexo.items.map((x) => ({ ...x, valor: String(x.valor ?? 0) })));
  const [permanencia, setPermanencia] = useState(s.anexo.permanenciaMeses ? String(s.anexo.permanenciaMeses) : '');
  const [compra, setCompra] = useState(s.anexo.valorCompra ? String(s.anexo.valorCompra) : '');
  const [guardando, setGuardando] = useState(false);
  const suma = sumarServicios(items, pagina.creadoEn);
  const cambiar = (clave, campo, valor) => setItems(items.map((x) => (x.clave === clave ? { ...x, [campo]: valor } : x)));

  async function guardar(e) {
    e.preventDefault();
    if (pagina.contrato && s.contratoConAnexo && !window.confirm('El cliente ya aceptó el contrato. Los cambios quedan como un anexo nuevo que debe aceptar en su página. ¿Guardar?')) return;
    setGuardando(true);
    setError('');
    try {
      await guardarServiciosPaginaPago(token, pagina.id, {
        items: items.map((x) => ({ ...x, valor: Number(x.valor || 0), mesesGratis: Number(x.mesesGratis || 0) })), // el backend ignora nombre, cláusula y planes
        permanenciaMeses: permanencia,
        valorCompra: compra,
      });
      await onListo();
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form className="form-vendedor cw-form" onSubmit={guardar}>
      {items.map((x) => (
        <fieldset key={x.clave} style={{ border: '1px solid var(--line, #e5e0d3)', borderRadius: 12, padding: '10px 12px', margin: '0 0 10px', opacity: x.contrata ? 1 : 0.65 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, margin: 0 }}>
            <input type="checkbox" checked={x.contrata} onChange={(e) => cambiar(x.clave, 'contrata', e.target.checked)} />
            {x.nombre} <span className="texto-muted" style={{ fontWeight: 400 }}>cl. {x.clausula}</span>
          </label>
          {x.contrata && (
            <div className="cw-grilla" style={{ marginTop: 8 }}>
              <label>Plan o detalle
                {x.planes
                  ? (
                    <select value={x.plan} onChange={(e) => cambiar(x.clave, 'plan', e.target.value)}>
                      {!x.planes.includes(x.plan) && x.plan && <option value={x.plan}>{x.plan}</option>}
                      {x.planes.map((p) => <option key={p} value={p}>{p}</option>)}
                    </select>
                  )
                  : <input value={x.plan} maxLength={160} onChange={(e) => cambiar(x.clave, 'plan', e.target.value)} />}
              </label>
              <label>Valor neto (0 = incluido)
                <input inputMode="numeric" value={x.valor} onChange={(e) => cambiar(x.clave, 'valor', soloDigitos(e.target.value))} />
              </label>
              <label>Meses gratis (no entran al primer pago)
                <input inputMode="numeric" value={x.mesesGratis ? String(x.mesesGratis) : ''} placeholder="0" onChange={(e) => cambiar(x.clave, 'mesesGratis', soloDigitos(e.target.value))} />
              </label>
              <label>Periodicidad
                <select value={x.periodicidad} onChange={(e) => cambiar(x.clave, 'periodicidad', e.target.value)}>
                  {Object.entries(PERIODICIDADES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                </select>
              </label>
              {['hosting', 'dominio', 'hostingApp'].includes(x.clave) && (
                <label>Renovación<input value={x.renovacion} maxLength={160} placeholder="Ej.: 0,9 UF al año" onChange={(e) => cambiar(x.clave, 'renovacion', e.target.value)} /></label>
              )}
              <label>Inicio (si parte después, no entra al primer pago)<input type="date" value={x.inicio} onChange={(e) => cambiar(x.clave, 'inicio', e.target.value)} /></label>
              <label>Condiciones especiales<input value={x.condiciones} maxLength={160} placeholder="Opcional" onChange={(e) => cambiar(x.clave, 'condiciones', e.target.value)} /></label>
            </div>
          )}
        </fieldset>
      ))}
      <div className="cw-grilla">
        <label>Permanencia mínima (meses)<input inputMode="numeric" value={permanencia} placeholder="Ninguna" onChange={(e) => setPermanencia(soloDigitos(e.target.value))} /></label>
        <label>Valor de compra del sitio (neto)<input inputMode="numeric" value={compra} placeholder="Sin definir" onChange={(e) => setCompra(soloDigitos(e.target.value))} /></label>
      </div>
      <p className="texto-ayuda" style={{ marginBottom: 12 }}>
        Mensualidad {plata(suma.mensualInicialNeto)} + IVA ({plata(suma.mensualInicialConIva)}){suma.subidas.length > 0 && `; ${textoSubidas(suma.subidas)}`}.
        {' '}Primer pago {plata(suma.inicialNeto)} + IVA ({plata(suma.inicialConIva)}): el primer mes más lo anual y lo de una vez, sin lo que está en meses gratis.
        {' '}Valores netos. Guardar no cambia los cobros de la página.
      </p>
      <div className="cw-acciones">
        <button className="cta-primaria" type="submit" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar servicios'}</button>
        <button className="cta-secundaria" type="button" onClick={onCancelar}>Cancelar</button>
      </div>
    </form>
  );
}

// Resumen de los servicios bajo los datos del contrato, y aviso si la mensualidad no calza.
function ResumenServicios({ pagina, onUsarMontos, onEditarServicios }) {
  const s = pagina.servicios;
  if (!s) return null;
  // 29-dic (caso Mezam): sin servicios guardados el contrato no muestra anexo y el cliente no puede aceptarlo.
  if (!s.guardados && !pagina.contrato) {
    return (
      <p className="texto-ayuda" style={{ margin: '0 0 8px' }}>
        <span className="badge-cw-ambar">Faltan los servicios contratados</span>{' '}
        El cliente no puede aceptar el contrato hasta que los guardes.{' '}
        <button type="button" className="btn-link" onClick={onEditarServicios}>Cargar servicios</button>
      </p>
    );
  }
  const si = s.anexo.items.filter((x) => x.contrata);
  const mensual = pagina.cobros.find((c) => c.tipo === 'MENSUAL');
  const c = s.calculo;
  const mensualInicial = c.mensualInicialConIva ?? c.mensualConIva;
  const subidas = c.subidas || [];
  const noCalza = s.guardados && mensual && !['ACTIVA'].includes(mensual.estado) && mensual.monto !== mensualInicial;
  return (
    <p className="texto-ayuda" style={{ margin: '0 0 8px' }}>
      <strong>Servicios:</strong> {si.map((x) => {
        const n = (c.sinCobro || {})[x.clave] || x.mesesGratis || 0;
        return n ? `${x.nombre} (${n} ${n === 1 ? 'mes' : 'meses'} sin cobro)` : x.nombre;
      }).join(', ') || 'ninguno'}
      {' '}· {plata(c.mensualInicialNeto ?? c.mensualNeto)} + IVA al mes{subidas.length > 0 && `; ${textoSubidas(subidas)}`}
      {!s.guardados && <> <span className="badge-cw-gris">Sin guardar: valores de lista</span></>}
      {s.anexoPendiente && <> <span className="badge-cw-ambar">Anexo nuevo sin aceptar</span></>}
      {!s.contratoConAnexo && <> <span className="badge-cw-gris">Aceptó la V9: el anexo es solo interno</span></>}
      {subidas.length > 0 && mensual && (
        <><br />Cuando terminen los meses gratis, hay que subir la mensualidad a mano en "Editar montos y cuotas".</>
      )}
      {noCalza && (
        <>
          <br />La mensualidad de la página es {plata(mensual.monto)} y los servicios suman {plata(mensualInicial)} con IVA.{' '}
          <button type="button" className="btn-link" onClick={onUsarMontos}>Pasar a montos y cuotas</button>
        </>
      )}
    </p>
  );
}

const CAMPOS_CONTRATO = [
  ['razonSocial', 'Nombre o razón social'], ['rut', 'RUT'], ['domicilio', 'Domicilio'], ['email', 'Correo'], ['nombre', 'Quién acepta'],
];

export function TarjetaPagina({ pagina, token, onCambio, setError, conNombre = false }) {
  const [copiado, setCopiado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [datos, setDatos] = useState(null); // datos del contrato en edición
  const [editando, setEditando] = useState(false);
  const [propuesta, setPropuesta] = useState(null); // montos que suman los servicios, para "Editar montos y cuotas"
  const [editandoServicios, setEditandoServicios] = useState(false);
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
      {pagina.pais === 'CL' && (
        <ResumenServicios
          pagina={pagina}
          onUsarMontos={() => {
            const c = pagina.servicios.calculo;
            setPropuesta({ mensual: c.mensualInicialConIva ?? c.mensualConIva, inicial: c.inicialConIva });
            setEditandoServicios(false);
            setEditando(true);
          }}
          onEditarServicios={() => { setEditando(false); setEditandoServicios(true); }}
        />
      )}
      {editandoServicios && (
        <FormServicios
          pagina={pagina}
          token={token}
          setError={setError}
          onCancelar={() => setEditandoServicios(false)}
          onListo={async () => { setEditandoServicios(false); await onCambio(); }}
        />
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
          key={propuesta ? `p${propuesta.mensual}-${propuesta.inicial}` : 'actual'}
          pagina={pagina}
          token={token}
          setError={setError}
          propuesta={propuesta}
          onCancelar={() => { setEditando(false); setPropuesta(null); }}
          onListo={async () => { setEditando(false); setPropuesta(null); await onCambio(); }}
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
        <a className="cta-secundaria" href={pagina.link} target="_blank" rel="noreferrer">Ver página</a>
        {pagina.pais === 'CL' && pagina.servicios && (
          <button type="button" className="cta-secundaria" disabled={ocupado} onClick={() => setEditandoServicios(!editandoServicios)}>
            {editandoServicios ? 'Cerrar servicios' : 'Servicios contratados'}
          </button>
        )}
        <button type="button" className="cta-secundaria" disabled={ocupado} onClick={() => { setPropuesta(null); setEditando(!editando); }}>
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
