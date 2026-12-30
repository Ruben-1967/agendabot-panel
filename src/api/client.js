const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

/**
 * Wrapper simple sobre fetch. Agrega el token JWT si existe y
 * lanza un error legible cuando la respuesta no es ok.
 */
async function apiFetch(path, { method = 'GET', body, token, tipoSesion = 'negocio' } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    // respuesta sin cuerpo JSON
  }

  if (res.status === 401 && token) {
    // Avisamos globalmente que esta sesión (vendedor o negocio) ya no es
    // válida. Cada AuthContext decide si le corresponde reaccionar.
    window.dispatchEvent(new CustomEvent('auth:unauthorized', { detail: { tipoSesion } }));
  }

  if (!res.ok) {
    const mensaje = data?.error || `Error ${res.status} al llamar a ${path}`;
    const error = new Error(mensaje);
    error.status = res.status;
    error.codigo = data?.codigo;
    throw error;
  }

  return data;
}

export function login(email, password) {
  return apiFetch('/auth/login', { method: 'POST', body: { email, password } });
}

// Login sin contraseña -- código de 6 dígitos por email (se intentó por
// WhatsApp primero, Meta lo rechazó -- ver comentario en Login.jsx).
export function solicitarCodigo(email) {
  return apiFetch('/auth/solicitar-codigo', { method: 'POST', body: { email } });
}
export function verificarCodigo(email, codigo) {
  return apiFetch('/auth/verificar-codigo', { method: 'POST', body: { email, codigo } });
}

export function fetchMe(token) {
  return apiFetch('/auth/me', { token });
}

// ---------- Catálogo rotativo: productos ----------
export function fetchProductos(token) {
  return apiFetch('/productos', { token });
}
export function crearProducto(token, data) {
  return apiFetch('/productos', { method: 'POST', body: data, token });
}
export function actualizarProducto(token, id, data) {
  return apiFetch(`/productos/${id}`, { method: 'PATCH', body: data, token });
}
export function eliminarProducto(token, id) {
  return apiFetch(`/productos/${id}`, { method: 'DELETE', token });
}

// ---------- Catálogo visual (imágenes que el bot ofrece durante indagación) ----------
export function fetchCatalogoCategorias(token) {
  return apiFetch('/empresa/catalogo/categorias', { token });
}
export function crearCatalogoCategoria(token, nombre) {
  return apiFetch('/empresa/catalogo/categorias', { method: 'POST', body: { nombre }, token });
}
export function eliminarCatalogoCategoria(token, id) {
  return apiFetch(`/empresa/catalogo/categorias/${id}`, { method: 'DELETE', token });
}
export function fetchCatalogoItems(token, categoriaId) {
  const query = categoriaId ? `?categoriaId=${categoriaId}` : '';
  return apiFetch(`/empresa/catalogo/items${query}`, { token });
}
// Lee el File como data URI base64 — el backend espera JSON, no multipart
// (apiFetch siempre manda Content-Type: application/json). Se exporta
// porque CatalogoImagenesGrid la usa apenas se selecciona el archivo, no
// recién al confirmar la subida — en algunos navegadores/PWA instalada de
// Android, esperar a que el usuario termine de escribir el nombre antes de
// leer el archivo hace que la referencia ya no sea legible.
export function leerArchivoComoBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
    reader.readAsDataURL(file);
  });
}
export function subirCatalogoItem(token, { nombre, categoriaId, descripcion, imagenBase64 }) {
  return apiFetch('/empresa/catalogo/items', {
    method: 'POST',
    body: { nombre, categoriaId, descripcion, imagenBase64 },
    token,
  });
}
export function actualizarCatalogoItem(token, id, data) {
  return apiFetch(`/empresa/catalogo/items/${id}`, { method: 'PATCH', body: data, token });
}
export function eliminarCatalogoItem(token, id) {
  return apiFetch(`/empresa/catalogo/items/${id}`, { method: 'DELETE', token });
}
export function actualizarCatalogoVisualActivo(token, catalogoVisualActivo) {
  return apiFetch('/empresa/catalogo-visual-activo', { method: 'PATCH', body: { catalogoVisualActivo }, token });
}

// ---------- Recordatorio de control anual (rubro óptica) ----------
export function fetchResumenRecordatorio(token) {
  return apiFetch('/empresa/recordatorio-control-anual/resumen', { token });
}
export function actualizarPausadoRecordatorio(token, pausado) {
  return apiFetch('/empresa/recordatorio-control-anual/pausado', { method: 'PATCH', body: { pausado }, token });
}
export function importarBaseRecordatorio(token, archivoBase64) {
  return apiFetch('/empresa/recordatorio-control-anual/importar', { method: 'POST', body: { archivoBase64 }, token });
}

