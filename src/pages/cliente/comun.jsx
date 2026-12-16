// Piezas comunes del panel de clientes: íconos, formato de fechas y la hoja de detalle.
import { useEffect } from 'react';

export const ICONOS = {
  productos: <svg viewBox="0 0 24 24"><path d="M5 8h14l-1 12H6z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>,
  inicio: <svg viewBox="0 0 24 24"><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /><path d="M10 21v-6h4v6" /></svg>,
  contactos: <svg viewBox="0 0 24 24"><path d="M4 4h16v12H8l-4 4z" /><path d="M8 9h8M8 12h5" /></svg>,
  asistente: <svg viewBox="0 0 24 24"><rect x="4" y="7" width="16" height="12" rx="4" /><path d="M12 3v4M9 13h.01M15 13h.01" /></svg>,
  promociones: <svg viewBox="0 0 24 24"><path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z" /><path d="M15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12" /></svg>,
  mas: <svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="19" cy="12" r="1.3" /></svg>,
};

export const ESTADOS = [
  { id: 'NUEVO', nombre: 'Nuevo', clase: 'nuevo' },
  { id: 'CONTACTADO', nombre: 'Contactado', clase: 'contactado' },
  { id: 'VENDIDO', nombre: 'Vendido', clase: 'vendido' },
  { id: 'PERDIDO', nombre: 'Perdido', clase: 'perdido' },
];
export const estadoPorId = (id) => ESTADOS.find((e) => e.id === id) || ESTADOS[0];

export function iniciales(nombre) {
  const partes = String(nombre || '?').trim().split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] || '?') + (partes[1]?.[0] || '')).toUpperCase();
}

const formatoDia = new Intl.DateTimeFormat('es-CL', { timeZone: 'America/Santiago', day: 'numeric', month: 'short' });
const formatoHora = new Intl.DateTimeFormat('es-CL', { timeZone: 'America/Santiago', hour: '2-digit', minute: '2-digit' });

/** "hace 20 min", "hace 3 h", "ayer", "12 dic". */
export function hace(fecha, ahora = new Date()) {
  if (!fecha) return '';
  const d = new Date(fecha);
  const min = Math.round((ahora - d) / 60000);
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  if (min < 24 * 60) return `hace ${Math.round(min / 60)} h`;
  if (min < 48 * 60) return 'ayer';
  return formatoDia.format(d);
}
export const fechaLarga = (fecha) => (fecha ? `${formatoDia.format(new Date(fecha))}, ${formatoHora.format(new Date(fecha))}` : '');
export const fechaCorta = (fecha) => (fecha ? formatoDia.format(new Date(fecha)) : '');

/** "2026-12-31" (día en Chile) desde una fecha guardada, para un <input type="date">. */
export function diaInput(fecha) {
  if (!fecha) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date(fecha));
}

/** Número para wa.me: solo dígitos; los de 9 dígitos que empiezan con 9 se toman como celular chileno. */
export function numeroWhatsApp(telefono) {
  const d = String(telefono || '').replace(/\D/g, '');
  if (/^9\d{8}$/.test(d)) return `56${d}`;
  return d.length >= 10 ? d : '';
}

/** Hoja de detalle: abajo en el celular, centrada en el escritorio. Se cierra con Esc o tocando afuera. */
export function Hoja({ abierta, onCerrar, titulo, children }) {
  useEffect(() => {
    if (!abierta) return undefined;
    const tecla = (e) => { if (e.key === 'Escape') onCerrar(); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [abierta, onCerrar]);
  if (!abierta) return null;
  return (
    <>
      <div className="velo" onClick={onCerrar} />
      <section className="hoja" role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="asa" />
        <button className="cerrar" aria-label="Cerrar" onClick={onCerrar}>✕</button>
        {titulo && <h2>{titulo}</h2>}
        {children}
      </section>
    </>
  );
}

/** Mensaje de la sección cuando faltan las tablas nuevas (antes de "Publicar") u otro error. */
export function ErrorSeccion({ error }) {
  if (!error) return null;
  const texto = error.codigo === 'FALTA_TABLA'
    ? 'Esta sección se está activando. Vuelve a intentarlo en unos minutos.'
    : error.message || 'No se pudo cargar. Intenta de nuevo.';
  return <div className="tarjeta relleno vacio-lista">{texto}</div>;
}

/** Achica una foto antes de subirla (máx. 1600 px, JPEG): las fotos del celular pesan mucho. */
export function achicarImagen(archivo, maximo = 1600) {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onerror = () => rechazar(new Error('No se pudo leer la imagen.'));
    lector.onload = () => {
      const img = new Image();
      img.onerror = () => rechazar(new Error('Ese archivo no es una imagen.'));
      img.onload = () => {
        const escala = Math.min(1, maximo / Math.max(img.width, img.height));
        if (escala === 1 && archivo.size < 1.5 * 1024 * 1024 && /^image\/(jpeg|png|webp)$/.test(archivo.type)) {
          resolver(lector.result);
          return;
        }
        const lienzo = document.createElement('canvas');
        lienzo.width = Math.round(img.width * escala);
        lienzo.height = Math.round(img.height * escala);
        lienzo.getContext('2d').drawImage(img, 0, 0, lienzo.width, lienzo.height);
        resolver(lienzo.toDataURL('image/jpeg', 0.85));
      };
      img.src = lector.result;
    };
    lector.readAsDataURL(archivo);
  });
}
