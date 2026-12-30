import React, { useState, useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { VendedorAuthProvider } from './context/VendedorAuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import ProtectedRouteVendedor from './components/ProtectedRouteVendedor';
import ProtectedRouteVendedorAdmin from './components/ProtectedRouteVendedorAdmin';
import Login from './pages/Login';
import AdminLayout from './pages/AdminLayout';
import ProfesionalLayout from './pages/ProfesionalLayout';
import Placeholder from './pages/Placeholder';
import Productos from './pages/admin/Productos';
import Campanas from './pages/admin/Campanas';
import PedidosHoy from './pages/admin/PedidosHoy';
import ConfiguracionAgenda from './pages/admin/ConfiguracionAgenda';
import GestionProfesionales from './pages/admin/GestionProfesionales';
import InformacionNegocio from './pages/admin/InformacionNegocio';
import ConectarWhatsApp from './pages/admin/ConectarWhatsApp';
import ConectarInstagram from './pages/admin/ConectarInstagram';
import ConectarFacebook from './pages/admin/ConectarFacebook';
import Dashboard from './pages/admin/Dashboard';
import DashboardReservas from './pages/admin/DashboardReservas';
import Clientes from './pages/admin/Clientes';
import TablaCitas from './pages/admin/TablaCitas';
import Reservas from './pages/admin/Reservas';
import HorasBox from './pages/admin/HorasBox';
import ListaEspera from './pages/admin/ListaEspera';
import CatalogoVisual from './pages/admin/CatalogoVisual';
import RecordatorioControlAnual from './pages/admin/RecordatorioControlAnual';
import ChatsEnVivo from './pages/admin/ChatsEnVivo';
import OptInMarketing from './pages/admin/OptInMarketing';
import MiPerfil from './pages/admin/MiPerfil';
import LoginVendedor from './pages/vendedor/LoginVendedor';
import NuevaDemo from './pages/vendedor/NuevaDemo';
import MisDemos from './pages/vendedor/MisDemos';
import Ranking from './pages/vendedor/Ranking';
import GestionVenta from './pages/vendedor/GestionVenta';
import ClientesVendedor from './pages/vendedor/admin/Clientes';
import ExcedenteCitas from './pages/vendedor/admin/ExcedenteCitas';
import ClientesWeb from './pages/vendedor/admin/ClientesWeb';
import Pagos from './pages/vendedor/admin/Pagos';
import CalidadWhatsApp from './pages/vendedor/admin/CalidadWhatsApp';
import AdminVendedores from './pages/vendedor/admin/AdminVendedores';
import Leads from './pages/vendedor/admin/Leads';
import ReporteOrigenCaso from './pages/vendedor/ReporteOrigenCaso';
import CatalogoVisualDemoAdmin from './pages/vendedor/admin/CatalogoVisualDemoAdmin';
import ActivarCuenta from './pages/ActivarCuenta';
import OlvidePassword from './pages/OlvidePassword';
import ElegirPlan from './pages/ElegirPlan';
import ResultadoSuscripcion from './pages/ResultadoSuscripcion';
import ClienteLayout, { CLAVE_ULTIMO_PANEL } from './pages/cliente/ClienteLayout';
import ContactosCliente from './pages/cliente/Contactos';
import AsistenteCliente from './pages/cliente/Asistente';
import PromocionesCliente from './pages/cliente/Promociones';
import MasCliente from './pages/cliente/Mas';
import ProductosCliente from './pages/cliente/Productos';
import LocalCliente from './pages/cliente/Local';
import VisitasCliente from './pages/cliente/Visitas';
import ExcluidosCliente from './pages/cliente/Excluidos';

function RaizSegunSesion() {
  const { usuario, cargandoSesion } = useAuth();
  const { vendedor, cargandoSesionVendedor } = useAuth();

  if (cargandoSesion || cargandoSesionVendedor) {
    return <div className="pantalla-carga">Cargando...</div>;
  }

  // Quien usó por última vez el panel de su sitio (/cliente) vuelve ahí.
  if (usuario) return <Navigate to={usuario.rol === 'ADMIN' && localStorage.getItem(CLAVE_ULTIMO_PANEL) === 'cliente' ? '/cliente' : '/admin'} replace />;
  if (vendedor) return <Navigate to="/vendedor/mis-demos" replace />;
  return <Navigate to="/login" replace />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<RaizSegunSesion />} />
      <Route path="/login" element={<Login />} />

      <Route
        path="/admin"
        element={
          <ProtectedRoute rolesPermitidos={['ADMIN', 'RECEPCION']}>
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<InicioAdmin />} />
        <Route path="tabla-citas" element={<TablaCitas />} />
        <Route path="reservas" element={<Reservas />} />
        <Route path="horas-box" element={<HorasBox />} />
        <Route path="configuracion-agenda" element={<ConfiguracionAgenda />} />
        <Route path="profesionales" element={<GestionProfesionales />} />
        <Route path="informacion-negocio" element={<InformacionNegocio />} />
        <Route path="conectar-whatsapp" element={<ConectarWhatsApp />} />
        <Route path="conectar-instagram" element={<ConectarInstagram />} />
        <Route path="conectar-facebook" element={<ConectarFacebook />} />
        <Route path="clientes" element={<Clientes />} />
        <Route path="opt-in" element={<OptInMarketing />} />
        <Route path="lista-espera" element={<ListaEspera />} />
        <Route path="catalogo-visual" element={<CatalogoVisual />} />
        <Route path="recordatorio-control-anual" element={<RecordatorioControlAnual />} />
        <Route path="chats" element={<ChatsEnVivo />} />
        <Route path="productos" element={<Productos />} />
        <Route path="campanas" element={<Campanas />} />
        <Route path="pedidos" element={<PedidosHoy />} />
        <Route path="mi-perfil" element={<MiPerfil />} />
      </Route>

      {/* Panel de clientes (2026-12-15): el panel del sitio web de cada negocio, para el celular. */}
      <Route
        path="/cliente"
        element={
          <ProtectedRoute rolesPermitidos={['ADMIN']}>
            <ClienteLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<ProductosCliente />} />
        <Route path="contactos" element={<ContactosCliente />} />
        <Route path="asistente" element={<AsistenteCliente />} />
        <Route path="promociones" element={<PromocionesCliente />} />
        <Route path="mas" element={<MasCliente />} />
        <Route path="local" element={<LocalCliente />} />
        <Route path="visitas" element={<VisitasCliente />} />
        <Route path="excluidos" element={<ExcluidosCliente />} />
      </Route>

      <Route
        path="/profesional"
        element={
          <ProtectedRoute rolesPermitidos={['PROFESIONAL']}>
            <ProfesionalLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Placeholder titulo="Mi agenda" />} />
        <Route path="disponibilidad" element={<Placeholder titulo="Mi disponibilidad" />} />
      </Route>

      <Route path="/vendedor/login" element={<LoginVendedor />} />
      <Route
        path="/vendedor/nueva-demo"
        element={
          <ProtectedRouteVendedor>
            <NuevaDemo />
          </ProtectedRouteVendedor>
        }
      />
    <Route
        path="/vendedor/mis-demos"
        element={
          <ProtectedRouteVendedor>
            <MisDemos />
          </ProtectedRouteVendedor>
        }
      />
      <Route
        path="/vendedor/ranking"
        element={
          <ProtectedRouteVendedor>
            <Ranking />
          </ProtectedRouteVendedor>
        }
      />
      <Route
        path="/vendedor/gestion/:demoId"
        element={
          <ProtectedRouteVendedor>
            <GestionVenta />
          </ProtectedRouteVendedor>
        }
      />
      <Route
        path="/vendedor/admin/clientes"
        element={
          <ProtectedRouteVendedorAdmin>
            <ClientesVendedor />
          </ProtectedRouteVendedorAdmin>
        }
      />
      <Route
        path="/vendedor/admin/clientes-web"
        element={
          <ProtectedRouteVendedorAdmin>
            <ClientesWeb />
          </ProtectedRouteVendedorAdmin>
        }
      />
      <Route
        path="/vendedor/admin/pagos"
        element={
          <ProtectedRouteVendedorAdmin>
            <Pagos />
          </ProtectedRouteVendedorAdmin>
        }
      />
      <Route
        path="/vendedor/admin/excedente-citas"
        element={
          <ProtectedRouteVendedorAdmin>
            <ExcedenteCitas />
          </ProtectedRouteVendedorAdmin>
        }
      />
      <Route
        path="/vendedor/admin/calidad-whatsapp"
        element={
          <ProtectedRouteVendedorAdmin>
            <CalidadWhatsApp />
          </ProtectedRouteVendedorAdmin>
        }
      />
      <Route
        path="/vendedor/admin/vendedores"
        element={
          <ProtectedRouteVendedorAdmin>
            <AdminVendedores />
          </ProtectedRouteVendedorAdmin>
        }
      />
      <Route
        path="/vendedor/admin/leads"
        element={
          <ProtectedRouteVendedorAdmin>
            <Leads />
          </ProtectedRouteVendedorAdmin>
        }
      />
      <Route
        path="/vendedor/reporte-origen-caso"
        element={
          <ProtectedRouteVendedor>
            <ReporteOrigenCaso />
          </ProtectedRouteVendedor>
        }
      />
      <Route
        path="/vendedor/admin/catalogo-demo"
        element={
          <ProtectedRouteVendedorAdmin>
            <CatalogoVisualDemoAdmin />
          </ProtectedRouteVendedorAdmin>
        }
      />

      <Route path="/activar-cuenta" element={<ActivarCuenta />} />
      <Route path="/olvide-password" element={<OlvidePassword />} />
      <Route path="/suscripcion/elegir-plan" element={<ElegirPlan />} />
      <Route path="/suscripcion/resultado" element={<ResultadoSuscripcion />} />

      <Route path="*" element={<Navigate to="/" replace />} />


    </Routes>
  );
}

// Con reservas por noche el Dashboard muestra reservas y no citas.
function InicioAdmin() {
  const { usuario } = useAuth();
  return usuario?.panelReservas ? <DashboardReservas /> : <Dashboard />;
}

export default function App() {
  return (
    <AuthProvider>
      <VendedorAuthProvider>
        <AppRoutes />
      </VendedorAuthProvider>
    </AuthProvider>
  );
}
