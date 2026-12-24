import { useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import useAuthStore from "./store/authStore";
import Layout from "./components/layout/layout.jsx";
import { linkOneSignalUser, unlinkOneSignalUser } from "./lib/onesignal";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Vecinos from "./pages/Vecinos.jsx";
import Pagos from "./pages/Pagos";
import Tags from "./pages/Tags.jsx";
import Historico from "./pages/Historico";
import ResidentDashboard from "./pages/ResidentDashboard";
import GuestView from "./pages/GuestView.jsx";
import RegistroAccesoVecino from "./pages/RegistroAccesoVecino";
import VistaVigilancia from "./pages/VistaVigilancia";
import Cortes from "./pages/Cortes";
import ControlAcceso from "./pages/ControlAcceso";
import VisitasVigilancia from "./pages/VisitasVigilancia";
import { visitasVisibles } from "./api/visitas";

const PrivateRoute = ({ children, allowedRoles }) => {
    const { isAuthenticated, user } = useAuthStore();
    if (!isAuthenticated) return <Navigate to="/login" replace />;
    if (allowedRoles && !allowedRoles.includes(user?.role))
        return <Navigate to="/login" replace />;
    return children;
};

const AdminRoute = ({ children }) => (
    <PrivateRoute allowedRoles={["admin", "capturista"]}>
        <Layout>{children}</Layout>
    </PrivateRoute>
);

const SoloAdminRoute = ({ children }) => {
    const { user } = useAuthStore();
    if (user?.role !== "admin") return <Navigate to="/" replace />;
    return children;
};

const RootRoute = () => {
    const { isAuthenticated, user } = useAuthStore();
    if (!isAuthenticated) return <Navigate to="/login" replace />;
    if (user?.role === "residente") return <Navigate to="/residente" replace />;
    if (user?.role === "capturista") return <Navigate to="/pagos" replace />;

    return (
        <AdminRoute>
            <Dashboard />
        </AdminRoute>
    );
};

function App() {
    const { isAuthenticated, user } = useAuthStore();

    useEffect(() => {
        if (isAuthenticated && user?.id) {
            linkOneSignalUser(user.id);
        } else {
            unlinkOneSignalUser();
        }
    }, [isAuthenticated, user?.id]);

    return (
        <BrowserRouter>
            <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/guest" element={<GuestView />} />
                <Route path="/" element={<RootRoute />} />
                <Route
                    path="/vecinos"
                    element={
                        <AdminRoute>
                            <Vecinos />
                        </AdminRoute>
                    }
                />
                <Route
                    path="/pagos"
                    element={
                        <AdminRoute>
                            <Pagos />
                        </AdminRoute>
                    }
                />
                <Route
                    path="/tags"
                    element={
                        <AdminRoute>
                            <Tags />
                        </AdminRoute>
                    }
                />
                <Route
                    path="/historico"
                    element={
                        <AdminRoute>
                            <SoloAdminRoute>
                                <Historico />
                            </SoloAdminRoute>
                        </AdminRoute>
                    }
                />

                <Route
                    path="/cortes"
                    element={
                        <AdminRoute>
                            <SoloAdminRoute>
                                <Cortes />
                            </SoloAdminRoute>
                        </AdminRoute>
                    }
                />

                <Route
                    path="/residente"
                    element={
                        <PrivateRoute allowedRoles={["residente"]}>
                            <ResidentDashboard />
                        </PrivateRoute>
                    }
                />

                <Route
                    path="/capturista/registro-acceso"
                    element={<RegistroAccesoVecino />}
                />

                <Route path="/vigilancia" element={<VistaVigilancia />} />
                <Route path="/vigilancia/lecturas" element={
                    <PrivateRoute allowedRoles={["admin", "vigilancia"]}><ControlAcceso vigilancia /></PrivateRoute>
                } />
                {visitasVisibles && <Route path="/vigilancia/visitas" element={
                    <PrivateRoute allowedRoles={["vigilancia"]}><VisitasVigilancia /></PrivateRoute>
                } />}
                <Route path="/control-acceso" element={
                    <PrivateRoute allowedRoles={["admin", "vigilancia"]}><ControlAcceso /></PrivateRoute>
                } />

                <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
        </BrowserRouter>
    );
}

export default App;
