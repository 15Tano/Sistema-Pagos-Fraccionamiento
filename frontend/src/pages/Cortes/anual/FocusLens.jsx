import { useRef } from "react";

export default function FocusLens({ children, ampliado, zoom = 2.4, diameter = 112 }) {
    const lente = useRef(null);
    const escena = useRef(null);

    function mover(e) {
        if (e.pointerType === "touch") return;
        const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
        const x = e.clientX - left;
        const y = e.clientY - top;
        lente.current.style.translate = `${x - diameter / 2}px ${y - diameter / 2}px`;
        escena.current.style.width = `${width}px`;
        escena.current.style.height = `${height}px`;
        escena.current.style.transform = `translate(${diameter / 2 - x * zoom}px, ${diameter / 2 - y * zoom}px) scale(${zoom})`;
    }

    return (
        <div className="ca-lens-area" onPointerMove={mover}>
            {children}
            <div className="ca-lens" style={{ width: diameter, height: diameter }} ref={lente} aria-hidden="true">
                <div className="ca-lens-scene" ref={escena}>{ampliado}</div>
            </div>
        </div>
    );
}
