// Números que el asistente no contesta (30-dic-2026): familiares, amigos, proveedores. Se usa en
// "Números de WhatsApp" y en el panel de clientes (/cliente/excluidos).
import { useEffect, useState } from 'react';
import { fetchNumerosExcluidos, excluirNumero, quitarNumeroExcluido } from '../api/client';
import './NumerosExcluidos.css';

export default function NumerosExcluidos({ token }) {
  const [numeros, setNumeros] = useState(null);
  const [telefono, setTelefono] = useState('');
  const [nombre, setNombre] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    // Sin acceso o sin respuesta: la sección no se muestra.
    fetchNumerosExcluidos(token).then((r) => setNumeros(r.numeros)).catch(() => setNumeros(null));
  }, [token]);

  if (!numeros) return null;

  async function agregar(e) {
    e.preventDefault();
    setError('');
    setGuardando(true);
    try {
      const { numero } = await excluirNumero(token, { telefono, nombre });
      setNumeros((antes) => [numero, ...antes.filter((n) => n.id !== numero.id)]);
      setTelefono('');
      setNombre('');
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  }

  async function quitar(id) {
    setError('');
    try {
      await quitarNumeroExcluido(token, id);
      setNumeros((antes) => antes.filter((n) => n.id !== id));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="excluidos">
      <h2>Números que el asistente no contesta</h2>
      <p>Familiares, amigos o proveedores. Sus mensajes te llegan igual a WhatsApp y los contestas tú.</p>
      <form onSubmit={agregar}>
        <input type="tel" value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="+56 9 1234 5678" aria-label="Número" required />
        <input type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre (opcional)" aria-label="Nombre" maxLength={60} />
        <button type="submit" disabled={guardando}>{guardando ? 'Guardando…' : 'Agregar número'}</button>
      </form>
      {error && <p className="error">{error}</p>}
      <ul>
        {numeros.map((n) => (
          <li key={n.id}>
            <span>+{n.telefono}{n.nombre ? ` · ${n.nombre}` : ''}</span>
            <button type="button" onClick={() => quitar(n.id)}>Quitar</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
