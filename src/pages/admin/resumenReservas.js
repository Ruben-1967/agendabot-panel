// Cuentas del Dashboard de reservas por noche. Sin dependencias: se puede probar con node.
export function sumarDias(iso, n) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** datos = respuesta de GET /reservas-noche (sin canceladas); hoy = "AAAA-MM-DD". */
export function resumenReservas({ cabanas, reservas }, hoy) {
  const salida = (r) => sumarDias(r.llegada, r.noches);
  return {
    total: cabanas.reduce((n, c) => n + (c.numeros?.length || c.cantidad), 0),
    ocupadosHoy: reservas.filter((r) => r.llegada <= hoy && hoy < salida(r)).length,
    llegadasHoy: reservas.filter((r) => r.llegada === hoy).length,
    salidasHoy: reservas.filter((r) => salida(r) === hoy).length,
    pendientes: reservas.filter((r) => r.estado === 'PENDIENTE' && salida(r) > hoy).length,
    proximas: reservas
      .filter((r) => r.llegada >= hoy && r.llegada < sumarDias(hoy, 7))
      .sort((a, b) => a.llegada.localeCompare(b.llegada)),
  };
}
