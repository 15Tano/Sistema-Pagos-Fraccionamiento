import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, PencilLine, Search } from "lucide-react";
import { useDebouncedValue } from "../../../hooks/useDebouncedValue";
import { formatFecha } from "../formatters";
import { consultarMovimientos } from "./api";
import DialogoAnual from "./DialogoAnual";
import { conceptos, mensajeError, mesNombre, money } from "./formato";

export default function MovimientosAnual({ corte, mes, onClose, onCorregir, bloqueado }) {
    const [buscar, setBuscar] = useState("");
    const [concepto, setConcepto] = useState("");
    const [pagina, setPagina] = useState(1);
    const [intento, setIntento] = useState(0);
    const [lectura, setLectura] = useState(null);
    const termino = useDebouncedValue(buscar, 240);
    const { anio, revision } = corte;
    const clave = JSON.stringify([anio, mes.mes, revision, termino, concepto, pagina, intento]);
    const resultado = lectura?.clave === clave && buscar === termino ? lectura.data : null;
    const error = lectura?.clave === clave && buscar === termino ? lectura.error : "";

    useEffect(() => {
        const controller = new AbortController();
        consultarMovimientos(anio, { mes: mes.mes, buscar: termino.trim(), concepto, pagina }, controller.signal)
            .then((data) => {
                if (controller.signal.aborted) return;
                if (pagina > data.paginas) {
                    setPagina(data.paginas);
                    return;
                }
                setLectura({ clave, data });
            })
            .catch((e) => {
                if (controller.signal.aborted) return;
                setLectura({ clave, error: mensajeError(e, "No se pudieron cargar los movimientos.") });
            });
        return () => controller.abort();
    }, [anio, mes.mes, termino, concepto, pagina, clave]);

    function filtrar(setter, valor) {
        setPagina(1);
        setter(valor);
    }

    function paginar(next) {
        setPagina(next);
    }

    return (
        <DialogoAnual
            amplio icon={Search} onClose={onClose}
            titulo={<span className="capitalize">{mesNombre(mes.mes)} de {anio}</span>}
            detalle={`${money(mes.registrado)} registrados · ${mes.movimientos} movimientos`}
        >
            <div className="ca-dialogo-body">
                <div className="ca-busqueda">
                    <label>
                        Buscar movimiento
                        <input type="search" maxLength={100} placeholder="Vecino, plaza, folio o tag" value={buscar}
                            onChange={(e) => filtrar(setBuscar, e.target.value)} />
                    </label>
                    <label>
                        Concepto
                        <select value={concepto} onChange={(e) => filtrar(setConcepto, e.target.value)}>
                            <option value="">Todos</option>
                            {Object.entries(conceptos).map(([clave, nombre]) => <option key={clave} value={clave}>{nombre}</option>)}
                        </select>
                    </label>
                </div>
                {error && <div className="ca-aviso ca-aviso-error" role="alert">
                    <span>{error}</span>
                    <button className="ca-boton" type="button" onClick={() => setIntento(intento + 1)}>Reintentar</button>
                </div>}
                {!resultado && !error && <p className="ca-vacio" role="status">Cargando movimientos…</p>}
                {resultado?.total === 0 && <p className="ca-vacio">No hay movimientos que coincidan.</p>}
                {resultado && resultado.total > 0 && (
                    <>
                        <ul className="ca-movimientos">
                            {resultado.filas.map((fila) => (
                                <li key={fila.folio}>
                                    <div>
                                        <strong>{fila.referencia}</strong>
                                        <p>{[fila.domicilio, fila.folio, formatFecha(fila.fecha)].filter(Boolean).join(" · ")}</p>
                                        <small>{conceptos[fila.concepto]}{fila.mes && ` · Cuota ${fila.mes}`}</small>
                                    </div>
                                    <b>{money(fila.centavos)}</b>
                                    {!corte.cierre && fila.concepto !== "tag" && (
                                        <button type="button" className="ca-boton ca-editar" disabled={bloqueado || corte.revision === 0}
                                            aria-label={`Corregir ${fila.folio} de ${fila.referencia}`} onClick={() => onCorregir(fila)}>
                                            <PencilLine size={15} aria-hidden="true" />
                                            <span>Corregir</span>
                                        </button>
                                    )}
                                </li>
                            ))}
                        </ul>
                        {resultado.paginas > 1 && (
                            <div className="ca-paginacion">
                                <button className="ca-boton" disabled={pagina === 1} onClick={() => paginar(pagina - 1)} aria-label="Página anterior">
                                    <ChevronLeft size={18} />
                                </button>
                                <span>Página {pagina} de {resultado.paginas}</span>
                                <button className="ca-boton" disabled={pagina >= resultado.paginas} onClick={() => paginar(pagina + 1)} aria-label="Página siguiente">
                                    <ChevronRight size={18} />
                                </button>
                            </div>
                        )}
                    </>
                )}
                {corte.revision === 0 && <p className="ca-nota">Guarda el borrador para corregir pagos desde aquí.</p>}
            </div>
        </DialogoAnual>
    );
}