// ---------- Campañas (catálogo rotativo Y negocios reactivos) ----------
export function fetchConfigCampanas(token) {
  return apiFetch('/campanas/config', { token });
}
export function fetchCampanas(token) {
  return apiFetch('/campanas', { token });
}
export function crearCampana(token, data) {
  return apiFetch('/campanas', { method: 'POST', body: data, token });
}
export function prepararEnvioHoy(token, campanaId) {
  return apiFetch(`/campanas/${campanaId}/preparar-hoy`, { method: 'POST', token });
}
export function fetchEstimadoEnvio(token, campanaId, clienteIds) {
  const query = clienteIds && clienteIds.length > 0 ? `?clienteIds=${clienteIds.join(',')}` : '';
  return apiFetch(`/campanas/${campanaId}/estimar-envio${query}`, { token });
}
export function enviarCampana(token, campanaId, envioId, productoIds, extra = {}) {
  return apiFetch(`/campanas/${campanaId}/envios/${envioId}/enviar`, {
    method: 'POST',
    body: { productoIds, ...extra },
    token,
  });
}

// ---------- Segmentación de clientes (para elegir destinatarios puntuales) ----------
// Soporta ambos modos: productoId para catálogo rotativo, categoriaProducto
// para negocios reactivos (Ahorróptica, etc.) — el backend decide cuál usar
// según el modoOperacion de la empresa.
export function fetchSegmentacionClientes(token, filtros = {}) {
  const params = new URLSearchParams();
  if (filtros.dias) params.set('dias', filtros.dias);
  if (filtros.montoMinimo) params.set('montoMinimo', filtros.montoMinimo);
  if (filtros.minPedidos) params.set('minPedidos', filtros.minPedidos);
  if (filtros.productoId) params.set('productoId', filtros.productoId);
  if (filtros.categoriaProducto) params.set('categoriaProducto', filtros.categoriaProducto);
  if (filtros.diasSinComprar) params.set('diasSinComprar', filtros.diasSinComprar);
  const query = params.toString() ? `?${params.toString()}` : '';
  return apiFetch(`/clientes/segmentacion${query}`, { token });
}

// ---------- Billetera de créditos de campaña ----------
export function fetchBilletera(token) {
  return apiFetch('/billetera', { token });
}
export function comprarCreditos(token, cantidad) {
  return apiFetch('/billetera/comprar', { method: 'POST', body: { cantidadCreditos: cantidad }, token });
}

// ---------- Catálogo rotativo: pedidos ----------
export function fetchPedidosHoy(token) {
  return apiFetch('/pedidos/hoy', { token });
}
export function actualizarEstadoPedido(token, id, estado) {
  return apiFetch(`/pedidos/${id}`, { method: 'PATCH', body: { estado }, token });
}

// ---------- Información del negocio ----------
export function fetchInfoNegocio(token) {
  return apiFetch('/empresa/info', { token });
}
export function actualizarInfoNegocio(token, data) {
  return apiFetch('/empresa/info', { method: 'PUT', body: data, token });
}
export function actualizarOptInMarketing(token, data) {
  return apiFetch('/empresa/opt-in-marketing', { method: 'PUT', body: data, token });
}

// ---------- Plantillas rápidas (Chats en vivo) ----------
export function fetchPlantillasRapidas(token) {
  return apiFetch('/empresa/plantillas-rapidas', { token });
}
export function crearPlantillaRapida(token, texto) {
  return apiFetch('/empresa/plantillas-rapidas', { method: 'POST', body: { texto }, token });
}
export function eliminarPlantillaRapida(token, id) {
  return apiFetch(`/empresa/plantillas-rapidas/${id}`, { method: 'DELETE', token });
}
export function fetchEjemplosFormulario(token) {
  return apiFetch('/empresa/ejemplos-formulario', { token });
}

// ---------- Conectar WhatsApp (Embedded Signup) ----------
// agregar=true (2026-12-24): conecta un número ADICIONAL sin reemplazar el principal
// (un mismo asistente y una sola agenda para dos números, ver backend src/lib/numerosWhatsApp.js).
export function conectarWhatsApp(token, { code, wabaId, phoneNumberId, agregar = false, etiqueta }) {
  return apiFetch('/empresa/whatsapp/conectar', { method: 'POST', body: { code, wabaId, phoneNumberId, agregar, etiqueta }, token });
}
export function fetchNumerosWhatsApp(token) {
  return apiFetch('/empresa/whatsapp/numeros', { token });
}
export function desconectarNumeroWhatsApp(token, id) {
  return apiFetch(`/empresa/whatsapp/numeros/${id}`, { method: 'DELETE', token });
}

// ---------- Conectar Instagram (canal nuevo, solo LuxVision) ----------
export function conectarInstagram(token, { code }) {
  return apiFetch('/empresa/instagram/conectar', { method: 'POST', body: { code }, token });
}

// ---------- Conectar Messenger/Facebook (canal nuevo, solo LuxVision) ----------
export function conectarFacebook(token, { code }) {
  return apiFetch('/empresa/facebook/conectar', { method: 'POST', body: { code }, token });
}

