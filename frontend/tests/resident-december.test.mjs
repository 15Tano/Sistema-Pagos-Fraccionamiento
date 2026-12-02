import assert from "node:assert/strict";
import { test } from "node:test";
import { inSeason, mexicoDateKey } from "../src/config/seasonCalendar.js";
import { TEMAS } from "../src/config/temporadas.js";
import { calcularEstado } from "../src/pages/ResidentDashboard/dashboardHelpers.js";

const fechaMexico = (iso) => mexicoDateKey(Date.parse(iso));
const noviembre = [{ mes: "2026-11", tipo: "ordinario" }];

test("la vigencia de noviembre termina al cerrar el 3 de diciembre en México", () => {
    const ultimoSegundo = fechaMexico("2026-12-04T05:59:59Z");
    const primerSegundo = fechaMexico("2026-12-04T06:00:00Z");
    const vigente = calcularEstado(noviembre, ultimoSegundo);

    assert.equal(vigente.color, "verde");
    assert.match(vigente.descripcion, /03\/12\/2026/);
    assert.equal(calcularEstado(noviembre, primerSegundo).color, "rojo");
});

test("pagar diciembre conserva la vigencia y el corte regular queda para otros años", () => {
    const diciembre = { mes: "2026-12", tipo: "ordinario" };
    assert.equal(calcularEstado([...noviembre, diciembre], "2026-12-04").color, "verde");
    const siguienteAnio = [{ mes: "2027-11", tipo: "ordinario" }];
    assert.match(calcularEstado(siguienteAnio, "2027-12-04").descripcion, /10\/12\/2027/);
});

test("Navidad comienza y termina según la fecha de México", () => {
    const { rango, encendido } = TEMAS.navidad;
    assert.equal(inSeason(Date.parse("2026-12-01T05:59:59Z"), rango), false);
    assert.equal(inSeason(Date.parse("2026-12-01T06:00:00Z"), rango), true);
    assert.equal(inSeason(Date.parse(encendido), rango), true);
    assert.equal(Date.parse(encendido), Date.parse("2026-12-06T03:00:00Z"));
    assert.equal(inSeason(Date.parse("2027-01-01T06:00:00Z"), rango), false);
});
