export const MEXICO_ZONE = 'America/Mexico_City';
const partsFormat = new Intl.DateTimeFormat('en-CA', { timeZone: MEXICO_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
export function mexicoParts(at) {
    return Object.fromEntries(partsFormat.formatToParts(new Date(at)).filter(p => p.type !== 'literal').map(p => [p.type, p.value]));
}
export function mexicoDateKey(at) {
    const p = mexicoParts(at);
    return `${p.year}-${p.month}-${p.day}`;
}
export function mexicoInstant(text) {
    const [y, m, d, h = 0, min = 0, sec = 0] = text.split(/\D/).map(Number);
    const guess = Date.UTC(y, m - 1, d, h, min, sec);
    const p = mexicoParts(guess);
    const localAsUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
    return guess - (localAsUtc - guess);
}
export function inSeason(at, range) {
    if (!range) return false;
    const p = mexicoParts(at), day = +p.month * 100 + +p.day;
    const start = range.inicioMes * 100 + range.inicioDia;
    const end = range.finMes * 100 + range.finDia;
    return start <= end ? day >= start && day <= end : day >= start || day <= end;
}
