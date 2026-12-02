import { useEffect, useState } from "react";
import { mexicoDateKey, mexicoInstant } from "../config/seasonCalendar.js";

export function useFechaMexico() {
    const [fecha, setFecha] = useState(() => mexicoDateKey(Date.now()));

    useEffect(() => {
        let timer;
        const actualizar = () => {
            clearTimeout(timer);
            const hoy = mexicoDateKey(Date.now());
            setFecha(hoy);
            const [anio, mes, dia] = hoy.split("-").map(Number);
            const manana = new Date(Date.UTC(anio, mes - 1, dia + 1))
                .toISOString().slice(0, 10);
            const medianoche = mexicoInstant(`${manana}T00:00`);
            timer = setTimeout(actualizar, Math.max(0, medianoche - Date.now()));
        };
        actualizar();
        document.addEventListener("visibilitychange", actualizar);
        window.addEventListener("pageshow", actualizar);
        return () => {
            clearTimeout(timer);
            document.removeEventListener("visibilitychange", actualizar);
            window.removeEventListener("pageshow", actualizar);
        };
    }, []);

    return fecha;
}
