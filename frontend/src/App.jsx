import { BrowserRouter, Routes, Route, Navigate, Link } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { DataProvider, useData } from "./context/DataContext";
import { ToastProvider } from "./context/ToastContext";
import AppLayout from "./layouts/AppLayout";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Candidatos from "./pages/Candidatos";
import Solicitudes from "./pages/Solicitudes";
import NuevaSolicitud from "./pages/NuevaSolicitud";
import DetalleSolicitud from "./pages/DetalleSolicitud";
import Usuarios from "./pages/Usuarios";
import Contacto from "./pages/Contacto";
import MapaTalento from "./pages/MapaTalento";
import PlanillaInteligente from "./pages/PlanillaInteligente";
import Calendar from "./pages/Calendar";
import Kanban from "./pages/Kanban";
import Jefatura from "./pages/Jefatura";
import PublicLayout from "./layouts/PublicLayout";
import Oportunidades from "./pages/Oportunidades";
import DetalleOferta from "./pages/DetalleOferta";
import FormularioPostulacion from "./pages/FormularioPostulacion";
import OfertasAdmin from "./pages/OfertasAdmin";
import Expediente from "./pages/Expediente";

function PantallaCarga() {
  return (
    <div className="pantalla-carga">
      <i className="bi bi-water fs-1" style={{ color: "var(--turquesa)" }}></i>
      <div className="spinner-border" style={{ color: "var(--turquesa)" }} role="status"></div>
      <p className="text-dark fw-semibold mb-0">Cargando SGP Psicolaboral...</p>
      <p className="text-muted small mb-0">Si es la primera visita, el servidor gratuito puede tardar hasta un minuto en despertar.</p>
    </div>
  );
}

function SoloConPermiso({ permiso, children }) {
  const { permisos } = useAuth();
  return permisos[permiso] ? children : <Navigate to="/" replace />;
}

function AppShell() {
  const { cargando, error, limpiarError } = useData();

  if (cargando) return <PantallaCarga />;

  return (
    <>
      {error && (
        <div className="alert alert-danger alert-dismissible fade show rounded-0 mb-0 text-center position-fixed top-0 start-0 w-100 z-index-1050" style={{ zIndex: 9999 }}>
          <i className="bi bi-exclamation-triangle-fill me-2"></i>{error}
          <button
            type="button"
            className="btn-close"
            data-bs-dismiss="alert"
            aria-label="Cerrar"
            onClick={limpiarError}
          ></button>
        </div>
      )}
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="/" element={<Dashboard />} />
          <Route path="/candidatos" element={<SoloConPermiso permiso="candidatos"><Candidatos /></SoloConPermiso>} />
          <Route path="/candidatos/:id" element={<SoloConPermiso permiso="expediente"><Expediente /></SoloConPermiso>} />
          <Route path="/ofertas" element={<SoloConPermiso permiso="ofertas"><OfertasAdmin /></SoloConPermiso>} />
          <Route path="/mapa-talento" element={<SoloConPermiso permiso="candidatos"><MapaTalento /></SoloConPermiso>} />
          <Route path="/planilla-inteligente" element={<SoloConPermiso permiso="candidatos"><PlanillaInteligente /></SoloConPermiso>} />
          <Route path="/calendario" element={<SoloConPermiso permiso="solicitudes"><Calendar /></SoloConPermiso>} />
          <Route path="/solicitudes" element={<Solicitudes />} />
          <Route path="/tablero" element={<SoloConPermiso permiso="solicitudes"><Kanban /></SoloConPermiso>} />
          <Route path="/jefatura" element={<SoloConPermiso permiso="jefatura"><Jefatura /></SoloConPermiso>} />
          <Route path="/nueva-solicitud" element={<SoloConPermiso permiso="crearSolicitud"><NuevaSolicitud /></SoloConPermiso>} />
          <Route path="/solicitudes/:id" element={<DetalleSolicitud />} />
          <Route path="/usuarios" element={<SoloConPermiso permiso="usuarios"><Usuarios /></SoloConPermiso>} />
          <Route path="/contacto" element={<Contacto />} />
          <Route path="*" element={(
            <div className="container mt-4">
              <div className="estado-vacio">
                <i className="bi bi-compass"></i>
                <h1 className="h4">No encontramos esta página</h1>
                <p>El enlace puede haber cambiado o ya no estar disponible.</p>
                <Link to="/" className="btn btn-primary mt-2"><i className="bi bi-house me-1"></i>Volver al Dashboard</Link>
              </div>
            </div>
          )} />
        </Route>
      </Routes>
    </>
  );
}

function AppContent() {
  const { usuario, cargando } = useAuth();
  if (cargando) return <PantallaCarga />;

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/oportunidades" element={<PublicLayout><Oportunidades /></PublicLayout>} />
        <Route path="/oportunidades/:id" element={<PublicLayout><DetalleOferta /></PublicLayout>} />
        <Route path="/postular/:id" element={<PublicLayout><FormularioPostulacion /></PublicLayout>} />
        <Route path="*" element={usuario ? <DataProvider><AppShell /></DataProvider> : <Login />} />
      </Routes>
    </BrowserRouter>
  );
}

function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <AppContent />
      </ToastProvider>
    </AuthProvider>
  );
}

export default App;