import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export default function DialogoAnual({ titulo, detalle, icon: Icon, onClose, ocupado, amplio, children }) {
    const dialogo = useRef(null);
    const id = useId();

    useEffect(() => {
        const elemento = dialogo.current;
        const focoAnterior = document.activeElement;
        const overflow = document.body.style.overflow;
        elemento.showModal();
        document.body.style.overflow = "hidden";
        return () => {
            elemento.close();
            document.body.style.overflow = overflow;
            if (focoAnterior?.isConnected) focoAnterior.focus();
        };
    }, []);

    return createPortal(
        <dialog
            ref={dialogo}
            className={`ca-dialogo ${amplio ? "ca-dialogo-amplio" : ""}`}
            aria-labelledby={id}
            onCancel={(e) => {
                e.preventDefault();
                if (!ocupado) onClose();
            }}
        >
            <header className="ca-dialogo-header">
                <div className="ca-icono">{Icon && <Icon size={22} aria-hidden="true" />}</div>
                <div>
                    <h2 id={id}>{titulo}</h2>
                    {detalle && <p>{detalle}</p>}
                </div>
                <button className="ca-cerrar" type="button" aria-label="Cerrar ventana" disabled={ocupado} onClick={onClose}>
                    <X size={19} aria-hidden="true" />
                </button>
            </header>
            {children}
        </dialog>,
        document.body,
    );
}