// ---------- Agenda: recurso, horario semanal, bloqueos ----------
export function fetchAgenda(token) {
  return apiFetch('/agenda', { token });
}
export function guardarRecurso(token, data) {
  return apiFetch('/agenda/recurso', { method: 'PUT', body: data, token });
}

export function guardarHorarios(token, bloques, recursoId) {
  return apiFetch('/agenda/horarios', { method: 'PUT', body: { bloques, recursoId }, token });
}

export function crearBloqueo(token, data) {
  return apiFetch('/agenda/bloqueos', { method: 'POST', body: data, token });
}
export function eliminarBloqueo(token, id) {
  return apiFetch(`/agenda/bloqueos/${id}`, { method: 'DELETE', token });
}

export function guardarExcepcion(token, data) {
  return apiFetch('/agenda/excepciones', { method: 'PUT', body: data, token });
}
export function eliminarExcepcion(token, id) {
  return apiFetch(`/agenda/excepciones/${id}`, { method: 'DELETE', token });
}

// ---------- Agenda: Dashboard ----------
export function fetchDashboard(token, empresaId, recursoId) {
  const query = recursoId ? `?recursoId=${recursoId}` : '';
  return apiFetch(`/agenda/dashboard/${empresaId}${query}`, { token });
}

// ---------- Agenda: tabla de citas por día ----------
export function fetchCitasDia(token, fecha, recursoId) {
  const params = new URLSearchParams({ fecha });
  if (recursoId) params.set('recursoId', recursoId);
  return apiFetch(`/agenda/citas?${params.toString()}`, { token });
}
export function crearCitaManual(token, data) {
  return apiFetch('/agenda/citas', { method: 'POST', body: data, token });
}
export function actualizarEstadoCita(token, citaId, estado) {
  return apiFetch(`/agenda/citas/${citaId}/estado`, { method: 'PATCH', body: { estado }, token });
}
export function fetchDisponibilidadRecurso(token, recursoId, fecha) {
  return apiFetch(`/agenda/disponibilidad/${recursoId}?fecha=${fecha}`, { token });
}
// Corrige nombre/RUT de quién se atiende en UNA cita puntual (no toca la
// ficha compartida del cliente) -- ver backend PATCH /agenda/citas/:id/paciente.
export function actualizarPacienteCita(token, citaId, { nombre, rut }) {
  return apiFetch(`/agenda/citas/${citaId}/paciente`, { method: 'PATCH', body: { nombre, rut }, token });
}
export function reagendarCita(token, citaId, { nuevaFecha, nuevaHora }) {
  return apiFetch(`/agenda/citas/${citaId}/reagendar`, { method: 'POST', body: { nuevaFecha, nuevaHora }, token });
}

// ---------- Suscripción ----------
export function fetchEstadoSuscripcion(token) {
  return apiFetch('/suscripcion/estado', { token });
}

// ---------- Conversaciones ----------
export function fetchConversacionesPendientesCount(token, empresaId) {
  return apiFetch(`/conversaciones/${empresaId}/pendientes/count`, { token });
}

// ---------- Agenda: multi-profesional ----------
export function fetchProfesionales(token) {
  return apiFetch('/agenda/profesionales', { token });
}
export function crearProfesional(token, data) {
  return apiFetch('/agenda/profesionales', { method: 'POST', body: data, token });
}
export function actualizarProfesional(token, id, data) {
  return apiFetch(`/agenda/profesionales/${id}`, { method: 'PATCH', body: data, token });
}

// ---------- Servicios ----------
export function fetchServicios(token) {
  return apiFetch('/servicios', { token });
}

export function crearServicio(token, data) {
  return apiFetch('/servicios', { method: 'POST', body: data, token });
}
export function actualizarServicio(token, id, data) {
  return apiFetch(`/servicios/${id}`, { method: 'PATCH', body: data, token });
}
export function eliminarServicio(token, id) {
  return apiFetch(`/servicios/${id}`, { method: 'DELETE', token });
}

// ---------- Plantillas de ficha (fichas dinámicas por servicio) ----------
export function fetchPlantillasFicha(token) {
  return apiFetch('/plantillas-ficha', { token });
}

