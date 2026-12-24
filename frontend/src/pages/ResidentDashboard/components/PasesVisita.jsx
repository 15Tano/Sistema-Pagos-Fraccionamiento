import { useEffect, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Download, QrCode, Share2, Ticket, X } from "lucide-react";
import { estadoVisita, venceEnCaseta, visitas } from "../../../api/visitas";
import "./pases-visita.css";

export default function PasesVisita() {
    const dialogo = useRef(null);
    const [habilitado, setHabilitado] = useState(false);
    const [pases, setPases] = useState([]);
    const [seleccion, setSeleccion] = useState(null);
    const [imagen, setImagen] = useState(null);
    const [ocupado, setOcupado] = useState(false);
    const [error, setError] = useState("");
    const pase = pases.find(({ id }) => id === seleccion) ?? pases[0];
    const codigo = pase?.codigo;
    const qr = imagen?.codigo === codigo ? imagen?.url : null;

    useEffect(() => {
        const controller = new AbortController();
        visitas.propios(controller.signal).then((data) => {
            if (controller.signal.aborted) return;
            setHabilitado(data.habilitado);
            setPases(data.pases);
        }).catch(() => {});
        return () => controller.abort();
    }, []);

    useEffect(() => {
        if (!codigo) return;
        let vigente = true;
        import("qrcode").then(({ default: render }) => render.toDataURL(codigo, {
            errorCorrectionLevel: "M", margin: 4, scale: 10, color: { dark: "#201a18", light: "#ffffff" },
        })).then((url) => {
            if (vigente) setImagen({ codigo, url });
        }).catch(() => { if (vigente) setError("No se pudo dibujar el QR. Recarga el panel."); });
        return () => { vigente = false; };
    }, [codigo]);

    async function crear() {
        setOcupado(true);
        setError("");
        try {
            const nuevo = await visitas.crear();
            setPases((previos) => [nuevo, ...previos]);
            setSeleccion(nuevo.id);
        } catch (e) {
            setError(e.response?.data?.message ?? "No se pudo generar el pase. Intenta de nuevo.");
        } finally {
            setOcupado(false);
        }
    }

    async function cancelar() {
        setOcupado(true);
        setError("");
        try {
            await visitas.cancelar(pase.id);
            setPases((previos) => previos.filter(({ id }) => id !== pase.id));
            setSeleccion(null);
        } catch (e) {
            setError(e.response?.data?.message ?? "No se pudo cancelar el pase.");
        } finally {
            setOcupado(false);
        }
    }

    async function compartir() {
        const bytes = Uint8Array.from(atob(qr.split(",")[1]), (char) => char.charCodeAt(0));
        const archivo = new File([bytes], "visita-san-isidro.png", { type: "image/png" });
        try {
            await navigator.share({ files: [archivo], title: "Pase de visita · San Isidro" });
        } catch (e) {
            if (e.name !== "AbortError") setError("Puedes descargar el QR y enviarlo como imagen.");
        }
    }

    if (!habilitado) return null;

    return <>
        <button className="pase-visita-trigger glass-card" type="button" onClick={() => dialogo.current?.showModal()}>
            <span className="pase-visita-trigger-icon"><Ticket size={23} aria-hidden="true" /></span>
            <span><strong>Pases de visita</strong><small>Invita a alguien con un QR</small></span>
            <QrCode size={21} aria-hidden="true" className="pase-visita-trigger-symbol" />
        </button>
        <dialog ref={dialogo} className="pase-visita-dialog" aria-labelledby="titulo-pase-visita">
            <div className="pase-visita-shell">
                <button type="button" className="pase-visita-close" aria-label="Cerrar pases de visita" onClick={() => dialogo.current?.close()}><X size={22} /></button>
                <div className="pase-visita-info">
                    <h2 id="titulo-pase-visita">{pase?.simulado ? "Pase de prueba" : "Pase de visita"}</h2>
                    <p>Una entrada y una salida. Válido hasta el final del día en caseta.</p>
                    <button type="button" className="pase-visita-primary" disabled={ocupado} onClick={crear}>
                        <QrCode size={19} aria-hidden="true" /> {ocupado ? "Procesando…" : pase ? "Generar otro pase" : "Generar mi QR"}
                    </button>
                    {pases.length > 1 && <label className="pase-visita-select">Pase vigente
                        <select value={pase.id} onChange={(event) => { setError(""); setSeleccion(event.target.value); }}>
                            {pases.map((item, index) => <option key={item.id} value={item.id}>Pase {pases.length - index} · {item.id.slice(0, 6)}</option>)}
                        </select>
                    </label>}
                    {pase && <div className="pase-visita-permisos">
                        <span><ArrowDownLeft size={17} aria-hidden="true" /> Entrada <strong>{estadoVisita[pase.sentidos.entrada]}</strong></span>
                        <span><ArrowUpRight size={17} aria-hidden="true" /> Salida <strong>{estadoVisita[pase.sentidos.salida]}</strong></span>
                    </div>}
                    {error && <p className="pase-visita-error" role="alert">{error}</p>}
                </div>
                <div className="pase-visita-escena">
                    <div key={qr ?? "inicio"} className={`pase-visita-marco ${qr ? "pase-visita-marco-listo" : ""}`}>
                        {qr ? <img src={qr} alt="QR del pase de visita" width="220" height="220" /> : <QrCode size={82} aria-hidden="true" />}
                    </div>
                    {pase && <p className="pase-visita-vence">Vence {venceEnCaseta(pase.vence_at)} · hora de caseta</p>}
                    {qr && <div className="pase-visita-compartir">
                        {typeof navigator.share === "function" && <button type="button" onClick={compartir}><Share2 size={16} aria-hidden="true" /> Compartir</button>}
                        <a href={qr} download="visita-san-isidro.png"><Download size={16} aria-hidden="true" /> Descargar</a>
                    </div>}
                    {pase && <button type="button" className="pase-visita-cancelar" disabled={ocupado} onClick={cancelar}>Cancelar este pase</button>}
                </div>
            </div>
        </dialog>
    </>;
}
