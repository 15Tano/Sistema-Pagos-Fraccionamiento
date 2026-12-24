import { dibujarQrVisita, formatoCodigoVisita } from "../../lib/qrVisitas";

const imagen = document.getElementById("qr-visita");
const estado = document.getElementById("estado-visita");
let revision = 0;
let temporizador;

function mostrarVencimiento() {
    imagen.hidden = true;
    estado.textContent = "Este pase venció. Pide un nuevo QR a quien te invitó.";
}

async function mostrarPase() {
    const intento = ++revision;
    clearTimeout(temporizador);
    imagen.hidden = true;
    estado.textContent = "Cargando pase…";
    const datos = new URLSearchParams(location.hash.slice(1));
    const codigo = datos.get("codigo") ?? "";
    const vence = Number(datos.get("vence"));
    if (!formatoCodigoVisita.test(codigo) || !Number.isSafeInteger(vence) || vence <= 0) {
        estado.textContent = "El enlace del pase está incompleto. Pídelo de nuevo a quien te invitó.";
        return;
    }
    if (vence <= Date.now()) {
        mostrarVencimiento();
        return;
    }
    try {
        const qr = await dibujarQrVisita(codigo);
        if (intento !== revision) return;
        if (vence <= Date.now()) {
            mostrarVencimiento();
            return;
        }
        imagen.src = qr;
        imagen.hidden = false;
        estado.textContent = datos.get("prueba") === "1"
            ? "Pase de prueba sin apertura. Muestra este QR en caseta."
            : "Muestra este QR en caseta al entrar y al salir.";
        temporizador = setTimeout(mostrarVencimiento, Math.min(vence - Date.now(), 86_400_000));
    } catch {
        if (intento === revision) estado.textContent = "No se pudo mostrar el QR. Vuelve a abrir el enlace.";
    }
}

mostrarPase();
addEventListener("hashchange", mostrarPase);