// ---------- Clientes / Pacientes (negocios reactivos) ----------
export function fetchConfigClientes(token) {
  return apiFetch('/clientes/config', { token });
}
export function fetchClientes(token) {
  return apiFetch('/clientes', { token });
}
export function fetchCliente(token, id) {
  return apiFetch(`/clientes/${id}`, { token });
}
export function crearCliente(token, data) {
  return apiFetch('/clientes', { method: 'POST', body: data, token });
}
export function actualizarCliente(token, id, data) {
  return apiFetch(`/clientes/${id}`, { method: 'PATCH', body: data, token });
}
// Corrección de teléfono (ADMIN) + fusión de duplicados -- ver
// backend src/routes/clientes.js. verificarTelefonoCliente se llama
// primero (GET, 200 exitoso) y decide si corregir o fusionar; nunca se
// depende de leer el body de un error.
export function verificarTelefonoCliente(token, telefono, excluirClienteId) {
  const query = new URLSearchParams({ telefono, ...(excluirClienteId && { excluirClienteId }) }).toString();
  return apiFetch(`/clientes/verificar-telefono?${query}`, { token });
}
export function corregirTelefonoCliente(token, id, telefono) {
  return apiFetch(`/clientes/${id}/corregir-telefono`, { method: 'PATCH', body: { telefono }, token });
}
export function fusionarClientes(token, perdedorId, supervivienteId) {
  return apiFetch(`/clientes/${perdedorId}/fusionar-en/${supervivienteId}`, { method: 'POST', token });
}
export function registrarVenta(token, clienteId, data) {
  return apiFetch(`/clientes/${clienteId}/ventas`, { method: 'POST', body: data, token });
}
export function registrarLoteVentas(token, clienteId, data) {
  return apiFetch(`/clientes/${clienteId}/ventas/lote`, { method: 'POST', body: data, token });
}
export function editarVenta(token, clienteId, ventaId, data) {
  return apiFetch(`/clientes/${clienteId}/ventas/${ventaId}`, { method: 'PATCH', body: data, token });
}


// ---------- Atenciones clínicas (historial versionado) ----------
export function fetchAtenciones(token, clienteId) {
  return apiFetch(`/clientes/${clienteId}/atenciones`, { token });
}
export function crearAtencion(token, clienteId, data) {
  return apiFetch(`/clientes/${clienteId}/atenciones`, { method: 'POST', body: data, token });
}
export function actualizarAtencion(token, clienteId, atencionId, data) {
  return apiFetch(`/clientes/${clienteId}/atenciones/${atencionId}`, { method: 'PATCH', body: data, token });
}
export function eliminarAtencion(token, clienteId, atencionId) {
  return apiFetch(`/clientes/${clienteId}/atenciones/${atencionId}`, { method: 'DELETE', token });
}




// ---------- Vendedores (demos comerciales) ----------
export function loginVendedor(email, password) {
  return apiFetch('/auth-vendedor/login', { method: 'POST', body: { email, password } });
}
export function crearProspectoDemo(token, data) {
  return apiFetch('/demos/prospectos', { method: 'POST', body: data, token, tipoSesion: 'vendedor' });
}
export function fetchProspectosDemo(token, filtros = {}) {
  const params = new URLSearchParams();
  if (filtros.estadoSLA) params.set('estadoSLA', filtros.estadoSLA);
  if (filtros.tipoLead) params.set('tipoLead', filtros.tipoLead);
  if (filtros.vendedorId) params.set('vendedorId', filtros.vendedorId);
  const query = params.toString() ? `?${params.toString()}` : '';
  return apiFetch(`/demos/prospectos${query}`, { token, tipoSesion: 'vendedor' });
}

// KPIs de gestión diaria (rango de fecha libre, default hoy) — complementa
// fetchVendedoresKPI (estado actual) sin reemplazarlo. Cualquier vendedor
// puede llamarlo: si no es admin, el backend ignora vendedorId y usa el
// propio sin importar lo que se mande acá.
export function fetchKpisDiarios(token, filtros = {}) {
  const params = new URLSearchParams();
  if (filtros.desde) params.set('desde', filtros.desde);
  if (filtros.hasta) params.set('hasta', filtros.hasta);
  if (filtros.vendedorId) params.set('vendedorId', filtros.vendedorId);
  const query = params.toString() ? `?${params.toString()}` : '';
  return apiFetch(`/demos/kpis-diarios${query}`, { token, tipoSesion: 'vendedor' });
}

// Solo rolVendedor ADMIN: resumen de casos por semáforo SLA + conversiones
// del mes, por cada vendedor — alimenta el selector de "Mis casos".
export function fetchVendedoresKPI(token) {
  return apiFetch('/admin-vendedores/vendedores-kpi', { token, tipoSesion: 'vendedor' });
}

export function eliminarProspectoDemo(token, id) {
  return apiFetch(`/demos/prospectos/${id}`, { method: 'DELETE', token, tipoSesion: 'vendedor' });
}

export function fetchRubrosDemo(token) {
  return apiFetch('/demos/rubros', { token, tipoSesion: 'vendedor' });
}

export function marcarProspectoContactado(token, id) {
  return apiFetch(`/demos/prospectos/${id}/marcar-contactado`, { method: 'POST', token, tipoSesion: 'vendedor' });
}

export function convertirClienteReal(token, demoId, { email, plan }) {
  return apiFetch('/demos/convertir-a-cliente-real', { method: 'POST', body: { demoId, email, plan }, token, tipoSesion: 'vendedor' });
}

export function guardarTerminosEspeciales(token, empresaId, datos) {
  return apiFetch(`/admin-vendedores/suscripciones/${empresaId}/terminos-especiales`, {
    method: 'PATCH', body: datos, token, tipoSesion: 'vendedor',
  });
}

