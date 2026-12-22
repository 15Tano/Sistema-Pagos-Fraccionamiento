import { Search } from "lucide-react";
import GlassPanel from "../../../components/GlassPanel";
import FocusLens from "./FocusLens";
import { conceptos, mesNombre, money } from "./formato";

function Barras({ meses, maximo, onMes }) {
    return (
        <div className="ca-barras">
            {meses.map((fila) => {
                const mes = mesNombre(fila.mes);
                const contenido = (
                    <>
                        <span className="ca-barra" style={{ "--altura": `${Math.max(3, Math.max(0, fila.registrado) / maximo * 100)}%` }} />
                        <span className="ca-mes-corto">{mes.slice(0, 3)}</span>
                    </>
                );
                return onMes ? (
                    <button type="button" key={fila.mes} onClick={() => onMes(fila.mes)}
                        title={`${mes} · ${money(fila.registrado)}`}
                        aria-label={`Ver ${mes}, ${money(fila.registrado)} registrados`}>
                        {contenido}
                    </button>
                ) : <div key={fila.mes}>{contenido}</div>;
            })}
        </div>
    );
}

export default function MesesCorte({ resumen, onMes, anio }) {
    const { meses, total } = resumen;
    const maximo = Math.max(1, ...meses.map((mes) => mes.registrado));

    return (
        <GlassPanel size="lg" className="ca-meses">
            <div className="ca-panel-header">
                <div>
                    <h3>Ingresos por mes</h3>
                    <p>Abre un mes para revisar sus pagos y ventas.</p>
                </div>
                <span className="ca-icono"><Search size={20} aria-hidden="true" /></span>
            </div>
            <FocusLens ampliado={<Barras meses={meses} maximo={maximo} />}>
                <Barras meses={meses} maximo={maximo} onMes={onMes} />
            </FocusLens>
            <dl className="ca-conceptos">
                {Object.entries(conceptos).map(([clave, nombre]) => (
                    <div key={clave}>
                        <dt>{nombre}</dt>
                        <dd>{money(total.conceptos[clave])}</dd>
                    </div>
                ))}
            </dl>
            <div className="ca-lista-meses" role="group" aria-label={`Desglose mensual de ${anio}`}>
                {meses.map((mes) => (
                    <button type="button" key={mes.mes} onClick={() => onMes(mes.mes)}>
                        <span className="ca-mes-nombre">{mesNombre(mes.mes)}</span>
                        <span className="ca-mes-cuenta">{mes.movimientos} {mes.movimientos === 1 ? "movimiento" : "movimientos"}</span>
                        <span className="ca-mes-monto">
                            {money(mes.esperado)}
                            {mes.ajustes !== 0 && <small>Incluye ajustes</small>}
                        </span>
                        <Search size={15} aria-hidden="true" />
                    </button>
                ))}
            </div>
        </GlassPanel>
    );
}
