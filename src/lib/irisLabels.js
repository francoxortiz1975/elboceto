// The words and colours of the IRIS screens (computer and phone).
import { dayLabel, fmtMin } from './areaPlan';

export const STATE = { queued: ['Programadas', 'Programada', '#6fb1ff'], paused: ['En pausa', 'En pausa', '#5b6781'], open: ['Corrió, sin cerrar', 'Sin cerrar', '#f2762e'], ok: ['Corrió y cerrada', 'Cerrada', '#4fd1a1'], manual: ['Cerradas sin correr', 'Sin correr', '#5b6781'], missed: ['Perdidas', 'Perdida', '#ff5a52'] };
export const WHO = { rollover: 'replanificado', area: 'conversación', user: 'tú', boceto: 'panel', hub: 'centro', launcher: 'lanzador', iris: 'IRIS' };
export const KIND_ES = { note: 'nota', order: 'encargo', change: 'cambio', report: 'avance' };
export const stamp = (t) => { const d = new Date(t); return Number.isNaN(d.getTime()) ? '' : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
export const when = (day, at) => (day === 'later' ? 'más adelante' : `${dayLabel(day)}${typeof at === 'number' ? ` ${fmtMin(at)}` : ''}`);
