const moneda = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
const meses = new Intl.DateTimeFormat("es-MX", { month: "long", timeZone: "UTC" });

export const conceptos = {
    ordinario: "Ordinarios",
    especial: "Especiales",
    extraordinario: "Extraordinarios",
    tag: "Ventas de tags",
};

export const money = (centavos) => centavos == null ? "—" : moneda.format(centavos / 100);
export const mesNombre = (mes) => meses.format(new Date(Date.UTC(2024, mes - 1, 1)));
export const moneyInput = (centavos) => centavos == null ? "" : (centavos / 100).toFixed(2);

export function parseMoney(texto) {
    if (!/^\d{1,9}([.,]\d{1,2})?$/.test(texto)) return null;
    const [entero, decimal = ""] = texto.split(/[.,]/);
    return Number(entero) * 100 + Number(decimal.padEnd(2, "0"));
}

export function mensajeError(error, defecto) {
    const datos = error.response?.data;
    return Object.values(datos?.errors ?? {})[0]?.[0] || datos?.message || defecto;
}