export function fetchClientesConvertidos(token, filtros = {}) {
  const params = new URLSearchParams();
  if (filtros.vendedorId) params.set('vendedorId', filtros.vendedorId);
  const query = params.toString() ? `?${params.toString()}` : '';
  return apiFetch(`/demos/clientes-convertidos${query}`, { token, tipoSesion: 'vendedor' });
}

// Solo rolVendedor ADMIN — herramienta de limpieza de pruebas.
export function eliminarClienteConvertido(token, empresaId) {
  return apiFetch(`/demos/clientes-convertidos/${empresaId}`, { method: 'DELETE', token, tipoSesion: 'vendedor' });
}

export function editarPlanCliente(token, empresaId, plan) {
  return apiFetch(`/demos/clientes-convertidos/${empresaId}/plan`, { method: 'PATCH', body: { plan }, token, tipoSesion: 'vendedor' });
}

export function bloquearClienteConvertido(token, empresaId) {
  return apiFetch(`/demos/clientes-convertidos/${empresaId}/bloquear-prueba`, { method: 'POST', token, tipoSesion: 'vendedor' });
}

export function desbloquearClienteConvertido(token, empresaId) {
  return apiFetch(`/demos/clientes-convertidos/${empresaId}/desbloquear-prueba`, { method: 'POST', token, tipoSesion: 'vendedor' });
}

// ---------- Activación de cuenta (cliente real, sin sesión de vendedor) ----------
export function activarCuenta(tokenActivacion, password) {
  return apiFetch('/auth/activar-cuenta', { method: 'POST', body: { token: tokenActivacion, password } });
}
export function solicitarResetPassword(email) {
  return apiFetch('/auth/solicitar-reset-password', { method: 'POST', body: { email } });
}

// ---------- Ranking mensual de conversión ----------
export function fetchRankingActual(token) {
  return apiFetch('/ranking/actual', { token, tipoSesion: 'vendedor' });
}
export function fetchRankingHistorial(token, vendedorId) {
  return apiFetch(`/ranking/historial/${vendedorId}`, { token, tipoSesion: 'vendedor' });
}

// ---------- Admin del panel de vendedores (rolVendedor: ADMIN) ----------
export function fetchConfigRanking(token) {
  return apiFetch('/admin-vendedores/ranking/config', { token, tipoSesion: 'vendedor' });
}
export function guardarConfigRanking(token, data) {
  return apiFetch('/admin-vendedores/ranking/config', { method: 'POST', body: data, token, tipoSesion: 'vendedor' });
}
export function fetchConfigSLA(token) {
  return apiFetch('/admin-vendedores/sla/config', { token, tipoSesion: 'vendedor' });
}
export function guardarConfigSLA(token, config) {
  return apiFetch('/admin-vendedores/sla/config', { method: 'POST', body: { config }, token, tipoSesion: 'vendedor' });
}
export function fetchConfigDistribucion(token) {
  return apiFetch('/admin-vendedores/distribucion/config', { token, tipoSesion: 'vendedor' });
}
export function guardarConfigDistribucion(token, cupoMaximoCasosActivos) {
  return apiFetch('/admin-vendedores/distribucion/config', { method: 'POST', body: { cupoMaximoCasosActivos }, token, tipoSesion: 'vendedor' });
}
export function fetchSuscripciones(token) {
  return apiFetch('/admin-vendedores/suscripciones', { token, tipoSesion: 'vendedor' });
}
export function marcarSuscripcionActiva(token, empresaId) {
  return apiFetch(`/admin-vendedores/suscripciones/${empresaId}/marcar-activa`, { method: 'POST', token, tipoSesion: 'vendedor' });
}
export function fetchExcedenteCitas(token) {
  return apiFetch('/admin-vendedores/excedente-citas', { token, tipoSesion: 'vendedor' });
}
export function fetchCalidadWhatsApp(token) {
  return apiFetch('/admin-vendedores/calidad-whatsapp', { token, tipoSesion: 'vendedor' });
}

// ---------- Árbol de gestión de ventas ----------
export function fetchCatalogoGestion(token) {
  return apiFetch('/gestion-venta/catalogo', { token, tipoSesion: 'vendedor' });
}
export function fetchEventosGestion(token, demoId) {
  return apiFetch(`/gestion-venta/${demoId}/eventos`, { token, tipoSesion: 'vendedor' });
}
export function crearEventoGestion(token, demoId, data) {
  return apiFetch(`/gestion-venta/${demoId}/eventos`, { method: 'POST', body: data, token, tipoSesion: 'vendedor' });
}
export function editarEventoGestion(token, eventoId, data) {
  return apiFetch(`/gestion-venta/eventos/${eventoId}`, { method: 'PATCH', body: data, token, tipoSesion: 'vendedor' });
}
export function eliminarEventoGestion(token, eventoId) {
  return apiFetch(`/gestion-venta/eventos/${eventoId}`, { method: 'DELETE', token, tipoSesion: 'vendedor' });
}

