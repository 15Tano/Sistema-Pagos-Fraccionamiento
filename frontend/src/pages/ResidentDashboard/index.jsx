import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import api from "../../lib/axios";
import useAuthStore from "../../store/authStore";
import { getAvisos } from "../../api/avisos";
import PasesVisita from "./components/PasesVisita";
import { visitasVisibles } from "../../api/visitas";
import { logout as apiLogout } from "../../api/auth";
import NotificationBanner from "../../components/NotificationBanner";

import useModal from "./useModal";
import { calcularEstado } from "./dashboardHelpers";

import DashboardHeader from "./components/DashboardHeader";
import AccionesRapidas from "./components/AccionesRapidas";
import Semaforo from "./components/Semaforo";
import TablonAvisoResidente from "./components/TablonAvisoResidente";
import HistorialPagos from "./components/HistorialPagos";
import PantallaBloqueada from "./components/PantallaBloqueada";
import ModalContacto from "./components/ModalContacto";
import ModalRecibo from "./components/ModalRecibo";
import ModalCamaras from "./components/ModalCamaras";
import DeveloperBadge from "../../components/DeveloperBadge";

import { getEncuestaActiva, votarEncuesta } from "../../api/encuestas";
import ModalEncuesta from "./components/ModalEncuesta";
import BotonEncuesta from "./components/BotonEncuesta";

import TemporadaProvider from "../../components/TemporadaProvider";
import { useTemporada } from "../../hooks/useTemporada";
import { useFechaMexico } from "../../hooks/useFechaMexico";
import EscenaHalloween from "../../components/decoraciones/EscenaHalloween";
import { EscenaNavidad } from "../../components/decoraciones/Navidad";
import PapelPicado from "../../components/decoraciones/PapelPicado";

console.log("VERSION 2.0 - CARGADA");

