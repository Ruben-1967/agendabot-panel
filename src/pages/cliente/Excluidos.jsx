// "Más > Números que no contesta" del panel de clientes (30-dic-2026).
import { useOutletContext } from 'react-router-dom';
import NumerosExcluidos from '../../components/NumerosExcluidos';

export default function Excluidos() {
  const { token } = useOutletContext();
  return <NumerosExcluidos token={token} />;
}
