import { useEffect, useRef } from "react";
import { formatoCodigoVisita } from "../../../api/visitas";

export default function CamaraVisitas({ onCodigo, onError }) {
    const video = useRef(null);

    useEffect(() => {
        const pantalla = video.current;
        let cerrada = false;
        let fotograma;
        let stream;

        function limpiar() {
            cerrada = true;
            cancelAnimationFrame(fotograma);
            stream?.getTracks().forEach((track) => track.stop());
            pantalla.srcObject = null;
        }

        async function abrir() {
            if (!navigator.mediaDevices?.getUserMedia) {
                onError("La cámara requiere una conexión segura. Puedes pegar el código abajo.");
                return;
            }
            try {
                const { default: detectar } = await import("jsqr");
                if (cerrada) return;
                stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
                if (cerrada) { limpiar(); return; }
                pantalla.srcObject = stream;
                await pantalla.play();
                if (cerrada) return;
                const canvas = document.createElement("canvas");
                const context = canvas.getContext("2d", { willReadFrequently: true });
                if (!context) throw new Error("Canvas no disponible");
                let anterior = 0;

                function leer(ahora) {
                    if (cerrada) return;
                    if (pantalla.readyState >= 2 && pantalla.videoWidth && ahora - anterior >= 160) {
                        anterior = ahora;
                        const escala = Math.min(1, 640 / Math.max(pantalla.videoWidth, pantalla.videoHeight));
                        const ancho = Math.max(1, Math.round(pantalla.videoWidth * escala));
                        const alto = Math.max(1, Math.round(pantalla.videoHeight * escala));
                        if (canvas.width !== ancho || canvas.height !== alto) { canvas.width = ancho; canvas.height = alto; }
                        context.drawImage(pantalla, 0, 0, ancho, alto);
                        const resultado = detectar(context.getImageData(0, 0, ancho, alto).data, ancho, alto, { inversionAttempts: "dontInvert" });
                        if (resultado && formatoCodigoVisita.test(resultado.data)) {
                            limpiar();
                            onCodigo(resultado.data);
                            return;
                        }
                    }
                    fotograma = requestAnimationFrame(leer);
                }

                fotograma = requestAnimationFrame(leer);
            } catch {
                if (!cerrada) onError("No pudimos iniciar la cámara. Revisa el permiso o pega el código.");
                limpiar();
            }
        }

        abrir();
        return limpiar;
    }, [onCodigo, onError]);

    return <div className="relative mx-auto aspect-square max-h-[420px] max-w-sm overflow-hidden rounded-2xl bg-stone-950">
        <video ref={video} muted playsInline className="h-full w-full object-cover" aria-label="Vista de la cámara para escanear el QR" />
        <div aria-hidden="true" className="pointer-events-none absolute inset-[18%] rounded-xl border-2 border-orange-200" />
    </div>;
}
