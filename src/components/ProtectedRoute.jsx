import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/**
 * Envuelve una ruta y exige sesión iniciada.
 * Si se pasa `rolesPermitidos`, además exige que el rol del usuario esté incluido.
 */
export default function ProtectedRoute({ children, rolesPermitidos }) {
  const { usuario, cargandoSesion } = useAuth();
  const location = useLocation();

  if (cargandoSesion) {
    return <div className="pantalla-carga">Cargando sesión…</div>;
  }

  if (!usuario) {
    // Se recuerda adónde iba (ej. /cliente desde la app instalada) para volver después del login.
    return <Navigate to="/login" replace state={{ desde: location.pathname }} />;
  }

  if (rolesPermitidos && !rolesPermitidos.includes(usuario.rol)) {
    // Usuario autenticado pero sin permiso para esta sección:
    // lo mandamos a su propio panel según su rol.
    const destino = usuario.rol === 'PROFESIONAL' ? '/profesional' : '/admin';
    return <Navigate to={destino} replace />;
  }

  return children;
}
