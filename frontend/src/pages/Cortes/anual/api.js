import api from "../../../lib/axios";

const ruta = (anio) => `/cortes-anuales/${anio}`;

export const consultarAnual = (anio, signal) =>
    api.get(ruta(anio), { signal }).then(({ data }) => data);

export const consultarMovimientos = (anio, params, signal) =>
    api.get(`${ruta(anio)}/movimientos`, { params, signal }).then(({ data }) => data);

export const guardarAnual = (anio, datos) => api.put(ruta(anio), datos);

export const ejecutarOperacion = (anio, accion, datos, id) => {
    const base = ruta(anio);
    if (accion === "corregir") return api.patch(`${base}/pagos/${id}`, datos);
    if (accion === "revertir") return api.post(`${base}/ajustes/${id}/revertir`, datos);
    return api.post(`${base}/${accion === "ajustar" ? "ajustes" : accion}`, datos);
};
