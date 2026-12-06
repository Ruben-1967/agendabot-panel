import { useEffect, useState } from 'react';
import { useVendedorAuth } from '../../../context/VendedorAuthContext';
import { fetchPaginasPago, fetchClientesWeb, actualizarPagos } from '../../../api/client';
import NavVendedor from '../NavVendedor';
import { TarjetaPagina, FormNuevaPagina, plata } from './PaginaPago';
import '../vendedor.css';

// Vista de control de pagos: quién pagó, qué falta y días de mora (primero los atrasados).

export default function Pagos() {
  const { token } = useVendedorAuth();
  const [datos, setDatos] = useState(null);
  const [clientes, setClientes] = useState([]);
  const [error, setError] = useState('');
  const [filtro, setFiltro] = useState('TODOS');
  const [nueva, setNueva] = useState(false);
  const [revisando, setRevisando] = useState(false);

  const cargar = () => Promise.all([fetchPaginasPago(token), fetchClientesWeb(token)])
    .then(([p, c]) => { setDatos(p); setClientes(c.clientes || []); })
    .catch((err) => setError(err.message || 'No se pudo cargar'));
  useEffect(() => { cargar(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  async function revisar() {
    setRevisando(true);
    setError('');
    try {
      const r = await actualizarPagos(token);
      if (r.errores) setError(`No se pudieron revisar ${r.errores} cobros en Mercado Pago. Intenta de nuevo en unos minutos.`);
      await cargar();
    } catch (err) {
      setError(err.message);
    } finally {
      setRevisando(false);
    }
  }

  const paginas = datos?.paginas || [];
  const atrasados = paginas.filter((p) => p.conAtraso);
  const alDia = paginas.filter((p) => p.listos === p.total);
  const suma = (campo, pais) => paginas.filter((p) => p.pais === pais).reduce((s, p) => s + p[campo], 0);
  const montos = (campo) => [plata(suma(campo, 'CL')), suma(campo, 'CO') > 0 && plata(suma(campo, 'CO'), 'CO')].filter(Boolean).join(' + ');
  const visibles = filtro === 'ATRASADOS' ? atrasados : filtro === 'FALTA' ? paginas.filter((p) => p.listos < p.total) : filtro === 'LISTOS' ? alDia : paginas;
  const conPagina = new Set(paginas.map((p) => p.cliente.id));
  const sinPagina = clientes.filter((c) => !conPagina.has(c.id) && c.etapa !== 'BAJA')
    .sort((a, b) => a.negocio.localeCompare(b.negocio, 'es'));

  return (
    <div className="pantalla-vendedor">
      <NavVendedor />
      <div className="vendedor-inner cw-ancho">
        <p className="vendedor-eyebrow">Multidigital · Mercado Pago</p>
        <h1>Pagos</h1>
        <p className="texto-ayuda">
          Una página de pago por cliente. Los pagos de Mercado Pago se marcan solos; las transferencias las marcas tú.
        </p>

        <div className="kpi-vendedor">
          <div><strong className={atrasados.length ? 'cw-saldo-deuda' : ''}>{atrasados.length}</strong><span>Atrasados</span></div>
          <div><strong>{montos('montoVencido')}</strong><span>Vencido</span></div>
          <div><strong>{montos('montoPorCobrar')}</strong><span>Falta del pago inicial</span></div>
          <div><strong>{alDia.length}</strong><span>Todo listo</span></div>
        </div>

        {error && <p className="login-error">{error}</p>}

        <div className="cw-acciones">
          <button type="button" className="cta-secundaria" onClick={() => setNueva(!nueva)}>{nueva ? 'Cerrar formulario' : '+ Nueva página de pago'}</button>
          <button type="button" className="cta-secundaria" onClick={revisar} disabled={revisando}>{revisando ? 'Revisando…' : 'Revisar en Mercado Pago ahora'}</button>
        </div>
        {nueva && datos && (
          <FormNuevaPagina clientes={sinPagina} montos={datos.montosPorDefecto} token={token} setError={setError} onCambio={async () => { setNueva(false); await cargar(); }} />
        )}

        <div className="pestanas-filtro" style={{ margin: '12px 0 16px' }}>
          {[['TODOS', `Todos (${paginas.length})`], ['ATRASADOS', `Atrasados (${atrasados.length})`], ['FALTA', 'Les falta algo'], ['LISTOS', `Todo listo (${alDia.length})`]].map(([v, t]) => (
            <button key={v} type="button" className={`pestana-filtro ${filtro === v ? 'activa' : ''}`} onClick={() => setFiltro(v)}>{t}</button>
          ))}
        </div>

        {!datos && !error && <p>Cargando…</p>}
        {datos && visibles.length === 0 && <p className="texto-ayuda">No hay páginas de pago en esta vista.</p>}
        {visibles.map((p) => <TarjetaPagina key={p.id} pagina={p} token={token} onCambio={cargar} setError={setError} conNombre />)}
      </div>
    </div>
  );
}
