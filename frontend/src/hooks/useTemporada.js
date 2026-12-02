// src/hooks/useTemporada.js
import { useMemo } from "react";
import { TEMAS, ORDEN_TEMAS } from "../config/temporadas";
import { inSeason, mexicoInstant } from "../config/seasonCalendar.js";
import { useFechaMexico } from "./useFechaMexico.js";

export function useTemporada() {
    const fecha = useFechaMexico();
    return useMemo(() => {
        // Override manual opcional (fase futura: vendría de un endpoint admin)
        const overrideId =
            typeof window !== "undefined"
                ? localStorage.getItem("tema_override")
                : null;
        if (overrideId && TEMAS[overrideId]) return TEMAS[overrideId];

        const hoy = mexicoInstant(`${fecha}T12:00`);
        for (const id of ORDEN_TEMAS) {
            if (inSeason(hoy, TEMAS[id].rango)) return TEMAS[id];
        }
        return TEMAS.default;
    }, [fecha]);
}