export default function ResidentDashboard() {
    const { user, logout: storeLogout } = useAuthStore();
    const tema = useTemporada();
    const fecha = useFechaMexico();
    const [pagos, setPagos] = useState([]);
    const [avisos, setAvisos] = useState([]);
    const [loadingPagos, setLoadingPagos] = useState(true);
    const [cargaPagosIncompleta, setCargaPagosIncompleta] = useState(false);
    const [lastSync, setLastSync] = useState(null);
    const [pagoSeleccionado, setPagoSeleccionado] = useState(null);
    const [encuesta, setEncuesta] = useState(null);
    const [yaVotoEncuesta, setYaVotoEncuesta] = useState(true);
    const [opcionVotada, setOpcionVotada] = useState(null);
    const [resultadosEncuesta, setResultadosEncuesta] = useState(null);
    const consultaPagos = useRef(null);

    const correo = useModal();
    const camaras = useModal();
    const recibo = useModal(() => setPagoSeleccionado(null));
    const encuestaModal = useModal();

    const openRecibo = useCallback(
        (pago) => {
            setPagoSeleccionado(pago);
            recibo.open();
        },
        [recibo],
    );

    const fetchPagos = useCallback(async () => {
        consultaPagos.current?.abort();
        const controller = new AbortController();
        consultaPagos.current = controller;

        const todosLosPagos = [];
        let cargaCompleta = false;
        try {
            // Incluye todo el historial: los pagos adelantados pueden ocupar
            // la primera página y dejar fuera el mes que determina el acceso.
            let pagina = 1;
            let ultimaPagina = 1;
            do {
                const pagosRes = await api.get("/pagos/mis-pagos", {
                    params: { page: pagina },
                    signal: controller.signal,
                });
                const resultado = pagosRes.data;
                const pagosPagina = Array.isArray(resultado)
                    ? resultado
                    : resultado?.data;
                if (!Array.isArray(pagosPagina)) {
                    throw new Error("Respuesta de pagos inválida");
                }
                todosLosPagos.push(...pagosPagina);
                ultimaPagina = resultado.last_page || 1;
                pagina += 1;
            } while (pagina <= ultimaPagina);
            cargaCompleta = true;
        } catch (e) {
            if (!controller.signal.aborted) {
                console.error("Error cargando pagos:", e);
            }
        } finally {
            if (!controller.signal.aborted) {
                setPagos(todosLosPagos);
                setCargaPagosIncompleta(!cargaCompleta);
                setLastSync(cargaCompleta ? new Date() : null);
                setLoadingPagos(false);
            }
        }
        return !controller.signal.aborted;
    }, []);

    const fetchData = useCallback(async () => {
        if (!(await fetchPagos())) return;

        try {
            const avisosRes = await getAvisos();
            setAvisos(avisosRes.data || []);
        } catch (e) {
            console.error("Error cargando avisos:", e);
        }

        try {
            const encuestaRes = await getEncuestaActiva();
            setEncuesta(encuestaRes.data.encuesta || null);
            setYaVotoEncuesta(encuestaRes.data.ya_voto ?? true);
            setOpcionVotada(encuestaRes.data.opcion_votada ?? null);
            setResultadosEncuesta(encuestaRes.data.resultados ?? null);
        } catch {}
    }, [fetchPagos]);

    useEffect(() => {
        fetchData();
        return () => consultaPagos.current?.abort();
    }, [fetchData]);

    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const reciboUuid = params.get("recibo");
        if (reciboUuid && pagos.length > 0) {
            const pago = pagos.find((p) => p.uuid === reciboUuid);
            if (pago) {
                openRecibo(pago);
            }
        }
    }, [pagos, openRecibo]);

    const handleVotarEncuesta = useCallback(
        async (opcionIndex) => {
            const res = await votarEncuesta(encuesta.id, opcionIndex);
            setYaVotoEncuesta(true);
            setOpcionVotada(res.data.opcion_votada);
            setResultadosEncuesta(res.data.resultados);
        },
        [encuesta],
    );

    useEffect(() => {
        if (encuesta?.activa && !yaVotoEncuesta) {
            encuestaModal.open();
        }
    }, [encuesta, yaVotoEncuesta]);

    const estado = useMemo(() => calcularEstado(pagos, fecha), [pagos, fecha]);

    const diasBloqueado = Number(fecha.slice(-2));

    const handleLogout = useCallback(async () => {
        try {
            await apiLogout();
        } catch {}
        storeLogout();
        window.location.href = "/login";
    }, [storeLogout]);

    const tags = user?.tags || [];

    // ── Loading inicial ──
    if (loadingPagos) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-stone-50/50">
                <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    const avisoCargaPagos = cargaPagosIncompleta && (
        <div className="glass-card flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <p role="status" className="text-sm font-medium text-stone-700">
                {estado.color === "rojo"
                    ? "No pudimos verificar tu estado de pago."
                    : "No pudimos cargar todo tu historial de pagos."}
            </p>
            <button
                type="button"
                onClick={() => {
                    setLoadingPagos(true);
                    return fetchPagos();
                }}
                className="rounded-xl bg-orange-700 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-800"
            >
                Reintentar
            </button>
        </div>
    );

    // ── Pantalla de bloqueo ──
    if (estado.color === "rojo") {
        if (cargaPagosIncompleta) {
            return (
                <div className="flex min-h-dvh items-center justify-center bg-stone-50/50 p-4">
                    {avisoCargaPagos}
                </div>
            );
        }

        return (
            <PantallaBloqueada
                user={user}
                estado={estado}
                diasBloqueado={diasBloqueado}
                tags={tags}
                onLogout={handleLogout}
                correo={correo}
            />
        );
    }

    return (
        <TemporadaProvider>
            <div className="dashboard-root min-h-dvh p-4 md:p-6 bg-stone-50/50 relative overflow-hidden">
                {tema.decoraciones.includes("escenaNavidad") && <EscenaNavidad />}
                {tema.decoraciones.includes("escenaHalloween") && <EscenaHalloween />}
                {tema.decoraciones.includes("papelPicado") && <PapelPicado />}
                <div className="dashboard-contenido max-w-2xl mx-auto flex flex-col gap-5 relative z-10">
                    {/* Elementos decorativos de fondo — ahora DENTRO del mismo
                    stacking context que las tarjetas, para que el
                    backdrop-filter de las cards sí las capture */}
                    <div className="blob-glow-1 absolute top-[-10%] left-[-10%] w-96 h-96 bg-orange-200/30 rounded-full blur-3xl pointer-events-none z-0" />
                    <div className="blob-glow-2 absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-stone-200/50 rounded-full blur-3xl pointer-events-none z-0" />

                    <NotificationBanner />

                    <DashboardHeader
                        user={user}
                        tags={tags}
                        onLogout={handleLogout}
                    />

                    <AccionesRapidas
                        onAbrirCorreo={correo.open}
                        onAbrirCamaras={camaras.open}
                    />

                    {visitasVisibles && <PasesVisita />}
                    <Semaforo estado={estado} />

                    <TablonAvisoResidente avisos={avisos} />

                    {avisoCargaPagos}
                    <HistorialPagos
                        pagos={pagos}
                        loading={loadingPagos}
                        onVerRecibo={openRecibo}
                    />

                    <ModalContacto
                        isOpen={correo.isOpen}
                        isVisible={correo.isVisible}
                        onClose={correo.close}
                        email="casetasanisidro088@gmail.com"
                    />

                    <ModalRecibo
                        isOpen={recibo.isOpen}
                        isVisible={recibo.isVisible}
                        onClose={recibo.close}
                        pago={pagoSeleccionado}
                    />

                    <ModalCamaras
                        isOpen={camaras.isOpen}
                        isVisible={camaras.isVisible}
                        onClose={camaras.close}
                    />

                    <ModalEncuesta
                        isOpen={encuestaModal.isOpen}
                        isVisible={encuestaModal.isVisible}
                        onClose={encuestaModal.close}
                        encuesta={encuesta}
                        yaVoto={yaVotoEncuesta}
                        opcionVotada={opcionVotada}
                        resultados={resultadosEncuesta}
                        onVotar={handleVotarEncuesta}
                    />

                    {encuesta?.activa && !yaVotoEncuesta && (
                        <BotonEncuesta onClick={encuestaModal.open} />
                    )}

                    <DeveloperBadge />

                    {/* Pie: última sincronización */}
                    {lastSync && (
                        <p className="text-center text-xs font-medium text-stone-400 pb-4 mix-blend-multiply">
                            Última actualización:{" "}
                            {lastSync.toLocaleTimeString("es-MX", {
                                hour: "2-digit",
                                minute: "2-digit",
                            })}{" "}
                            ·{" "}
                            {lastSync.toLocaleDateString("es-MX", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                            })}
                        </p>
                    )}
                </div>
            </div>
        </TemporadaProvider>
    );
}
