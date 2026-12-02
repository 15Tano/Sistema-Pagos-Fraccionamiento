import { useEffect, useState } from "react";
import arbol from "../../assets/navidad/arbol.webp";
import { MEXICO_ZONE } from "../../config/seasonCalendar.js";
import "./navidad.css";

const esferas = [
    ["7%", "58px", "48px", "rubí"],
    ["15%", "107px", "33px", "oro"],
    ["24%", "45px", "24px", "verde"],
    ["76%", "47px", "25px", "oro"],
    ["85%", "115px", "36px", "rubí"],
    ["94%", "58px", "48px", "verde"],
];

const copos = [
    [4, 112, 15], [11, 256, 26], [19, 379, 17], [7, 556, 29],
    [25, 225, 10], [33, 154, 19], [13, 696, 15], [21, 887, 28],
    [30, 600, 14], [65, 153, 16], [73, 264, 9], [84, 332, 25],
    [96, 204, 19], [90, 515, 28], [81, 641, 17], [96, 777, 23],
    [77, 879, 13], [69, 1043, 25], [8, 1045, 19], [91, 1084, 30],
];

// Posiciones relativas a la imagen, desde la estrella hasta la base.
const focos = [
    [49, 6, "#ffe09a", 8], [44, 16, "#ffdb7b", 4],
    [54, 20, "#83ffe0", 3], [39, 24, "#ff747b", 4], [59, 26, "#ffd67f", 4],
    [42, 31, "#9cf8cf", 3], [54, 33, "#ffe9ab", 4], [65, 37, "#ff8a87", 3],
    [34, 39, "#ffcc6f", 4], [48, 40, "#ff787b", 4], [58, 43, "#94f5d4", 4],
    [40, 47, "#fff0a6", 3], [52, 50, "#ffcd79", 4], [70, 51, "#ffe9a3", 3],
    [31, 52, "#80ffcb", 4], [44, 55, "#ff737d", 4], [61, 58, "#ffcf85", 5],
    [26, 59, "#ffd775", 4], [39, 62, "#fff1a6", 4], [52, 63, "#92ffdb", 4],
    [69, 64, "#ff8d91", 4], [33, 68, "#87ffe1", 3], [46, 70, "#ffc971", 4],
    [59, 71, "#ff7578", 4], [76, 72, "#ffe398", 4], [25, 74, "#ff8889", 5],
    [38, 78, "#ffc873", 4], [54, 79, "#fff1a8", 4], [67, 79, "#8bffd1", 4],
    [78, 81, "#ffa477", 4], [20, 83, "#ffe69a", 4], [48, 84, "#ff9399", 3],
];

const fechaEvento = new Intl.DateTimeFormat("es-MX", {
    timeZone: MEXICO_ZONE,
    weekday: "short",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
});

function useEncendido(instante) {
    const [encendido, setEncendido] = useState(() => Date.now() >= instante);

    useEffect(() => {
        let timer;
        const actualizar = () => {
            clearTimeout(timer);
            const restante = instante - Date.now();
            setEncendido(restante <= 0);
            if (restante > 0) {
                timer = setTimeout(actualizar, Math.min(restante, 2_147_483_647));
            }
        };
        actualizar();
        document.addEventListener("visibilitychange", actualizar);
        window.addEventListener("pageshow", actualizar);
        return () => {
            clearTimeout(timer);
            document.removeEventListener("visibilitychange", actualizar);
            window.removeEventListener("pageshow", actualizar);
        };
    }, [instante]);

    return encendido;
}

export function EscenaNavidad() {
    return (
        <div className="navidad-fondo" aria-hidden="true">
            <div className="navidad-guirnalda" />
            {esferas.map(([x, hilo, tamano, color]) => (
                <span
                    key={x}
                    className="navidad-esfera"
                    data-color={color}
                    style={{ "--x": x, "--hilo": hilo, "--tamano": tamano }}
                />
            ))}
            {copos.map(([x, y, tamano], i) => (
                <span
                    key={x + "-" + y}
                    className="navidad-copo"
                    style={{
                        "--x": x + "%",
                        "--y": y + "px",
                        "--tamano": tamano + "px",
                        "--fase": -(i % 7) + "s",
                    }}
                >
                    ❄︎
                </span>
            ))}
        </div>
    );
}

export function ArbolNavidad({ fecha, estado }) {
    const instante = Date.parse(fecha);
    const encendido = useEncendido(instante);

    return (
        <div className="navidad-escena" data-encendido={encendido}>
            <div className="semaforo-circulo navidad-medallon" data-estado={estado} aria-hidden="true">
                <div className="navidad-arbol">
                    <img src={arbol} alt="" width="475" height="520" />
                    <div className="navidad-focos">
                        {focos.map(([x, y, luz, tamano], i) => (
                            <i
                                key={x + "-" + y}
                                style={{
                                    "--x": x + "%",
                                    "--y": y + "%",
                                    "--luz": luz,
                                    "--tamano": tamano + "px",
                                    "--fase": (i % 6) * 80 + "ms",
                                }}
                            />
                        ))}
                    </div>
                </div>
            </div>
            <p className="navidad-evento" role="status">
                <span aria-hidden="true">✦</span>
                {encendido ? (
                    "Árbol encendido"
                ) : (
                    <>Encendido <time dateTime={fecha}>{fechaEvento.format(instante)}</time></>
                )}
                <span aria-hidden="true">✦</span>
            </p>
        </div>
    );
}
