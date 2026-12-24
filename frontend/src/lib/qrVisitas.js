export const formatoCodigoVisita = /^VISITA1-[a-f0-9]{48}$/;

export async function dibujarQrVisita(codigo) {
    const { default: render } = await import("qrcode");
    return render.toDataURL(codigo, {
        errorCorrectionLevel: "M",
        margin: 4,
        scale: 10,
        color: { dark: "#201a18", light: "#ffffff" },
    });
}

export function enlaceWhatsAppVisita(pase, origen) {
    const visor = new URL("/pase-visita.html", origen);
    visor.hash = new URLSearchParams({
        codigo: pase.codigo,
        vence: String(Date.parse(pase.vence_at)),
        ...(pase.simulado ? { prueba: "1" } : {}),
    }).toString();
    const mensaje = pase.simulado
        ? "Te mando tu QR de acceso a San Isidro. Es un pase de prueba para mostrar en caseta."
        : "Te mando tu QR de acceso a San Isidro. Muéstralo en caseta al entrar y al salir.";
    return `https://wa.me/?text=${encodeURIComponent(`${mensaje}\n\n${visor.href}`)}`;
}
