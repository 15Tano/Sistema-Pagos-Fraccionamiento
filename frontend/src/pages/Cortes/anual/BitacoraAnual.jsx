import { History, RotateCcw } from "lucide-react";
import GlassPanel from "../../../components/GlassPanel";
import { formatFecha, formatFechaHora } from "../formatters";
import { money } from "./formato";

const titulos = {
    ajuste: "Ajuste registrado",
    reversion: "Ajuste revertido",
    pago_corregido: "Pago corregido",
    cierre: "Corte cerrado",
    reapertura: "Corte reabierto",
    conciliacion: "Borrador guardado",
};

function DetalleEvento({ evento }) {
    const { tipo, datos } = evento;
    if (tipo === "conciliacion") return <p>Hasta {formatFecha(datos.hasta)} · Comprobado {money(datos.comprobado_centavos)}</p>;
    if (tipo === "cierre") return <p>Firma de {datos.firma} · Diferencia {money(datos.resumen.total.diferencia)}</p>;
    if (tipo === "ajuste") return <p>{datos.referencia} · {money(datos.centavos)} · {formatFecha(datos.fecha)}</p>;
    if (tipo === "reversion") return <p>Ajuste #{datos.ajuste_id}</p>;
    if (tipo === "pago_corregido") {
        const { anterior, nuevo } = datos;
        return (
            <>
                <p>{nuevo.folio} · {nuevo.referencia}</p>
                <p>Antes · {formatFecha(anterior.fecha)} · Cuota {anterior.mes} · {anterior.tipo} · {money(anterior.centavos)}</p>
                <p>Ahora · {formatFecha(nuevo.fecha)} · Cuota {nuevo.mes} · {nuevo.tipo} · {money(nuevo.centavos)}</p>
            </>
        );
    }
    return null;
}

export default function BitacoraAnual({ corte, onRevertir, bloqueado }) {
    return (
        <GlassPanel size="lg" className="ca-bitacora">
            <div className="ca-panel-header">
                <div>
                    <h3>Ajustes y bitácora</h3>
                    <p>Consulta los cambios y quién los hizo.</p>
                </div>
                <span className="ca-icono"><History size={19} aria-hidden="true" /></span>
            </div>
            {corte.ajustes.length > 0 && (
                <ul className="ca-ajustes">
                    {corte.ajustes.map((ajuste) => (
                        <li key={ajuste.id}>
                            <div><strong>{ajuste.referencia}</strong><p>{ajuste.motivo} · {formatFecha(ajuste.fecha)}</p></div>
                            <b>{ajuste.centavos > 0 ? "+" : ""}{money(ajuste.centavos)}</b>
                            {!corte.cierre && <button type="button" className="ca-boton" disabled={bloqueado} onClick={() => onRevertir(ajuste)}>
                                <RotateCcw size={14} aria-hidden="true" /> Revertir
                            </button>}
                        </li>
                    ))}
                </ul>
            )}
            {corte.eventos.length === 0 ? <p className="ca-vacio">Todavía no hay cambios registrados.</p> : (
                <details className="ca-eventos">
                    <summary>Ver bitácora · {corte.eventos.length} registros</summary>
                    <ol>
                        {corte.eventos.map((evento) => (
                            <li key={evento.id}>
                                <strong>{titulos[evento.tipo]}</strong>
                                <small>{evento.usuario} · {formatFechaHora(evento.created_at)}</small>
                                <DetalleEvento evento={evento} />
                                {evento.datos.motivo && <p>{evento.datos.motivo}</p>}
                            </li>
                        ))}
                    </ol>
                </details>
            )}
        </GlassPanel>
    );
}
