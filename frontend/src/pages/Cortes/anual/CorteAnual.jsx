import { useCallback, useEffect, useRef, useState } from "react";
import {
    ArrowDownToLine, CalendarDays, ChartNoAxesCombined, CircleCheck, LockKeyhole,
    Plus, RefreshCw, RotateCcw, Scale,
} from "lucide-react";
import GlassPanel from "../../../components/GlassPanel";
import { formatFecha, formatFechaHora, hoyMX } from "../formatters";
import { consultarAnual, ejecutarOperacion, guardarAnual } from "./api";
import BitacoraAnual from "./BitacoraAnual";
import MesesCorte from "./MesesCorte";
import MovimientosAnual from "./MovimientosAnual";
import OperacionAnual from "./OperacionAnual";
import { mensajeError, mesNombre, money, moneyInput, parseMoney } from "./formato";
import "./corte-anual.css";

function descargarCierre(corte) {
    const { cierre, resumen } = corte;
    const importe = (n) => (n / 100).toFixed(2);
    const filas = [
        ["Corte anual", corte.anio],
        ["Desde", `${corte.anio}-01-01`],
        ["Hasta", corte.hasta],
        ["Firma", cierre.datos.firma],
        ["Cerrado por", cierre.usuario],
        ["Fecha de cierre", formatFechaHora(cierre.created_at)],
        ["Nota", cierre.datos.motivo ?? ""],
        [],
        ["Mes", "Ordinarios (MXN)", "Especiales (MXN)", "Extraordinarios (MXN)", "Tags (MXN)", "Registrado (MXN)", "Ajustes (MXN)", "Esperado (MXN)", "Movimientos"],
        ...resumen.meses.map(({ mes, conceptos, registrado, ajustes, esperado, movimientos }) => [
            mesNombre(mes), importe(conceptos.ordinario), importe(conceptos.especial),
            importe(conceptos.extraordinario), importe(conceptos.tag),
            importe(registrado), importe(ajustes), importe(esperado), movimientos,
        ]),
        [],
        ["Registrado (MXN)", importe(resumen.total.registrado)],
        ["Ajustes (MXN)", importe(resumen.total.ajustes)],
        ["Esperado (MXN)", importe(resumen.total.esperado)],
        ["Comprobado (MXN)", importe(resumen.total.comprobado)],
        ["Diferencia (MXN)", importe(resumen.total.diferencia)],
    ];
    const escapar = (valor) => {
        const texto = String(valor);
        const formula = /^[\s]*[=+@-]/.test(texto) && !/^-?\d+(\.\d+)?$/.test(texto);
        return `"${(formula ? "'" + texto : texto).replaceAll('"', '""')}"`;
    };
    const csv = "\uFEFF" + filas.map((fila) => fila.map(escapar).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `corte-anual-${corte.hasta}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Conciliacion({ corte, bloqueado, onGuardar, onOperacion }) {
    const { total } = corte.resumen;
    const [hasta, setHasta] = useState(corte.hasta);
    const [importe, setImporte] = useState(moneyInput(total.comprobado));
    const [error, setError] = useState("");
    const comprobado = parseMoney(importe);
    const fechaEditada = hasta !== corte.hasta;
    const editado = fechaEditada || comprobado !== total.comprobado || (importe !== "" && comprobado === null);
    const diferencia = fechaEditada || comprobado === null ? null : comprobado - total.esperado;

    async function guardar(evento) {
        evento.preventDefault();
        if (importe !== "" && comprobado === null) {
            setError("Escribe el monto sin separador de miles y con hasta dos decimales.");
            return;
        }
        setError("");
        try {
            await onGuardar({ hasta, comprobado_centavos: comprobado });
        } catch (e) {
            setError(mensajeError(e, "No se pudo guardar el borrador."));
        }
    }

    return (
        <GlassPanel size="lg" className="ca-conciliacion">
            <div className="ca-panel-header">
                <div><h3>Conciliación</h3><p>Compara el sistema con tus comprobantes.</p></div>
                <span className="ca-icono"><Scale size={21} aria-hidden="true" /></span>
            </div>
            <dl className="ca-desglose">
                <div><dt>Registrado</dt><dd>{money(total.registrado)}</dd></div>
                <div><dt>Ajustes netos</dt><dd>{total.ajustes > 0 ? "+" : ""}{money(total.ajustes)}</dd></div>
                <div><dt>Esperado</dt><dd>{money(total.esperado)}</dd></div>
                {corte.cierre && <div><dt>Comprobado</dt><dd>{money(total.comprobado)}</dd></div>}
            </dl>
            <div className={`ca-diferencia ${diferencia === 0 ? "ca-cuadrado" : diferencia === null ? "" : "ca-pendiente"}`} aria-live="polite">
                <div>
                    <span>Diferencia</span>
                    <small>{diferencia === 0 ? "Cuadra" : diferencia === null ? "Por conciliar" : diferencia > 0 ? "Sobrante" : "Faltante"}</small>
                </div>
                <b>{diferencia > 0 ? "+" : ""}{money(diferencia)}</b>
            </div>
            {corte.cierre ? (
                <div className="ca-cierre-acciones">
                    <p className="ca-nota">Firmado por <strong>{corte.cierre.datos.firma}</strong> · {formatFechaHora(corte.cierre.created_at)}</p>
                    {corte.cierre.datos.motivo && <p className="ca-nota">{corte.cierre.datos.motivo}</p>}
                    <div className="ca-botonera">
                        <button type="button" className="ca-primario" onClick={() => descargarCierre(corte)}>
                            <ArrowDownToLine size={16} aria-hidden="true" /> Descargar CSV
                        </button>
                        <button type="button" className="ca-boton" disabled={bloqueado} onClick={() => onOperacion({ tipo: "reabrir" })}>
                            <RotateCcw size={15} aria-hidden="true" /> Reabrir
                        </button>
                    </div>
                </div>
            ) : (
                <form className="ca-formulario" onSubmit={guardar}>
                    <label>Fecha de corte
                        <input type="date" value={hasta} min={`${corte.anio}-01-01`} max={corte.fecha_maxima}
                            onChange={(e) => { setHasta(e.target.value); setImporte(""); }} required disabled={bloqueado} />
                    </label>
                    <label>Ingresos comprobados en MXN
                        <input value={importe} inputMode="decimal" maxLength={12} placeholder="0.00"
                            onChange={(e) => setImporte(e.target.value)} disabled={bloqueado} />
                    </label>
                    {error && <p role="alert" className="ca-aviso ca-aviso-error">{error}</p>}
                    <div className="ca-botonera">
                        <button className="ca-primario" type="submit" disabled={bloqueado || (!editado && corte.revision > 0)}>
                            Guardar borrador
                        </button>
                        <button className="ca-boton" type="button" disabled={bloqueado || editado || total.comprobado === null}
                            onClick={() => onOperacion({ tipo: "cerrar" })}>
                            <LockKeyhole size={15} aria-hidden="true" /> Cerrar corte
                        </button>
                    </div>
                    {editado && <p className="ca-nota">Guarda los cambios para actualizar el corte.</p>}
                </form>
            )}
        </GlassPanel>
    );
}

function Ejercicio({ anio }) {
    const [corte, setCorte] = useState(null);
    const [error, setError] = useState("");
    const [ocupado, setOcupado] = useState(false);
    const [mensaje, setMensaje] = useState("");
    const [mes, setMes] = useState(null);
    const [operacion, setOperacion] = useState(null);
    const consulta = useRef(null);
    const guardando = useRef(false);

    const cargar = useCallback(() => {
        consulta.current?.abort();
        const controller = new AbortController();
        consulta.current = controller;
        return consultarAnual(anio, controller.signal).then((datos) => {
            if (controller.signal.aborted) return;
            setCorte(datos);
            setError("");
        }).catch((e) => {
            if (!controller.signal.aborted) setError(mensajeError(e, "No se pudo consultar el corte anual."));
        });
    }, [anio]);

    useEffect(() => {
        cargar();
        return () => consulta.current?.abort();
    }, [cargar]);

    async function persistir(enviar, texto) {
        if (guardando.current) return;
        guardando.current = true;
        setOcupado(true);
        setMensaje("");
        try {
            await enviar();
            await cargar();
            setMensaje(texto);
        } finally {
            guardando.current = false;
            setOcupado(false);
        }
    }

    function actualizar() {
        setOperacion(null);
        setOcupado(true);
        cargar().finally(() => setOcupado(false));
    }

    if (!corte) return (
        <GlassPanel size="lg">
            {error ? <div className="ca-aviso ca-aviso-error" role="alert">
                <span>{error}</span><button type="button" className="ca-boton" onClick={actualizar}>Reintentar</button>
            </div> : <p className="ca-vacio" role="status">Cargando el ejercicio {anio}…</p>}
        </GlassPanel>
    );

    const { resumen, cierre } = corte;
    const bloqueado = ocupado || Boolean(error);
    const mesActual = resumen.meses.find((fila) => fila.mes === mes);
    const operaciones = {
        ajustar: "Ajuste registrado.",
        revertir: "Ajuste revertido.",
        corregir: "Pago corregido y corte recalculado.",
        cerrar: "Corte anual cerrado.",
        reabrir: "Corte anual reabierto.",
    };

    return (
        <>
            <GlassPanel size="lg" className="ca-hero">
                <div className="ca-hero-main">
                    <div className="ca-icono ca-hero-icono"><ChartNoAxesCombined size={27} aria-hidden="true" /></div>
                    <div>
                        <p className="ca-etiqueta">Ingresos {cierre ? "al cierre" : "registrados"}</p>
                        <p className="ca-hero-monto">{money(resumen.total.registrado)}</p>
                        <p className="ca-periodo"><CalendarDays size={14} aria-hidden="true" /> 1 ene {anio} al {formatFecha(corte.hasta)}</p>
                    </div>
                </div>
                <div className="ca-hero-lateral">
                    <span className={`ca-estado ${cierre ? "ca-estado-cerrado" : ""}`}>
                        {cierre ? <CircleCheck size={15} aria-hidden="true" /> : <span className="ca-estado-punto" />}
                        {cierre ? (resumen.total.diferencia === 0 ? "Cerrado y cuadrado" : "Cerrado con diferencia") : corte.revision > 0 ? "Borrador" : "Por iniciar"}
                    </span>
                    <p>{resumen.total.movimientos} movimientos</p>
                    <div className="ca-botonera">
                        {!cierre && <button className="ca-boton" type="button" disabled={bloqueado || corte.revision === 0}
                            onClick={() => setOperacion({ tipo: "ajustar" })}>
                            <Plus size={16} aria-hidden="true" /> Registrar ajuste
                        </button>}
                        <button className="ca-boton" type="button" disabled={ocupado} onClick={actualizar} aria-label="Actualizar corte" title="Actualizar corte">
                            <RefreshCw size={16} aria-hidden="true" />
                        </button>
                    </div>
                </div>
            </GlassPanel>
            {error && <div className="ca-aviso ca-aviso-error" role="alert">{error} Actualiza el corte para seguir trabajando.</div>}
            {corte.cambios_posteriores && (
                <p className="ca-aviso">Los movimientos del periodo cambiaron después del cierre. Reabre el corte para conciliarlos de nuevo.</p>
            )}
            {mensaje && <p className="ca-aviso ca-cuadrado" role="status">{mensaje}</p>}
            <div className="ca-columnas">
                <Conciliacion key={JSON.stringify([corte.hasta, resumen.total.comprobado, Boolean(cierre)])}
                    corte={corte} bloqueado={bloqueado} onOperacion={setOperacion}
                    onGuardar={(datos) => persistir(() => guardarAnual(anio, { ...datos, revision: corte.revision }), "Borrador guardado.")} />
                <MesesCorte resumen={resumen} onMes={setMes} anio={anio} />
            </div>
            <BitacoraAnual corte={corte} bloqueado={bloqueado} onRevertir={(fila) => setOperacion({ tipo: "revertir", fila })} />
            {mesActual && <MovimientosAnual key={mes} corte={corte} mes={mesActual} onClose={() => setMes(null)}
                bloqueado={bloqueado} onCorregir={(fila) => setOperacion({ tipo: "corregir", fila })} />}
            {operacion && <OperacionAnual operacion={operacion} corte={corte}
                onClose={() => setOperacion(null)} onActualizar={actualizar}
                onGuardar={(accion, datos, id) => persistir(
                    () => ejecutarOperacion(anio, accion, { ...datos, revision: corte.revision }, id),
                    operaciones[accion],
                )} />}
        </>
    );
}

export default function CorteAnual() {
    const actual = Number(hoyMX().slice(0, 4));
    const [anio, setAnio] = useState(actual);
    const opciones = Array.from({ length: actual - 1999 }, (_, i) => actual - i);

    return (
        <section className="ca-pagina" aria-labelledby="ca-titulo">
            <div className="ca-titulo">
                <h2 id="ca-titulo">Corte anual</h2>
                <label>Ejercicio
                    <select value={anio} onChange={(e) => setAnio(Number(e.target.value))}>
                        {opciones.map((valor) => <option key={valor}>{valor}</option>)}
                    </select>
                </label>
            </div>
            <Ejercicio key={anio} anio={anio} />
        </section>
    );
}