// ---------- Gestión de vendedores (admin) ----------
export function fetchVendedores(token) {
  return apiFetch('/admin-vendedores/vendedores', { token, tipoSesion: 'vendedor' });
}
export function crearVendedor(token, data) {
  return apiFetch('/admin-vendedores/vendedores', { method: 'POST', body: data, token, tipoSesion: 'vendedor' });
}
export function alternarActivoVendedor(token, vendedorId, activo) {
  return apiFetch(`/admin-vendedores/vendedores/${vendedorId}/activo`, { method: 'PATCH', body: { activo }, token, tipoSesion: 'vendedor' });
}
export function resetearPasswordVendedor(token, vendedorId, password) {
  return apiFetch(`/admin-vendedores/vendedores/${vendedorId}/resetear-password`, { method: 'PATCH', body: { password }, token, tipoSesion: 'vendedor' });
}
export function guardarHorarioModalidad(token, vendedorId, dias) {
  return apiFetch(`/admin-vendedores/vendedores/${vendedorId}/horario-modalidad`, { method: 'PUT', body: { horario: dias }, token, tipoSesion: 'vendedor' });
}

// ---------- Pool de leads sin asignar (solo Vendedor ADMIN, distribución manual) ----------
export function fetchLeadsPool(token, origen) {
  const query = origen ? `?origen=${origen}` : '';
  return apiFetch(`/leads/pool${query}`, { token, tipoSesion: 'vendedor' });
}
export function asignarLeadAVendedor(token, leadId, vendedorId) {
  return apiFetch(`/leads/pool/${leadId}/asignar`, { method: 'POST', body: { vendedorId }, token, tipoSesion: 'vendedor' });
}

// ---------- Reporte heredado/organico por vendedor ----------
export function fetchReporteOrigenCaso(token, vendedorId) {
  const query = vendedorId ? `?vendedorId=${vendedorId}` : '';
  return apiFetch(`/demos/reporte-origen-caso${query}`, { token, tipoSesion: 'vendedor' });
}

// ---------- Catálogo visual de la demo (por rubro, solo Vendedor ADMIN) ----------
export function fetchRubrosCatalogoDemo(token) {
  return apiFetch('/admin-vendedores/catalogo-demo/rubros', { token, tipoSesion: 'vendedor' });
}
export function actualizarRubroCatalogoDemoActivo(token, rubroTemplateId, catalogoVisualDemoActivo) {
  return apiFetch(`/admin-vendedores/catalogo-demo/rubros/${rubroTemplateId}/activo`, {
    method: 'PATCH', body: { catalogoVisualDemoActivo }, token, tipoSesion: 'vendedor',
  });
}
export function fetchCatalogoDemoItems(token, rubroTemplateId) {
  return apiFetch(`/admin-vendedores/catalogo-demo/items?rubroTemplateId=${rubroTemplateId}`, { token, tipoSesion: 'vendedor' });
}
export function subirCatalogoDemoItem(token, { rubroTemplateId, categoria, nombre, descripcion, imagenBase64 }) {
  return apiFetch('/admin-vendedores/catalogo-demo/items', {
    method: 'POST', body: { rubroTemplateId, categoria, nombre, descripcion, imagenBase64 }, token, tipoSesion: 'vendedor',
  });
}
export function actualizarCatalogoDemoItem(token, id, data) {
  return apiFetch(`/admin-vendedores/catalogo-demo/items/${id}`, { method: 'PATCH', body: data, token, tipoSesion: 'vendedor' });
}
export function eliminarCatalogoDemoItem(token, id) {
  return apiFetch(`/admin-vendedores/catalogo-demo/items/${id}`, { method: 'DELETE', token, tipoSesion: 'vendedor' });
}

// ---------- Clientes Web de Multidigital (sitio web + correos, solo Vendedor ADMIN) ----------
export function fetchClientesWeb(token) {
  return apiFetch('/admin-vendedores/clientes-web', { token, tipoSesion: 'vendedor' });
}
export function fetchClienteWeb(token, id) {
  return apiFetch(`/admin-vendedores/clientes-web/${id}`, { token, tipoSesion: 'vendedor' });
}
export function crearClienteWeb(token, data) {
  return apiFetch('/admin-vendedores/clientes-web', { method: 'POST', body: data, token, tipoSesion: 'vendedor' });
}
export function actualizarClienteWeb(token, id, data) {
  return apiFetch(`/admin-vendedores/clientes-web/${id}`, { method: 'PATCH', body: data, token, tipoSesion: 'vendedor' });
}
export function eliminarClienteWeb(token, id) {
  return apiFetch(`/admin-vendedores/clientes-web/${id}`, { method: 'DELETE', token, tipoSesion: 'vendedor' });
}
export function crearMovimientoClienteWeb(token, id, data) {
  return apiFetch(`/admin-vendedores/clientes-web/${id}/movimientos`, { method: 'POST', body: data, token, tipoSesion: 'vendedor' });
}
export function eliminarMovimientoClienteWeb(token, id, movId) {
  return apiFetch(`/admin-vendedores/clientes-web/${id}/movimientos/${movId}`, { method: 'DELETE', token, tipoSesion: 'vendedor' });
}
export function crearLinkSuscripcionClienteWeb(token, id, data) {
  return apiFetch(`/admin-vendedores/clientes-web/${id}/link-suscripcion`, { method: 'POST', body: data, token, tipoSesion: 'vendedor' });
}

