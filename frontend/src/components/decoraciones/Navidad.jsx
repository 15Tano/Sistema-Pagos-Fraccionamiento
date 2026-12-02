import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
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

const nieveGlobo = [
    [13, 18], [30, 21], [72, 6], [80, 18], [93, 26], [18, 43],
    [27, 63], [74, 47], [89, 58], [9, 72], [37, 77], [69, 81],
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

const diaEvento = new Intl.DateTimeFormat("es-MX", {
    timeZone: MEXICO_ZONE,
    weekday: "long",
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
    const [pausado, setPausado] = useState(false);

    return (
        <>
            <div className="navidad-fondo" aria-hidden="true">
                <div className="navidad-aurora" />
                <div className="navidad-guirnalda" />
                {esferas.map(([x, hilo, tamano, color], i) => (
                    <span
                        key={x}
                        className="navidad-esfera"
                        data-color={color}
                        style={{
                            "--x": x, "--hilo": hilo, "--tamano": tamano,
                            "--duracion": 5 + (i % 3) + "s",
                            "--fase": -(i * 1.3) + "s",
                        }}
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
                            "--fase": -(i % 7) * 1.35 + "s",
                            "--duracion": 8 + (i % 5) * 1.3 + "s",
                        }}
                    >
                        ❄︎
                    </span>
                ))}
            </div>
            <button
                type="button"
                className="navidad-movimiento"
                aria-label="Pausar animaciones navideñas"
                aria-pressed={pausado}
                title={pausado ? "Reanudar animaciones navideñas" : "Pausar animaciones navideñas"}
                onClick={() => setPausado((actual) => !actual)}
            >
                {pausado ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
            </button>
        </>
    );
}

export function ArbolNavidad({ fecha, estado }) {
    const instante = Date.parse(fecha);
    const encendido = useEncendido(instante);

    return (
        <div className="navidad-escena" data-encendido={encendido}>
            <div className="navidad-globo" aria-hidden="true">
                <div className="semaforo-circulo navidad-medallon" data-estado={estado}>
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
                    <div className="navidad-cristal">
                        {nieveGlobo.map(([x, y], i) => (
                            <i
                                key={x + "-" + y}
                                className="navidad-nieve-globo"
                                style={{
                                    "--x": x + "%",
                                    "--y": y + "%",
                                    "--fase": -(i % 7) * .88 + "s",
                                    "--tamano": (i % 3) + 2 + "px",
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
                    <>Encendido el <time dateTime={fecha.slice(0, 10)}>{diaEvento.format(instante)}</time></>
                )}
                <span aria-hidden="true">✦</span>
            </p>
        </div>
    );
}
