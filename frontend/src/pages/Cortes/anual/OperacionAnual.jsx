import { useState } from "react";
import { LockKeyhole, PencilLine, Plus, RotateCcw } from "lucide-react";
import { formatFecha, hoyMX } from "../formatters";
import DialogoAnual from "./DialogoAnual";
import { mensajeError, money, parseMoney } from "./formato";

const textos = {
    ajustar: ["Registrar ajuste", "Guardar ajuste", Plus],
    revertir: ["Revertir ajuste", "Revertir ajuste", RotateCcw],
    corregir: ["Corregir pago", "Guardar corrección", PencilLine],
    cerrar: ["Cerrar corte anual", "Confirmar cierre", LockKeyhole],
    reabrir: ["Reabrir corte anual", "Reabrir corte", RotateCcw],
};

export default function OperacionAnual({ operacion, corte, onClose, onGuardar, onActualizar }) {
    const { tipo, fila } = operacion;
    const [titulo, guardar, Icon] = textos[tipo];
    const [fecha, setFecha] = useState(fila?.fecha ?? corte.hasta);
    const [ocupado, setOcupado] = useState(false);
    const [error, setError] = useState("");
    const [conflicto, setConflicto] = useState(false);
    const { esperado, comprobado, diferencia } = corte.resumen.total;
    const fueraPeriodo = fecha < `${corte.anio}-01-01` || fecha > corte.hasta;

    async function enviar(evento) {
        evento.preventDefault();
        if (ocupado) return;
        const campos = Object.fromEntries(new FormData(evento.currentTarget));
        const datos = { motivo: campos.motivo?.trim() || null };
        if (tipo === "ajustar") {
            const importe = parseMoney(campos.importe);
            if (!importe || importe > 999999999) {
                setError("Escribe un importe mayor a cero, con hasta dos decimales.");
                return;
            }
            Object.assign(datos, { centavos: importe * Number(campos.signo), referencia: campos.referencia.trim(), fecha });
        }
        if (tipo === "corregir") {
            Object.assign(datos, { fecha, mes: campos.mes, tipo: campos.tipo, cuota_base: campos.cuota_base || null, huella: fila.huella });
        }
        if (tipo === "cerrar") {
            Object.assign(datos, { firma: campos.firma.trim(), huella: corte.huella });
        }
        setOcupado(true);
        setError("");
        try {
            await onGuardar(tipo, datos, fila?.id);
            onClose();
        } catch (e) {
            setConflicto([404, 409].includes(e.response?.status));
            setError(mensajeError(e, "No se pudo guardar el cambio. Revisa la conexión e inténtalo de nuevo."));
        } finally {
            setOcupado(false);
        }
    }

    return (
        <DialogoAnual titulo={titulo} icon={Icon} onClose={onClose} ocupado={ocupado}>
            <form className="ca-dialogo-body ca-formulario" onSubmit={enviar}>
                {tipo === "ajustar" && (
                    <>
                        <p className="ca-nota">El ajuste modifica el importe esperado del corte y queda registrado en la bitácora.</p>
                        <div className="ca-par">
                            <label>Operación
                                <select name="signo"><option value="1">Sumar ingreso</option><option value="-1">Restar ingreso</option></select>
                            </label>
                            <label>Importe en MXN<input name="importe" inputMode="decimal" placeholder="0.00" maxLength={13} required /></label>
                        </div>
                        <label>Fecha del ajuste
                            <input type="date" value={fecha} min={`${corte.anio}-01-01`} max={corte.hasta}
                                required onChange={(e) => setFecha(e.target.value)} />
                        </label>
                        <label>Referencia<input name="referencia" required maxLength={120} placeholder="Folio o comprobante" /></label>
                    </>
                )}
                {tipo === "revertir" && <p className="ca-nota">{fila.referencia} · {money(fila.centavos)}. La reversión quedará en la bitácora.</p>}
                {tipo === "reabrir" && <p className="ca-nota">Volverás al borrador con los movimientos vigentes. El cierre del {formatFecha(corte.hasta)} seguirá en la bitácora.</p>}
                {tipo === "corregir" && (
                    <>
                        <p className="ca-nota"><strong>{fila.referencia}</strong> · {fila.folio} · {money(fila.centavos)}. El cambio se aplicará al pago original.</p>
                        <div className="ca-par">
                            <label>Fecha de cobro
                                <input type="date" value={fecha} max={hoyMX()} required onChange={(e) => setFecha(e.target.value)} />
                            </label>
                            <label>Mes de la cuota<input type="month" name="mes" defaultValue={fila.mes} required /></label>
                        </div>
                        <div className="ca-par">
                            <label>Tipo de pago
                                <select name="tipo" defaultValue={fila.tipo}><option value="ordinario">Ordinario</option><option value="extraordinario">Extraordinario</option></select>
                            </label>
                            <label>Cuota base
                                <select name="cuota_base">
                                    <option value="">Conservar importe actual</option>
                                    {[280, 300, 500].map((monto) => <option value={monto} key={monto}>{money(monto * 100)}</option>)}
                                </select>
                            </label>
                        </div>
                        <p className="ca-nota">Al cambiar el tipo, selecciona una cuota base. El extraordinario agrega $50.00 de recargo.</p>
                        {fueraPeriodo && <p className="ca-aviso">Con esa fecha, el pago saldrá del periodo de este corte.</p>}
                    </>
                )}
                {tipo === "cerrar" && (
                    <>
                        <dl className="ca-cierre-cifras">
                            <div><dt>Esperado</dt><dd>{money(esperado)}</dd></div>
                            <div><dt>Comprobado</dt><dd>{money(comprobado)}</dd></div>
                            <div><dt>Diferencia</dt><dd>{money(diferencia)}</dd></div>
                        </dl>
                        <p className="ca-nota">El cierre guardará las cifras y los movimientos del 1 de enero al {formatFecha(corte.hasta)}.</p>
                        <label>Nombre para la firma<input name="firma" maxLength={120} required placeholder="Nombre completo" /></label>
                    </>
                )}
                <label>
                    {tipo === "cerrar" && diferencia === 0 ? "Nota del cierre (opcional)" : "Motivo"}
                    <textarea name="motivo" rows={3} required={tipo !== "cerrar" || diferencia !== 0} maxLength={500}
                        placeholder={tipo === "cerrar" && diferencia !== 0 ? "Explica la diferencia pendiente" : "Describe lo que revisaste"} />
                </label>
                {error && <div className="ca-aviso ca-aviso-error" role="alert">
                    <span>{error}</span>
                    {conflicto && <button type="button" className="ca-boton" onClick={onActualizar}>Actualizar corte</button>}
                </div>}
                <div className="ca-dialogo-acciones">
                    <button className="ca-boton" type="button" onClick={onClose} disabled={ocupado}>Cancelar</button>
                    <button className="ca-primario" type="submit" disabled={ocupado || conflicto}>
                        {ocupado ? "Guardando…" : guardar}
                    </button>
                </div>
            </form>
        </DialogoAnual>
    );
}