// Botón "Aprobar y enviar" (2026-12-14): correo con la demo y seguimientos por correo.
export function fetchEnvioDemoClienteWeb(token, id) {
  return apiFetch(`/admin-vendedores/clientes-web/${id}/envio-demo`, { token, tipoSesion: 'vendedor' });
}
export function enviarDemoClienteWeb(token, id, data) {
  return apiFetch(`/admin-vendedores/clientes-web/${id}/envio-demo`, { method: 'POST', body: data, token, tipoSesion: 'vendedor' });
}
export function detenerSeguimientosClienteWeb(token, id) {
  return apiFetch(`/admin-vendedores/clientes-web/${id}/envio-demo/detener-seguimientos`, { method: 'POST', body: {}, token, tipoSesion: 'vendedor' });
}

// Botón "Dar acceso al panel" (2026-12-15): usuario del panel de clientes desde la ficha.
export function fetchAccesoPanelClienteWeb(token, id) {
  return apiFetch(`/admin-vendedores/clientes-web/${id}/acceso-panel`, { token, tipoSesion: 'vendedor' });
}
export function darAccesoPanelClienteWeb(token, id, data) {
  return apiFetch(`/admin-vendedores/clientes-web/${id}/acceso-panel`, { method: 'POST', body: data, token, tipoSesion: 'vendedor' });
}

// ---------- Páginas de pago por cliente (Mercado Pago, solo Vendedor ADMIN) ----------
const pagos = (ruta, token, opciones = {}) => apiFetch(`/admin-vendedores/pagos${ruta}`, { ...opciones, token, tipoSesion: 'vendedor' });
export const fetchPaginasPago = (token) => pagos('', token);
export const crearPaginaPago = (token, data) => pagos('', token, { method: 'POST', body: data });
export const actualizarPagos = (token) => pagos('/actualizar', token, { method: 'POST' });
export const marcarSitioPublicado = (token, id, publicado) => pagos(`/${id}/publicado`, token, { method: 'POST', body: { publicado } });
export const marcarContratoPorFuera = (token, id, aceptado) => pagos(`/${id}/contrato`, token, { method: 'POST', body: { aceptado } });
export const guardarDatosContrato = (token, id, data) => pagos(`/${id}/datos-contrato`, token, { method: 'POST', body: data });
export const editarMontosPaginaPago = (token, id, data) => pagos(`/${id}/montos`, token, { method: 'POST', body: data });
// Servicios contratados (Anexo 1 del contrato V10, 29-dic): Sí/No y valor por servicio, permanencia y valor de compra.
export const guardarServiciosPaginaPago = (token, id, data) => pagos(`/${id}/servicios`, token, { method: 'POST', body: data });
export const fijarPrimerCobroPaginaPago = (token, id, fecha) => pagos(`/${id}/primer-cobro`, token, { method: 'POST', body: { fecha } });
export const anularPaginaPago = (token, id) => pagos(`/${id}/anular`, token, { method: 'POST' });
// Casilla "Avisos de cobro" (27-dic): marcar o desmarcar los correos de cobro por pago vencido de este cliente.
export const cambiarAvisosCobroPaginaPago = (token, id, activos) => pagos(`/${id}/avisos-cobro`, token, { method: 'POST', body: { activos } });
export const marcarPagoManual = (token, cobroId, data) => pagos(`/cobros/${cobroId}/pago-manual`, token, { method: 'POST', body: data });
export const deshacerPagoManual = (token, cobroId) => pagos(`/cobros/${cobroId}/pago-manual`, token, { method: 'DELETE' });

