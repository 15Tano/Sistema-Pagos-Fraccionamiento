import { useEffect, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Download, MessageCircle, QrCode, Share2, Ticket, X } from "lucide-react";
import { estadoVisita, venceEnCaseta, visitas } from "../../../api/visitas";
import { dibujarQrVisita, enlaceWhatsAppVisita } from "../../../lib/qrVisitas";
import "./pases-visita.css";

export default function PasesVisita() {
    const dialogo = useRef(null);
    const [habilitado, setHabilitado] = useState(false);
    const [pases, setPases] = useState([]);
    const [seleccion, setSeleccion] = useState(null);
    const [imagen, setImagen] = useState(null);
    const [operacion, setOperacion] = useState(null);
    const [error, setError] = useState("");
    const pase = pases.find(({ id }) => id === seleccion) ?? pases[0];
    const codigo = pase?.codigo;
    const qr = imagen?.codigo === codigo ? imagen?.url : null;
    const generando = operacion === "crear" || Boolean(codigo && !qr && !error);
    const qrVisible = generando ? null : qr;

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
        dibujarQrVisita(codigo).then((url) => {
            if (vigente) setImagen({ codigo, url });
        }).catch(() => { if (vigente) setError("No se pudo dibujar el QR. Recarga el panel."); });
        return () => { vigente = false; };
    }, [codigo]);

    async function crear() {
        setOperacion("crear");
        setError("");
        try {
            const nuevo = await visitas.crear();
            setPases((previos) => [nuevo, ...previos]);
            setSeleccion(nuevo.id);
        } catch (e) {
            setError(e.response?.data?.message ?? "No se pudo generar el pase. Intenta de nuevo.");
        } finally {
            setOperacion(null);
        }
    }

    async function cancelar() {
        setOperacion("cancelar");
        setError("");
        try {
            await visitas.cancelar(pase.id);
            setPases((previos) => previos.filter(({ id }) => id !== pase.id));
            setSeleccion(null);
        } catch (e) {
            setError(e.response?.data?.message ?? "No se pudo cancelar el pase.");
        } finally {
            setOperacion(null);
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
                    <button type="button" className="pase-visita-primary" disabled={Boolean(operacion)} onClick={crear}>
                        <QrCode size={19} aria-hidden="true" /> {generando ? "Generando QR…" : pase ? "Generar otro pase" : "Generar mi QR"}
                    </button>
                    {pases.length > 1 && <label className="pase-visita-select">Pase vigente
                        <select value={pase.id} disabled={Boolean(operacion)} onChange={(event) => { setError(""); setSeleccion(event.target.value); }}>
                            {pases.map((item, index) => <option key={item.id} value={item.id}>Pase {pases.length - index} · {item.id.slice(0, 6)}</option>)}
                        </select>
                    </label>}
                    {pase && <div className="pase-visita-permisos">
                        <span><ArrowDownLeft size={17} aria-hidden="true" /> Entrada <strong>{estadoVisita[pase.sentidos.entrada]}</strong></span>
                        <span><ArrowUpRight size={17} aria-hidden="true" /> Salida <strong>{estadoVisita[pase.sentidos.salida]}</strong></span>
                    </div>}
                    {error && <p className="pase-visita-error" role="alert">{error}</p>}
                </div>
                <div className={`pase-visita-escena ${qrVisible ? "pase-visita-escena-lista" : ""}`} aria-busy={generando}>
                    <div className="pase-visita-qr" key={qrVisible ? codigo : "espera"}>
                        <div className={`pase-visita-marco ${qrVisible ? "pase-visita-marco-listo" : ""}`}>
                            {qrVisible ? <img src={qrVisible} alt="QR del pase de visita" width="220" height="220" />
                                : <div className={`pase-visita-sello ${generando ? "pase-visita-sello-activo" : ""}`} aria-hidden="true">
                                    <QrCode size={66} />
                                </div>}
                        </div>
                    </div>
                    <div className="pase-visita-acciones">
                        {pase && !generando && <p className="pase-visita-vence">Vence {venceEnCaseta(pase.vence_at)} · hora de caseta</p>}
                        {qrVisible && <div className="pase-visita-compartir">
                            <a className="pase-visita-whatsapp" href={enlaceWhatsAppVisita(pase, window.location.origin)} target="_blank" rel="noreferrer">
                                <MessageCircle size={17} aria-hidden="true" /> Enviar por WhatsApp
                            </a>
                            {typeof navigator.share === "function" && <button type="button" onClick={compartir}><Share2 size={16} aria-hidden="true" /> Compartir</button>}
                            <a href={qrVisible} download="visita-san-isidro.png"><Download size={16} aria-hidden="true" /> Descargar</a>
                        </div>}
                        {pase && !generando && <button type="button" className="pase-visita-cancelar" disabled={Boolean(operacion)} onClick={cancelar}>Cancelar este pase</button>}
                    </div>
                </div>
            </div>
        </dialog>
    </>;
}
