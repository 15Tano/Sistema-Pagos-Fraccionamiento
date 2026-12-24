import api from "../lib/axios";

export const visitasVisibles = import.meta.env.VITE_VISITAS_PILOTO !== "false";
export const formatoCodigoVisita = /^VISITA1-[a-f0-9]{48}$/;

export const visitas = {
    propios: (signal) => api.get("/visitas/mis-pases", { signal }).then(({ data }) => data),
    crear: () => api.post("/visitas/pases").then(({ data }) => data),
    cancelar: (id) => api.delete(`/visitas/pases/${id}`),
    consultar: (codigo, signal) => api.post("/visitas/consultar", { codigo }, { signal }).then(({ data }) => data),
    autorizar: (codigo, sentido) => api.post("/visitas/autorizar", { codigo, sentido }).then(({ data }) => data),
};

export const estadoVisita = {
    disponible: "Disponible",
    pendiente: "Esperando a caseta",
    reclamada: "Procesando en caseta",
    aceptada: "Orden aceptada",
    simulada: "Autorización de prueba registrada",
    fallida: "Falló la orden",
    incierta: "Apertura sin confirmar",
    vencida: "Orden vencida",
    cancelada: "Cancelada",
    indisponible: "Indisponible",
};

export const venceEnCaseta = (fecha) => new Intl.DateTimeFormat("es-MX", {
    timeZone: "America/Mexico_City", dateStyle: "medium", timeStyle: "short", hourCycle: "h23",
}).format(new Date(Date.parse(fecha) - 1000));