export { API_URL };
// ---------- Panel de clientes (/cliente, 2026-12-15) ----------
// Cada negocio con sitio web ve sus contactos, lo que le preguntan a su asistente, lo que le
// enseña y sus promociones. `clave` elige el asistente cuando el negocio tiene más de uno.
function rutaCliente(path, clave, extra = {}) {
  const q = new URLSearchParams({ ...(clave ? { clave } : {}), ...extra });
  const s = q.toString();
  return `/panel-cliente${path}${s ? `?${s}` : ''}`;
}
export function fetchResumenCliente(token, clave) {
  return apiFetch(rutaCliente('/resumen', clave), { token });
}
export function fetchContactosCliente(token, clave, { estado, q } = {}) {
  return apiFetch(rutaCliente('/contactos', clave, { ...(estado ? { estado } : {}), ...(q ? { q } : {}) }), { token });
}
export function actualizarContactoCliente(token, clave, tipo, id, data) {
  return apiFetch(rutaCliente(`/contactos/${tipo}/${encodeURIComponent(id)}`, clave), { method: 'PATCH', token, body: data });
}
export function fetchConversacionContacto(token, clave, id) {
  return apiFetch(rutaCliente(`/contactos/CHAT/${encodeURIComponent(id)}/conversacion`, clave), { token });
}
export function fetchPreguntasAsistente(token, clave, { actualizar = false } = {}) {
  return apiFetch(rutaCliente('/asistente/preguntas', clave, actualizar ? { actualizar: '1' } : {}), { token });
}
export function fetchConocimiento(token, clave) {
  return apiFetch(rutaCliente('/asistente/conocimiento', clave), { token });
}
export function crearConocimiento(token, clave, data) {
  return apiFetch(rutaCliente('/asistente/conocimiento', clave), { method: 'POST', token, body: data });
}
export function actualizarConocimiento(token, clave, id, data) {
  return apiFetch(rutaCliente(`/asistente/conocimiento/${encodeURIComponent(id)}`, clave), { method: 'PATCH', token, body: data });
}
export function eliminarConocimiento(token, clave, id) {
  return apiFetch(rutaCliente(`/asistente/conocimiento/${encodeURIComponent(id)}`, clave), { method: 'DELETE', token });
}
export function fetchPromociones(token, clave) {
  return apiFetch(rutaCliente('/promociones', clave), { token });
}
export function crearPromocion(token, clave, data) {
  return apiFetch(rutaCliente('/promociones', clave), { method: 'POST', token, body: data });
}
export function actualizarPromocion(token, clave, id, data) {
  return apiFetch(rutaCliente(`/promociones/${encodeURIComponent(id)}`, clave), { method: 'PATCH', token, body: data });
}
export function eliminarPromocion(token, clave, id) {
  return apiFetch(rutaCliente(`/promociones/${encodeURIComponent(id)}`, clave), { method: 'DELETE', token });
}
// Reseñas en Google (20-dic): link y mensaje del sitio, y marcar la reseña pedida por WhatsApp.
export function fetchResenasCliente(token, clave) {
  return apiFetch(rutaCliente('/resenas', clave), { token });
}
export function guardarResenasCliente(token, clave, data) {
  return apiFetch(rutaCliente('/resenas', clave), { method: 'PATCH', token, body: data });
}
export function marcarResenaPedida(token, clave, tipo, id) {
  return apiFetch(rutaCliente(`/contactos/${tipo}/${encodeURIComponent(id)}/resena-pedida`, clave), { method: 'POST', token });
}
// Visitas al sitio (23-dic): dias = 1, 7 o 30.
export function fetchVisitasCliente(token, clave, dias) {
  return apiFetch(rutaCliente('/visitas', clave, { dias: String(dias) }), { token });
}
// Productos del sitio (16-dic).
export function fetchCatalogo(token, clave) {
  return apiFetch(rutaCliente('/catalogo', clave), { token });
}
export function guardarCatalogo(token, clave, data) {
  return apiFetch(rutaCliente('/catalogo', clave), { method: 'POST', token, body: data });
}
export function subirImagenSitio(token, clave, imagenBase64) {
  return apiFetch(rutaCliente('/catalogo/imagen', clave), { method: 'POST', token, body: { imagenBase64 } });
}
export function firmarVideoSitio(token, clave) {
  return apiFetch(rutaCliente('/catalogo/firma-video', clave), { method: 'POST', token });
}

// Calendario de reservas por noche (cabañas).
export function fetchReservasNoche(token) {
  return apiFetch('/reservas-noche', { token });
}

export function crearReservaNoche(token, datos) {
  return apiFetch('/reservas-noche', { method: 'POST', token, body: datos });
}

export function cambiarReservaNoche(token, id, estado) {
  return apiFetch(`/reservas-noche/${id}`, { method: 'PATCH', token, body: { estado } });
}

// Horas de los boxes (2026-12-29): el centro tacha las horas tomadas y su app las muestra ocupadas.
export function fetchHorasBox(token) {
  return apiFetch('/horas-box-admin', { token });
}

export function marcarHoraBox(token, datos) {
  return apiFetch('/horas-box-admin/marcar', { method: 'POST', token, body: datos });
}

// ---------- Números que el asistente no contesta (30-dic-2026) ----------
export function fetchNumerosExcluidos(token) {
  return apiFetch('/empresa/whatsapp/excluidos', { token });
}
export function excluirNumero(token, { telefono, nombre }) {
  return apiFetch('/empresa/whatsapp/excluidos', { method: 'POST', body: { telefono, nombre }, token });
}
export function quitarNumeroExcluido(token, id) {
  return apiFetch(`/empresa/whatsapp/excluidos/${id}`, { method: 'DELETE', token });
}
