import { useEffect, useState } from 'react';
import { Outlet, NavLink, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { fetchEstadoSuscripcion, fetchConversacionesPendientesCount, fetchInfoNegocio, fetchProfesionales } from '../api/client';

const MS_ENTRE_CONSULTAS_PENDIENTES = 30_000;

export default function AdminLayout() {
  const { usuario, token, cerrarSesion } = useAuth();
  const { pathname } = useLocation();
  const esCatalogoRotativo = usuario?.empresaModoOperacion === 'CATALOGO_ROTATIVO';
  // "Configuración de agenda" edita UNA sola agenda (el primer profesional), así
  // que con varios profesionales confunde: todo eso se hace en "Profesionales".
  // Se oculta en los planes multi-profesional (B, C y D -- D faltaba) y, sin plan
  // (prueba, exentos, demos), cuando la empresa ya tiene más de un profesional.
  // Plan A la sigue viendo: ahí "Profesionales" es solo lectura.
  const esPlanMultiProfesional = ['PLAN_B', 'PLAN_C', 'PLAN_D'].includes(usuario?.plan);
  const [variasAgendas, setVariasAgendas] = useState(false);
  useEffect(() => {
    if (!token || usuario?.plan || esCatalogoRotativo) return;
    fetchProfesionales(token)
      .then((data) => setVariasAgendas((data.profesionales || []).length > 1))
      .catch(() => {}); // si falla, el menú queda como siempre
  }, [token, usuario?.plan, esCatalogoRotativo]);
  const ocultarConfiguracionAgenda = esPlanMultiProfesional || (!usuario?.plan && variasAgendas);

  // null = sin aviso (o todavía dentro de las primeras 12h desde que activó
  // la cuenta) — 'verde'/'amarillo'/'rojo' según cuántos días lleva sin pagar.
  const [avisoPagoNivel, setAvisoPagoNivel] = useState(null);
  // A diferencia del banner, el botón del menú no espera las 12h — aparece
  // apenas la Suscripcion queda en PENDIENTE_PAGO y desaparece al pagar.
  const [pendientePago, setPendientePago] = useState(false);
  // Cobro fallido de una suscripción ya activa (política de impago): null o
  // { etapa: 'AVISO' | 'ULTIMO_AVISO' | 'PAUSADO', fechaCorte }. Lo calcula el
  // backend para que la franja diga lo mismo que el correo que recibió el cliente.
  const [impago, setImpago] = useState(null);

  useEffect(() => {
    if (!token) return;
    fetchEstadoSuscripcion(token)
      .then((data) => {
        setAvisoPagoNivel(data.avisoPagoNivel);
        setPendientePago(data.estado === 'PENDIENTE_PAGO');
        setImpago(data.impago || null);
      })
      .catch(() => {}); // si falla la consulta, simplemente no se muestra el banner/botón
  }, [token]);

  // Solo para mostrar/ocultar el ítem del menú — si el negocio no activó
  // marketing, "Opt-in marketing" no tiene nada útil que mostrarle.
  const [usaOptInMarketing, setUsaOptInMarketing] = useState(false);
  useEffect(() => {
    if (!token) return;
    fetchInfoNegocio(token)
      .then((data) => setUsaOptInMarketing(!!data.usaOptInMarketing))
      .catch(() => {}); // ej. rol sin permiso para /empresa/info — se oculta por defecto
  }, [token]);

  // Conversaciones pausadas esperando intervención humana (bot en pausa
  // porque el cliente pidió hablar con alguien, o un humano ya intervino) —
  // se sondea cada 30s mientras el panel está abierto, no solo al montar,
  // para que el aviso desaparezca solo cuando se resuelva.
  const [conversacionesPendientes, setConversacionesPendientes] = useState(0);
  useEffect(() => {
    if (!token || !usuario?.empresaId) return;
    let cancelado = false;
    const consultar = () => {
      fetchConversacionesPendientesCount(token, usuario.empresaId)
        .then((data) => { if (!cancelado) setConversacionesPendientes(data.pendientes || 0); })
        .catch(() => {}); // si falla, simplemente no se actualiza el badge esta vuelta
    };
    consultar();
    const intervalo = setInterval(consultar, MS_ENTRE_CONSULTAS_PENDIENTES);
    return () => { cancelado = true; clearInterval(intervalo); };
  }, [token, usuario?.empresaId]);

  const TEXTO_AVISO = {
    verde: 'Tu suscripción está pendiente de pago — el acceso sigue habilitado, pero para no perder el servicio activa tu plan cuanto antes.',
    amarillo: 'Tu suscripción sigue pendiente de pago. Actívala pronto para no perder el acceso al sistema.',
    rojo: 'Tu suscripción lleva varios días pendiente de pago — activa tu plan ahora para no perder el acceso al sistema.',
  };

  const fechaCorteTexto = impago?.fechaCorte
    ? new Intl.DateTimeFormat('es-CL', { timeZone: 'America/Santiago', day: 'numeric', month: 'long' }).format(new Date(impago.fechaCorte))
    : null;
  const TEXTO_IMPAGO = {
    AVISO: `No pudimos cobrar tu mensualidad. Tu servicio sigue funcionando, pero se pausará el ${fechaCorteTexto} si no se regulariza el pago.`,
    ULTIMO_AVISO: `Último aviso: tu servicio se pausará el ${fechaCorteTexto} por un pago pendiente.`,
    PAUSADO: 'Servicio pausado por pago pendiente: el asistente no responde y no puedes crear registros nuevos (sí puedes ver y editar tus datos).',
  };
  const NIVEL_IMPAGO = { AVISO: 'amarillo', ULTIMO_AVISO: 'rojo', PAUSADO: 'rojo' };
  // Un mismo espacio para una sola franja: el impago (cliente que ya pagaba) y
  // el aviso de plan pendiente (cliente nuevo) nunca coinciden, pero si llegaran
  // a hacerlo manda el impago, que es el más urgente.
  const hayFranjaImpago = !!impago && (impago.etapa === 'PAUSADO' || !!fechaCorteTexto);
  const hayBanner = hayFranjaImpago || !!avisoPagoNivel;

  return (
    <div className={hayBanner ? 'layout layout-con-banner' : 'layout'}>
      {hayFranjaImpago ? (
        <div className={`banner-pago-pendiente banner-pago-${NIVEL_IMPAGO[impago.etapa]}`}>
          <span className="banner-pago-icono">⚠️</span>
          {TEXTO_IMPAGO[impago.etapa]}
          <a href="mailto:contacto@multidigital.cl?subject=Pago%20pendiente%20TotemSystem">Regularizar pago →</a>
        </div>
      ) : avisoPagoNivel && (
        <div className={`banner-pago-pendiente banner-pago-${avisoPagoNivel}`}>
          <span className="banner-pago-icono">⚠️</span>
          {TEXTO_AVISO[avisoPagoNivel]}
          <a href="/suscripcion/elegir-plan">Activar plan →</a>
        </div>
      )}
      <aside className="sidebar">
        <div className="sidebar-brand">
          Totem<span className="accent">system</span>
        </div>
        <nav>
          {(!usuario?.panelReservas || !usuario?.panelReducido) && !usuario?.panelHorasBox && <NavLink to="/admin" end>Dashboard</NavLink>}
          {usuario?.panelHorasBox ? (
            // Centro que arrienda boxes por hora (2026-12-29): solo la pantalla para tachar horas.
            <NavLink to="/admin/horas-box">Horas de los boxes</NavLink>
          ) : usuario?.panelReservas ? (
            <>
              <NavLink to="/admin/reservas">Reservas</NavLink>
              {/* Cliente real con reservas (2026-12-30, Visita Quillón); la demo sigue reducida. */}
              {!usuario?.panelReducido && (
                <>
                  <NavLink to="/admin/informacion-negocio">Información del negocio</NavLink>
                  <NavLink to="/admin/catalogo-visual">Catálogo visual</NavLink>
                </>
              )}
            </>
          ) : usuario?.panelReducido ? (
            // Demo de un prospecto con agenda propia: solo lo de su agenda.
            <>
              <NavLink to="/admin/tabla-citas">Tabla de citas</NavLink>
              {!ocultarConfiguracionAgenda && (
                <NavLink to="/admin/configuracion-agenda">Configuración de agenda</NavLink>
              )}
              <NavLink to="/admin/clientes">Clientes</NavLink>
            </>
          ) : esCatalogoRotativo ? (
            <>
              <NavLink to="/admin/pedidos">Pedidos de hoy</NavLink>
              <NavLink to="/admin/campanas">Campañas</NavLink>
              <NavLink to="/admin/productos">Productos</NavLink>
            </>
          ) : (
            <>
              <NavLink to="/admin/tabla-citas">Tabla de citas</NavLink>
              <NavLink to="/admin/informacion-negocio">Información del negocio</NavLink>
              {!ocultarConfiguracionAgenda && (
                <NavLink to="/admin/configuracion-agenda">Configuración de agenda</NavLink>
              )}
              <NavLink to="/admin/clientes">Pacientes / Clientes</NavLink>
              {/* Restringido a LuxVision a propósito (decisión 2026-09-06): recién
                  se está probando el comportamiento real del envío y su costo
                  (ver plantilla recordatorio_control_anual, categoría Marketing
                  de Meta) -- se abre a cualquier óptica una vez que eso se
                  entienda mejor. Cambiar/quitar este chequeo cuando corresponda. */}
              {usuario?.empresaId === 'e277ea9e-5793-468c-aa96-e4a2f7457201' && (
                <NavLink to="/admin/recordatorio-control-anual">Recordatorio control anual</NavLink>
              )}
              {usaOptInMarketing && (
                <NavLink to="/admin/opt-in">Opt-in marketing</NavLink>
              )}
              <NavLink to="/admin/profesionales">Profesionales</NavLink>
              {/* <NavLink to="/admin/campanas">Campañas</NavLink> */}
              <NavLink to="/admin/chats" className="nav-item-con-badge">
                Chats en vivo
                {conversacionesPendientes > 0 && (
                  <span className="badge-alerta" title="Esperando intervención humana">{conversacionesPendientes}</span>
                )}
              </NavLink>
              <NavLink to="/admin/catalogo-visual">Catálogo visual</NavLink>
            </>
          )}
          {/* Con WhatsApp ya conectado sigue visible (2026-12-24): desde ahí se agrega un
              segundo número para el mismo asistente y la misma agenda. */}
          {!usuario?.panelReducido && !usuario?.panelHorasBox && (
            <NavLink to="/admin/conectar-whatsapp">{usuario?.whatsappConectado ? 'Números de WhatsApp' : 'Conectar WhatsApp'}</NavLink>
          )}
          {/* Instagram Direct como canal nuevo (2026-09-08): arquitectura general,
              pero habilitada y visible solo para LuxVision por ahora — mismo
              patrón cauteloso que el recordatorio de control anual de arriba. */}
          {usuario?.empresaId === 'e277ea9e-5793-468c-aa96-e4a2f7457201' && (
            <NavLink to="/admin/conectar-instagram">Conectar Instagram</NavLink>
          )}
          {/* Messenger (Facebook) como canal nuevo (2026-09-09), mismo patrón
              cauteloso que Instagram — ver ConectarFacebook.jsx. */}
          {usuario?.empresaId === 'e277ea9e-5793-468c-aa96-e4a2f7457201' && (
            <NavLink to="/admin/conectar-facebook">Conectar Messenger</NavLink>
          )}
          {pendientePago && (
            <NavLink to="/suscripcion/elegir-plan" className="nav-suscribir-plan">Suscribir plan</NavLink>
          )}
        </nav>
        <div className="sidebar-footer">
          <div className="usuario-info">
            <strong>{usuario?.nombre}</strong>
            <span>{usuario?.empresaNombre}</span>
          </div>
          <button className="btn-salir" onClick={cerrarSesion}>Cerrar sesión</button>
        </div>
      </aside>
      <main className="contenido">
        {/* La demo de reservas no tiene Dashboard; el cliente real ve el de reservas (App.jsx). */}
        {usuario?.panelHorasBox && /^\/admin\/?$/.test(pathname) ? <Navigate to="/admin/horas-box" replace />
          : usuario?.panelReservas && usuario?.panelReducido && /^\/admin\/?$/.test(pathname) ? <Navigate to="/admin/reservas" replace /> : <Outlet />}
      </main>
    </div>
  );
}