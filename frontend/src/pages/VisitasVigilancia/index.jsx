import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, ScanLine } from "lucide-react";
import VigilanciaLayout from "../../components/VigilanciaLayout";
import useAuthStore from "../../store/authStore";
import { estadoVisita, formatoCodigoVisita, venceEnCaseta, visitas } from "../../api/visitas";
import CamaraVisitas from "./components/CamaraVisitas";

const sentidos = [
    { id: "entrada", nombre: "Entrada", icon: ArrowDownLeft },
    { id: "salida", nombre: "Salida", icon: ArrowUpRight },
];

export default function VisitasVigilancia() {
    const logout = useAuthStore((store) => store.logout);
    const [camara, setCamara] = useState(false);
    const [texto, setTexto] = useState("");
    const [codigo, setCodigo] = useState(null);
    const [pase, setPase] = useState(null);
    const [ocupado, setOcupado] = useState(false);
    const [error, setError] = useState("");
    const consulta = useRef(null);

    const leer = useCallback(async (valor) => {
        setCamara(false);
        setError("");
        setPase(null);
        setCodigo(null);
        consulta.current?.abort();
        const entrada = valor.trim();
        if (!formatoCodigoVisita.test(entrada)) {
            setError("El código no tiene el formato de un pase de San Isidro.");
            return;
        }
        const controller = new AbortController();
        consulta.current = controller;
        setOcupado(true);
        try {
            const data = await visitas.consultar(entrada, controller.signal);
            if (controller.signal.aborted) return;
            setPase(data);
            setCodigo(entrada);
            setTexto("");
        } catch (e) {
            if (!controller.signal.aborted) setError(e.response?.data?.message ?? "No se pudo consultar el pase.");
        } finally {
            if (!controller.signal.aborted) setOcupado(false);
        }
    }, []);

    const errorCamara = useCallback((mensaje) => { setError(mensaje); setCamara(false); }, []);
    useEffect(() => () => consulta.current?.abort(), []);

    const siguiendo = Object.values(pase?.sentidos ?? {}).some((estado) => ["pendiente", "reclamada"].includes(estado));
    useEffect(() => {
        if (!siguiendo || !codigo) return;
        const controller = new AbortController();
        let timer;
        const revisar = async () => {
            try {
                const actualizado = await visitas.consultar(codigo, controller.signal);
                if (controller.signal.aborted) return;
                setPase(actualizado);
                timer = setTimeout(revisar, 2000);
            } catch {
                if (!controller.signal.aborted) setError("Se perdió el seguimiento. Consulta el mismo pase para verificar el resultado.");
            }
        };
        timer = setTimeout(revisar, 1600);
        return () => { controller.abort(); clearTimeout(timer); };
    }, [codigo, siguiendo]);

    async function autorizar(sentido) {
        setOcupado(true);
        setError("");
        try {
            setPase(await visitas.autorizar(codigo, sentido));
        } catch (e) {
            // Una desconexión podría ocurrir después de que Laravel guardó la autorización.
            try { setPase(await visitas.consultar(codigo)); } catch { setPase(null); }
            setError(e.response?.data?.message ?? "Resultado sin confirmar. Consulta el pase antes de proceder.");
        } finally {
            setOcupado(false);
        }
    }

    return <VigilanciaLayout active="visits" onLogout={logout}>
        <section className="glass-card mx-auto max-w-xl space-y-4 p-5 sm:p-7" aria-labelledby="visitas-titulo">
            <h2 id="visitas-titulo" className="text-2xl font-bold tracking-tight text-stone-900">Pases de visita</h2>
            <button type="button" disabled={ocupado} onClick={() => { setCamara(!camara); setError(""); }}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-orange-800 px-4 text-sm font-semibold text-white disabled:opacity-60">
                <ScanLine size={19} aria-hidden="true" /> {camara ? "Cerrar cámara" : "Escanear QR"}
            </button>
            {camara && <CamaraVisitas onCodigo={leer} onError={errorCamara} />}
            <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); leer(texto); }}>
                <label htmlFor="visitas-codigo" className="block text-sm font-medium text-stone-700">Código del pase</label>
                <div className="flex flex-wrap gap-2">
                    <input id="visitas-codigo" autoComplete="off" autoCapitalize="none" spellCheck={false} value={texto}
                        onChange={(event) => setTexto(event.target.value)} className="min-h-11 min-w-0 flex-1 rounded-xl border border-stone-300 bg-white px-3 text-base text-stone-900" />
                    <button type="submit" disabled={!texto.trim() || ocupado} className="min-h-11 rounded-xl border border-stone-300 bg-white px-4 font-semibold text-stone-800 disabled:opacity-50">Consultar</button>
                </div>
            </form>
            {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
            {pase && <div className="space-y-4 rounded-2xl border border-orange-200 bg-orange-50/80 p-4">
                <div aria-live="polite">
                    <p className="text-sm font-medium text-orange-900">Generó este QR</p>
                    <p className="mt-1 break-words text-xl font-bold text-stone-900">{pase.generado_por}</p>
                    <p className="mt-1 text-sm text-stone-700">{pase.domicilio}</p>
                    {pase.simulado && <p className="mt-2 text-sm font-semibold text-orange-900">Prueba sin apertura</p>}
                    <p className="mt-2 text-sm text-stone-700">{pase.estado === "vigente" ? `Vence ${venceEnCaseta(pase.vence_at)} · hora de caseta` : `Pase ${pase.estado}`}</p>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                    {sentidos.map(({ id, nombre, icon }) => {
                        const Icon = icon;
                        const estado = pase.sentidos[id];
                        return <div key={id} className="rounded-xl border border-white bg-white/80 p-3">
                            <p className="flex items-center gap-1.5 font-semibold text-stone-800"><Icon size={17} aria-hidden="true" />{nombre}</p>
                            <p role="status" className="my-2 text-sm text-stone-700">{estadoVisita[estado]}</p>
                            {estado === "disponible" && <button type="button" disabled={ocupado} onClick={() => autorizar(id)}
                                className="min-h-11 w-full rounded-lg bg-stone-900 px-3 text-sm font-semibold text-white disabled:opacity-60">Autorizar {id}</button>}
                        </div>;
                    })}
                </div>
                <button type="button" disabled={ocupado} onClick={() => leer(codigo)} className="min-h-11 rounded-lg px-2 text-sm font-semibold text-orange-900 underline underline-offset-2">Actualizar estado</button>
            </div>}
        </section>
    </VigilanciaLayout>;
}
