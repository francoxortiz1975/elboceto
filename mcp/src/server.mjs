#!/usr/bin/env node
// El Boceto MCP server: lets any Claude conversation read and edit the planner.
import * as J from '../../src/lib/journal.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { loadConfig, readPlan, mutatePlan } from './cloud.mjs';
import { addDays, isoOf, fmtMin, durOf, placeAreaItem, uid, BANDS } from '../../src/lib/areaPlan';
import { validateContentPlan, importContentPlan } from '../../src/lib/contentPlan';
import { buildEngineInput, nowMinutes, getScheduler, kindDur, areaWindow, windowLabel } from '../../src/lib/scheduler/config';
import { runEngine, fmtMin as hhmm, WEIGHTS } from '../../src/lib/scheduler/engine';
import { overdueItems, resolveItem, whyPlaced } from '../../src/lib/scheduler/overdue';
import { daysBetween } from '../../src/lib/areaPlan';
import { ticketStatus } from '../../src/lib/devStacks';
import { devStacks, isDev, DEV_ROLES, addDevSlot, addDevStack, editDevItem, moveDevStack, setDevTime, setDevLaunch, setDevBatch, markDeployed } from '../../src/lib/devStacks';
import { findByRef, assignCode, addModification, codeOf, codeConfig, nextFeatureCode, setTag, migrateCodes, legacyCount, tagLabel } from '../../src/lib/devCodes';
import { loadAreas } from './irisAreas.mjs';
import { inboxOf, inboxSorted, addInbox, placeInbox, removeInbox, staleNotes, ago, STALE_DAYS } from '../../src/lib/inbox';
import * as Fin from '../../src/lib/finance';
import * as Sav from '../../src/lib/savings';
import { weekBrief, todayStatus } from '../../src/lib/weekBrief';
import { isAutoStart } from '../../src/lib/irisLaunch';
import * as Pj from '../../src/lib/projects';
import { planProjects, applyPlan, describePlan, needsConfirm } from '../../src/lib/projectPlan';
import { reviewAgenda } from '../../src/lib/agendaReview';
import { nightSlotFor } from '../../src/lib/nightBatch';
import { NIGHT_LABEL, nightModeOf, setNightMode, quota, nightQueue } from '../../src/lib/nightPlan';
import * as Gs from '../../src/lib/goalSystems';
import { allGoals } from '../../src/lib/goals';
import * as Shop from '../../src/lib/grocery';
import * as Sch from '../../src/lib/school';
import { addNotes, notesOf, unreadFor, markRead, noteLine, areaSummary, whenText, NOTE_KINDS } from '../../src/lib/iris';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const BAND_LABEL = Object.fromEntries(BANDS.map((b) => [b.id, b.label.toLowerCase()]));
const today = () => isoOf(new Date());
const text = (t) => ({ content: [{ type: 'text', text: t }] });
const fail = (t) => ({ content: [{ type: 'text', text: t }], isError: true });
// Wraps a handler so a thrown error comes back as a tool error instead of killing the call.
const safe = (fn) => async (args) => {
  try { return await fn(args || {}); } catch (e) { return fail(e.message || String(e)); }
};

const areaOf = (plan, ref) => {
  const r = String(ref || '').trim().toLowerCase();
  return plan.areas.find((a) => a.id.toLowerCase() === r || a.name.trim().toLowerCase() === r);
};
const noArea = (plan, ref) => `No existe el área "${ref}". Áreas: ${plan.areas.map((a) => a.name).join(', ')}.`;

const resolveDay = (d) => {
  if (!d) return null;
  if (d === 'today') return today();
  if (d === 'tomorrow') return addDays(today(), 1);
  if (d === 'later') return 'later';
  if (ISO.test(d)) return d;
  throw new Error(`Día no válido: "${d}". Usa AAAA-MM-DD, "today", "tomorrow" o "later".`);
};
const parseTime = (t) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t || '');
  if (!m || +m[1] > 23 || +m[2] > 59) throw new Error(`Hora no válida: "${t}". Usa HH:MM.`);
  return +m[1] * 60 + +m[2];
};
// time / band -> the plan's `at` (minutes, a band id, or 'any')
const atFrom = ({ time, band }) => (time ? parseTime(time) : band ? band : 'any');

const when = (it) => {
  if (it.day === 'later') return 'más adelante';
  if (typeof it.at === 'number') return `${it.day} ${fmtMin(it.at)}–${fmtMin(it.at + durOf(it))}`;
  return `${it.day} ${BAND_LABEL[it.at] || 'cuando sea'}`;
};
const lineOf = (plan, it) => {
  const a = plan.areas.find((x) => x.id === it.area);
  return `${it.done ? '[x]' : '[ ]'}${it.dev && it.dev.code ? ` [${it.dev.code}]` : ''}${it.lock ? ' [candado]' : ''}${it.iris && it.iris.launch ? ` [AUTOMÁTICA, la hace IRIS sola: ${({ pending: 'pendiente', launched: 'abierta', missed: 'perdida', skipped: 'omitida' })[it.iris.state] || it.iris.state}]` : ''}${it.kind === 'meeting' ? ' [reunión]' : ''}${it.course ? ` [curso: ${(Sch.schoolOf(plan).courses.find((c) => c.id === it.course) || {}).code || it.course}]` : ''} ${it.text} · ${a ? a.name : '?'} · ${when(it)} · id ${it.id}${it.note ? `\n      nota: ${it.note.split('\n')[0].slice(0, 120)}` : ''}`;
};
const sortKey = (it) => `${it.day}${typeof it.at === 'number' ? String(it.at).padStart(5, '0') : '99999'}`;
const list = (plan, items, empty) => (items.length ? [...items].sort((a, b) => (sortKey(a) < sortKey(b) ? -1 : 1)).map((it) => lineOf(plan, it)).join('\n') : empty);
const dated = (it) => ISO.test(it.day);

const DEFAULT_TAGS = (codeConfig({ devCodes: {} }, 'medilyft') || { modules: {} }).modules;
const cfg = loadConfig();
const server = new McpServer({ name: 'el-boceto', version: '0.1.0' });

// ---- the shared journal of a project (read by the person and by every conversation that works on it) ----
const journalArea = (plan, ref) => { const a = areaOf(plan, ref || 'MediLyft'); if (!a) throw new Error(noArea(plan, ref || 'MediLyft')); return a; };

server.registerTool('journal_read', {
  description: 'Bitácora compartida de un proyecto (por defecto MediLyft): «En qué estamos» y las últimas entradas. El hook ya te da las novedades en cada mensaje; usa esto solo para mirar más atrás.',
  inputSchema: { area: z.string().optional(), limit: z.number().int().min(1).max(200).optional().describe('Cuántas entradas, por defecto 30') }
}, safe(async ({ area, limit }) => {
  const { plan } = await readPlan(cfg);
  const a = journalArea(plan, area);
  const list = J.entriesOf(plan, a.id);
  return text(`${J.stateText(plan, a.id)}\n\nENTRADAS (${Math.min(list.length, limit || 30)} de ${list.length})\n${list.slice(0, limit || 30).reverse().map(J.entryLine).join('\n') || '(ninguna)'}`);
}));

server.registerTool('journal_add', {
  description: 'Anota en la bitácora compartida una decisión, un cambio de rumbo, una discusión relevante o un avance. Corto: 1 a 3 frases, con el porqué. Sin datos de pacientes ni claves.',
  inputSchema: {
    area: z.string().optional().describe('Por defecto MediLyft'),
    text: z.string().describe('Qué pasó y por qué'),
    type: z.enum(['decision', 'cambio', 'discusion', 'avance']),
    by: z.enum(['conversacion', 'iris', 'yo']).describe('Tu firma, la que dice el journal al empezar. "yo" solo si el usuario te dicta la entrada como suya'),
    code: z.string().optional().describe('Código del ticket, p. ej. M0048.1')
  }
}, safe(async ({ area, text: body, type, by, code }) => text(await mutatePlan(cfg, (plan) => {
  const a = journalArea(plan, area);
  const next = J.addEntry(plan, a.id, { text: body, type, by, code });
  return { plan: next, result: next === plan ? 'No añadí nada: la entrada estaba vacía.' : `Anotado en el journal de ${a.name}. (${J.ack.entry(next.journal.entries[next.journal.entries.length - 1])})` };
}))));

server.registerTool('journal_add_rule', {
  description: 'Añade UNA regla permanente al SUPERCLAUDE.md del proyecto. Solo cuando el usuario fija una regla («siempre…», «nunca…»); no para notas ni avances. Para quitar o cambiar reglas, el usuario las edita en la página.',
  inputSchema: { area: z.string().optional(), rule: z.string().max(300), by: z.enum(['conversacion', 'iris', 'yo']) }
}, safe(async ({ area, rule, by }) => text(await mutatePlan(cfg, (plan) => {
  const a = journalArea(plan, area);
  const next = J.addRule(plan, a.id, rule, by);
  return { plan: next, result: next === plan ? 'No la añadí: ya estaba o SUPERCLAUDE.md está lleno (avisa al usuario).' : `Regla añadida al SUPERCLAUDE.md de ${a.name}. (${J.ack.rules(plan, next, a.id)})` };
}))));

server.registerTool('journal_set_state', {
  description: 'Reescribe «En qué estamos» del proyecto al cerrar un bloque de trabajo: un resumen corto de lo hecho, lo que toca ahora y lo bloqueado. Sustituye lo anterior (solo las partes que envíes).',
  inputSchema: {
    area: z.string().optional(),
    done: z.array(z.string()).optional().describe('Hecho: máximo 6 líneas'),
    now: z.array(z.string()).optional().describe('Ahora: máximo 4, en orden'),
    blocked: z.array(z.string()).optional().describe('Bloqueado: máximo 3; lista vacía si nada'),
    by: z.enum(['conversacion', 'iris', 'yo'])
  }
}, safe(async ({ area, done, now, blocked, by }) => text(await mutatePlan(cfg, (plan) => {
  const a = journalArea(plan, area);
  const next = J.setState(plan, a.id, { done, now, blocked }, by);
  return { plan: next, result: `«En qué estamos» de ${a.name} actualizado. (${J.ack.state(plan, next, a.id)})` };
}))));

server.registerTool('get_today', {
  description: 'Hoy en El Boceto: los bloques de hoy y lo atrasado (días pasados sin hacer). Empieza por aquí para saber cómo va el día.',
  inputSchema: {}
}, safe(async () => {
  const { plan } = await readPlan(cfg);
  const t = today();
  const now = plan.items.filter((it) => it.day === t);
  const late = plan.items.filter((it) => dated(it) && it.day < t && !it.done);
  return text(`Hoy es ${t}.\n${todayStatus(plan)}\n\nHOY, DEL USUARIO (${now.filter((it) => !isAutoStart(it)).length})\n${list(plan, now.filter((it) => !isAutoStart(it)), '(nada)')}\n\nHOY, AUTOMÁTICAS: las hace IRIS sola, no son tareas suyas (${now.filter(isAutoStart).length})\n${list(plan, now.filter(isAutoStart), '(ninguna)')}\n\nATRASADO (${late.length})\n${list(plan, late, '(nada)')}`);
}));

server.registerTool('get_range', {
  description: 'Bloques entre dos fechas (inclusive). Úsalo para ver una semana o un mes antes de proponer horarios.',
  inputSchema: { from: z.string().describe('AAAA-MM-DD'), to: z.string().describe('AAAA-MM-DD'), area: z.string().optional().describe('Nombre del área, para filtrar') }
}, safe(async ({ from, to, area }) => {
  if (!ISO.test(from) || !ISO.test(to)) throw new Error('from y to deben ser AAAA-MM-DD.');
  const { plan } = await readPlan(cfg);
  const a = area ? areaOf(plan, area) : null;
  if (area && !a) throw new Error(noArea(plan, area));
  const items = plan.items.filter((it) => dated(it) && it.day >= from && it.day <= to && (!a || it.area === a.id));
  return text(`${from} → ${to}${a ? ` · ${a.name}` : ''}\n${list(plan, items, '(nada en ese rango)')}`);
}));

server.registerTool('get_overdue', {
  description: 'Tareas de días pasados que no se marcaron como hechas.',
  inputSchema: {}
}, safe(async () => {
  const { plan } = await readPlan(cfg);
  const late = plan.items.filter((it) => dated(it) && it.day < today() && !it.done);
  return text(`ATRASADO (${late.length})\n${list(plan, late, '(nada atrasado)')}`);
}));

server.registerTool('list_backlog', {
  description: 'La lista "Más adelante": tareas sin día todavía.',
  inputSchema: { area: z.string().optional() }
}, safe(async ({ area }) => {
  const { plan } = await readPlan(cfg);
  const a = area ? areaOf(plan, area) : null;
  if (area && !a) throw new Error(noArea(plan, area));
  const items = plan.items.filter((it) => it.day === 'later' && !it.done && (!a || it.area === a.id));
  return text(`MÁS ADELANTE (${items.length})\n${items.map((it) => lineOf(plan, it)).join('\n') || '(vacío)'}`);
}));


// ---- Projects: the development of an area as an ordered list (the position is the priority; the engine places the dates) ----
const projectRef = (plan, areaId, ref) => {
  const list = Pj.projectsOf(plan, areaId);
  const r = String(ref).trim().toLowerCase();
  const found = list.find((p) => p.id === ref) || (/^\d+$/.test(r) ? list[Number(r) - 1] : null) || list.find((p) => p.name.toLowerCase() === r)
    || (list.filter((p) => p.name.toLowerCase().includes(r)).length === 1 ? list.find((p) => p.name.toLowerCase().includes(r)) : null);
  if (!found) throw new Error(`No encontré el proyecto "${ref}". Usa list_projects para ver los ids y las posiciones.`);
  return found;
};
const projectLine = (plan, p, i) => {
  const st = Pj.liveState(plan, p);
  const stacks = Pj.stacksOf(plan, p);
  const codes = stacks.map((s) => codeOf(s.main)).filter(Boolean);
  const dates = stacks.flatMap((s) => Pj.piecesOf(s)).filter((x) => !x.done && typeof x.at === 'number' && /^\d{4}/.test(x.day || '')).sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
  return `${i + 1}. ${p.name} · ${Pj.stateLabel(st)}${st === 'blocked' && p.blocked ? ` (${p.blocked})` : ''} · ${p.est || Pj.DEFAULT_EST} min${p.auto ? ' · automático' : ''}${codes.length ? ` · ${codes.join(', ')}` : ''}${dates.length ? ` · próximo bloque ${when(dates[0])}` : ''} · id ${p.id}${p.summary ? `\n      ${p.summary}` : ''}`;
};
const projectsHeader = (plan) => (plan.projectsCfg && plan.projectsCfg.on ? 'Lista de proyectos ACTIVA: el orden manda, las fechas se reajustan solas y un proyecto no arranca hasta que el anterior esté validado.' : 'Lista de proyectos en PREVIA: todavía no manda sobre las fechas ni frena nada. El usuario la activa cuando aprueba el plan.');
const preview = (plan, areaId, next, now = new Date()) => { const r = planProjects(next, areaId, now); return { r, text: describePlan(r).join('\n') || '(no cambia ninguna fecha)', warn: r.warnings.length ? `\nAVISOS:\n${r.warnings.join('\n')}` : '' }; };

server.registerTool('list_projects', {
  description: 'Pestaña Desarrollo, vista de proyectos: la lista de proyectos del área en orden de prioridad (la posición ES el orden de desarrollo). Cada uno con estado, duración, motivo de bloqueo, códigos de ticket y su próximo bloque. Por defecto MediLyft.',
  inputSchema: { area: z.string().optional() }
}, safe(async ({ area }) => {
  const { plan } = await readPlan(cfg);
  const a = journalArea(plan, area);
  const list = Pj.projectsOf(plan, a.id);
  return text(`PROYECTOS · ${a.name} (${list.length})\n${projectsHeader(plan)}\n\n${list.map((p, i) => projectLine(plan, p, i)).join('\n') || '(no hay proyectos)'}`);
}));

server.registerTool('move_project', {
  description: 'Mueve un proyecto a otra posición de la lista (1 = el primero). Cambia el orden de desarrollo y las fechas de los proyectos afectados. POR DEFECTO SOLO MUESTRA qué cambiaría (antes → después); enséñaselo al usuario y, cuando confirme, llama otra vez con apply=true. Nunca borra tareas.',
  inputSchema: { project: z.string().describe('id, posición, o nombre (o parte única del nombre)'), position: z.number().int().min(1), area: z.string().optional(), apply: z.boolean().optional().describe('true solo después de que el usuario confirmó el plan mostrado') }
}, safe(async ({ project, position, area, apply }) => {
  if (!apply) {
    const { plan } = await readPlan(cfg);
    const a = journalArea(plan, area); const p = projectRef(plan, a.id, project);
    const next = Pj.moveProject(plan, p.id, position);
    const pv = preview(plan, a.id, next);
    return text(`Plan (NO aplicado): "${p.name}" pasaría a la posición ${position}.\nNuevo orden: ${Pj.projectsOf(next, a.id).map((x, i) => `${i + 1}. ${x.name}`).join(' | ')}\n\nCAMBIOS DE AGENDA (${pv.r.moves.length + pv.r.creates.length}):\n${pv.text}${pv.warn}\n\nEnséñale esto al usuario. Para aplicarlo: move_project con apply=true.`);
  }
  const out = await mutatePlan(cfg, (plan) => {
    const a = journalArea(plan, area); const p = projectRef(plan, a.id, project);
    let next = Pj.moveProject(plan, p.id, position);
    const r = planProjects(next, a.id, new Date());
    next = applyPlan(next, a.id, r);
    next = J.addEntry(next, a.id, { text: `Proyecto "${p.name}" movido a la posición ${position} de la lista; ${r.moves.length + r.creates.length} bloques reagendados.`, type: 'cambio', by: 'conversacion' });
    return { plan: next, result: `Aplicado. "${p.name}" está en la posición ${position}. ${r.moves.length + r.creates.length} bloques reagendados.` };
  });
  return text(out);
}));

server.registerTool('set_project_status', {
  description: 'Cambia el estado de un proyecto: todo (por hacer), doing (en curso), review (esperando revisión), done (hecho) o blocked (bloqueado, con motivo). Un proyecto bloqueado o hecho se salta y no frena a los de atrás, pero conserva su lugar. POR DEFECTO SOLO MUESTRA qué cambiaría en la agenda; con apply=true (tras confirmar el usuario) lo aplica. Nunca borra tareas.',
  inputSchema: { project: z.string(), status: z.enum(['todo', 'doing', 'review', 'done', 'blocked']), reason: z.string().optional().describe('Motivo, para blocked'), area: z.string().optional(), apply: z.boolean().optional() }
}, safe(async ({ project, status, reason, area, apply }) => {
  if (!apply) {
    const { plan } = await readPlan(cfg);
    const a = journalArea(plan, area); const p = projectRef(plan, a.id, project);
    const next = Pj.setProjectStatus(plan, p.id, status, reason);
    const pv = preview(plan, a.id, next);
    return text(`Plan (NO aplicado): "${p.name}" pasaría a ${Pj.stateLabel(status)}${reason ? ` (${reason})` : ''}.\n\nCAMBIOS DE AGENDA (${pv.r.moves.length + pv.r.creates.length}):\n${pv.text}${pv.warn}\n\nEnséñale esto al usuario. Para aplicarlo: set_project_status con apply=true.`);
  }
  return text(await mutatePlan(cfg, (plan) => {
    const a = journalArea(plan, area); const p = projectRef(plan, a.id, project);
    let next = Pj.setProjectStatus(plan, p.id, status, reason);
    const r = planProjects(next, a.id, new Date());
    next = applyPlan(next, a.id, r);
    next = J.addEntry(next, a.id, { text: `Proyecto "${p.name}" → ${Pj.stateLabel(status)}${reason ? ` (${reason})` : ''}; ${r.moves.length + r.creates.length} bloques reagendados.`, type: 'cambio', by: 'conversacion' });
    return { plan: next, result: `Aplicado. "${p.name}": ${Pj.stateLabel(status)}. ${r.moves.length + r.creates.length} bloques reagendados.` };
  }));
}));

server.registerTool('reschedule_projects', {
  description: 'Recalcula las fechas de todos los proyectos activos del área según el orden de la lista y las reglas (automáticas de noche desde las 21:00, máximo 3 por noche; manuales en el horario de trabajo; un proyecto empieza al día siguiente de que acabe el anterior). POR DEFECTO SOLO MUESTRA qué cambiaría; con apply=true lo aplica. Nunca borra tareas.',
  inputSchema: { area: z.string().optional(), apply: z.boolean().optional() }
}, safe(async ({ area, apply }) => {
  if (!apply) {
    const { plan } = await readPlan(cfg);
    const a = journalArea(plan, area);
    const pv = preview(plan, a.id, plan);
    return text(`Plan (NO aplicado). CAMBIOS DE AGENDA (${pv.r.moves.length + pv.r.creates.length}):\n${pv.text}${pv.warn}${pv.r.skipped.length ? `\nSaltados: ${pv.r.skipped.map((x) => `${x.name} (${x.why})`).join(', ')}` : ''}\n\nEnséñale esto al usuario. Para aplicarlo: reschedule_projects con apply=true.`);
  }
  return text(await mutatePlan(cfg, (plan) => {
    const a = journalArea(plan, area);
    const r = planProjects(plan, a.id, new Date());
    return { plan: applyPlan(plan, a.id, r), result: `Aplicado: ${r.moves.length + r.creates.length} bloques reagendados.` };
  }));
}));

server.registerTool('add_project', {
  description: 'Añade un proyecto al final de la lista de proyectos del área (luego se mueve con move_project). La duración por defecto es de 30 min.',
  inputSchema: { name: z.string().min(1), summary: z.string().optional().describe('Una línea de qué incluye'), est_minutes: z.number().int().min(15).max(960).optional(), area: z.string().optional() }
}, safe(async ({ name, summary, est_minutes, area }) => text(await mutatePlan(cfg, (plan) => {
  const a = journalArea(plan, area);
  const out = Pj.addProject(plan, { area: a.id, name, summary: summary || '', est: est_minutes || Pj.DEFAULT_EST });
  return { plan: out.plan, result: `Proyecto añadido al final de la lista (posición ${Pj.projectsOf(out.plan, a.id).length}): ${name} · id ${out.id}` };
}))));

server.registerTool('list_dev_stacks', {
  description: 'La pestaña Desarrollo de El Boceto: los stacks de desarrollo (una feature por fila con Plan, Desarrollo y Verificación, cada pieza con sus comentarios). Úsala para saber qué se está construyendo en un área (por defecto MediLyft), en qué día va cada cosa y cuál está hecha o sale sola con IRIS+.',
  inputSchema: { area: z.string().optional().describe('Nombre del área; por defecto MediLyft') }
}, safe(async ({ area }) => {
  const { plan } = await readPlan(cfg);
  const a = area ? areaOf(plan, area) : (plan.areas.find((x) => /medilyft/i.test(x.name)) || null);
  if (!a) throw new Error(noArea(plan, area || 'MediLyft'));
  // Open tasks that the app has not turned into stacks yet (the Desarrollo tab does it when it is opened) are listed apart.
  const stacks = devStacks(plan, a.id);
  const loose = plan.items.filter((i) => i.area === a.id && !i.done && !isDev(i) && !i.deploy && !i.stackId && !i.reel && !i.film && !i.gen);
  const piece = (label, it) => (it ? `   ${label}: ${it.done ? (it.dev && it.dev.v ? '[x validado]' : '[x por validar]') : '[ ]'} ${it.text} · id ${it.id}${it.iris && it.iris.launch ? ` [abre sola: ${it.iris.state || 'pendiente'}]` : ''}${it.note ? `\n      ${it.note.split('\n').join('\n      ').slice(0, 600)}` : ''}` : '');
  const block = stacks.map((st) => [`• ${codeOf(st.main) ? `${codeOf(st.main)} · ` : ''}${st.main.dev.mod && tagLabel(plan, st.main.area, st.main.dev.mod) ? `[${tagLabel(plan, st.main.area, st.main.dev.mod)}] ` : ''}${st.main.text} · ${when(st.main)} · ESTADO: ${ticketStatus(plan, st).label}`, ...DEV_ROLES.map((r) => piece(r.label, r.role === 'build' ? st.main : st[r.role]))].filter(Boolean).join('\n'));
  return text(`DESARROLLO · ${a.name} (${stacks.length} stacks)\n${block.join('\n\n') || '(vacío)'}${loose.length ? `\n\nTAREAS ABIERTAS QUE AÚN NO SON STACKS (${loose.length}; se convierten al abrir la pestaña Desarrollo)\n${loose.map((it) => lineOf(plan, it)).join('\n')}` : ''}`);
}));

server.registerTool('add_dev_piece', {
  description: 'Pestaña Desarrollo: añade el Plan o la Verificación a una feature (stack) que ya existe. stack_id es el id de la pieza de Desarrollo (el que muestra list_dev_stacks, o el de una tarea abierta que aún no es stack: entonces se convierte en stack). La pieza queda el mismo día que la feature. Si ya existe esa pieza, avisa y no la duplica.',
  inputSchema: {
    stack_id: z.string(),
    role: z.enum(['plan', 'check']).describe('plan = qué se va a hacer y cómo; check = pruebas, revisión, despliegue'),
    text: z.string().optional().describe('Título; por defecto "Plan: <feature>" o "Verificación: <feature>"'),
    note: z.string().optional().describe('Comentarios: decisiones, enlaces, criterio de terminado')
  }
}, safe(async ({ stack_id, role, text: title, note }) => {
  const out = await mutatePlan(cfg, (plan) => {
    let it = findByRef(plan, stack_id);
    if (!it) throw new Error(`No hay ninguna tarea con id o código ${stack_id}.`);
    let p = plan;
    if (isDev(it)) it = plan.items.find((i) => i.id === it.dev.s) || it; // a piece id points to its stack
    if (!isDev(it)) p = editDevItem(p, it.id, { dev: { s: it.id, r: 'build' } }); // an open task becomes a stack first
    const made = addDevSlot(p, it.id, role);
    if (!made.id) throw new Error(`Esa feature ya tiene su pieza de ${role === 'plan' ? 'Plan' : 'Verificación'}.`);
    const next = editDevItem(made.plan, made.id, { ...(title ? { text: title.trim() } : {}), ...(note ? { note } : {}) });
    return { plan: next, result: lineOf(next, next.items.find((i) => i.id === made.id)) };
  });
  return text(`Añadido a la feature:\n${out}`);
}));

server.registerTool('set_dev_stack', {
  description: 'Pestaña Desarrollo: cambia el día, la hora y/o el tick "Lanzar solo" de una feature (stack). stack_id es el id de su pieza de Desarrollo (list_dev_stacks). El día se aplica a todas las piezas del stack. launch=true hace que la conversación del área empiece sola a esa hora con el encargo (la feature, sus comentarios, Plan y Verificación); necesita día y hora exactos. Varios stacks seguidos de noche (21:00-07:00) van en un solo lote. time="none" quita la hora (y el lanzamiento). No uses esto para pasar un encargo nuevo con fecha: para eso assign_order.',
  inputSchema: {
    stack_id: z.string(),
    day: z.string().optional().describe('AAAA-MM-DD, "today", "tomorrow" o "later"'),
    time: z.string().optional().describe('HH:MM (24 h) o "none" para quitar la hora'),
    launch: z.boolean().optional().describe('true = empieza sola a su hora; false = no')
  }
}, safe(async ({ stack_id, day, time, launch }) => {
  const out = await mutatePlan(cfg, (plan) => {
    let it = findByRef(plan, stack_id);
    if (!it) throw new Error(`No hay ninguna tarea con id o código ${stack_id}.`);
    let p = plan;
    if (isDev(it)) it = plan.items.find((i) => i.id === it.dev.s) || it;
    if (!isDev(it)) { p = editDevItem(p, it.id, { dev: { s: it.id, r: 'build' } }); } // an open task becomes a stack first
    if (day) {
      const d = day === 'today' ? isoOf(new Date()) : day === 'tomorrow' ? addDays(isoOf(new Date()), 1) : day;
      if (d !== 'later' && !ISO.test(d)) throw new Error('El día debe ser AAAA-MM-DD, "today", "tomorrow" o "later".');
      p = moveDevStack(p, it.id, d);
    }
    if (time !== undefined) {
      if (time === 'none') p = setDevLaunch(setDevTime(p, it.id, null), it.id, false);
      else {
        const m = /^(\d{1,2}):(\d{2})$/.exec(time);
        if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) throw new Error('La hora debe ser HH:MM (24 h) o "none".');
        p = setDevTime(p, it.id, Number(m[1]) * 60 + Number(m[2]));
      }
    }
    if (launch !== undefined) {
      const cur = p.items.find((i) => i.id === it.id);
      if (launch && (typeof cur.at !== 'number' || !ISO.test(cur.day || ''))) throw new Error('Para que empiece sola el stack necesita un día y una hora exactos (day y time).');
      p = setDevLaunch(p, it.id, launch);
    }
    const final = p.items.find((i) => i.id === it.id);
    return { plan: p, result: lineOf(p, final) };
  });
  return text(`Stack actualizado:\n${out}`);
}));

server.registerTool('batch_dev_stacks', {
  description: 'Pestaña Desarrollo: lanza VARIAS features (2 a 5, del mismo área) en UN solo lote: la conversación del área se abre una sola vez a la hora dada y las hace una tras otra, en el orden que des. Así se paga un solo arranque en frío en vez de uno por feature (ahorra tokens). Cada feature queda en el calendario a continuación de la anterior. stack_ids son los ids de la pieza de Desarrollo (list_dev_stacks).',
  inputSchema: {
    stack_ids: z.array(z.string()).min(2).max(5).describe('En el orden en que se harán'),
    day: z.string().describe('AAAA-MM-DD, "today" o "tomorrow"'),
    time: z.string().describe('HH:MM (24 h): cuándo empieza la primera')
  }
}, safe(async ({ stack_ids, day, time }) => {
  const out = await mutatePlan(cfg, (plan) => {
    const d = day === 'today' ? isoOf(new Date()) : day === 'tomorrow' ? addDays(isoOf(new Date()), 1) : day;
    const m = /^(\d{1,2}):(\d{2})$/.exec(time);
    if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) throw new Error('La hora debe ser HH:MM (24 h).');
    let p = plan;
    // open tasks that are not stacks yet become stacks first
    const refs = stack_ids.map((ref) => { const it = findByRef(p, ref); if (!it) throw new Error(`No hay ninguna tarea con id o código ${ref}.`); if (!isDev(it)) p = editDevItem(p, it.id, { dev: { s: it.id, r: 'build' } }); return it.id; });
    const made = setDevBatch(p, refs.map((id) => (p.items.find((i) => i.id === id).dev.s)), { day: d, time: Number(m[1]) * 60 + Number(m[2]) });
    if (made.error) throw new Error(made.error);
    return { plan: made.plan, result: refs.map((id) => lineOf(made.plan, made.plan.items.find((i) => i.id === id))).join('\n') };
  });
  return text(`Lote creado (se abre una sola vez y las hace en este orden):\n${out}`);
}));

server.registerTool('add_dev_modification', {
  description: 'Pestaña Desarrollo: crea una NUEVA VERSIÓN de un pedido con ticket (código M0012.1 → M0012.2, M0012.3…: 12 es el número de pedido y .N la versión). parent es el código (o id) del pedido, con o sin versión (M0012 o M0012.1). Queda como un stack nuevo, sin hora; para ponerle día, hora o lanzarla usa set_dev_stack.',
  inputSchema: { parent: z.string(), name: z.string(), day: z.string().optional().describe('AAAA-MM-DD, "today", "tomorrow" o "later"') }
}, safe(async ({ parent, name, day }) => {
  const out = await mutatePlan(cfg, (plan) => {
    const d = day === 'today' ? isoOf(new Date()) : day === 'tomorrow' ? addDays(isoOf(new Date()), 1) : (day || 'later');
    const made = addModification(plan, parent, name, { day: d });
    if (made.error) throw new Error(made.error);
    return { plan: made.plan, result: lineOf(made.plan, made.plan.items.find((i) => i.id === made.id)) };
  });
  return text(`Modificación creada:\n${out}`);
}));

server.registerTool('assign_dev_code', {
  description: 'Pestaña Desarrollo: da código de ticket a un stack que no lo tiene. El código es <letra del área><nº de pedido de 4 cifras>.<versión>, p. ej. M0012.1 (no lleva el producto). stack es el id o el código del stack; tag (opcional) es el producto, que se muestra como etiqueta y se puede cambiar después con set_dev_tag. Un código ya asignado no cambia.',
  inputSchema: { stack: z.string(), tag: z.string().optional().describe('Producto (etiqueta). En MediLyft: ' + Object.entries(DEFAULT_TAGS).map(([k, v]) => `${k} ${v}`).join(', ')) }
}, safe(async ({ stack, tag }) => {
  const out = await mutatePlan(cfg, (plan) => {
    const it = findByRef(plan, stack);
    if (!it) throw new Error(`No hay ninguna tarea con id o código ${stack}.`);
    const made = assignCode(plan, it.id, tag ? String(tag).toUpperCase() : '');
    if (made.error) throw new Error(made.error);
    return { plan: made.plan, result: lineOf(made.plan, made.plan.items.find((i) => i.id === it.id)) };
  });
  return text(`Ticket asignado:\n${out}`);
}));

server.registerTool('set_dev_tag', {
  description: 'Pestaña Desarrollo: pone o cambia la etiqueta de producto de un ticket (Psicología, Chat, Panel del médico…). La etiqueta no forma parte del código, así que se puede cambiar cuando se quiera. tag vacío la quita.',
  inputSchema: { stack: z.string().describe('Id o código del ticket'), tag: z.string().describe('Letras del producto, o "" para quitarla') }
}, safe(async ({ stack, tag }) => {
  const out = await mutatePlan(cfg, (plan) => {
    const it = findByRef(plan, stack);
    if (!it) throw new Error(`No hay ninguna tarea con id o código ${stack}.`);
    const made = setTag(plan, it.id, tag ? String(tag).toUpperCase() : '');
    if (made.error) throw new Error(made.error);
    return { plan: made.plan, result: lineOf(made.plan, made.plan.items.find((i) => i.id === it.id)) };
  });
  return text(`Etiqueta actualizada:\n${out}`);
}));

server.registerTool('mark_dev_deployed', {
  description: 'Pestaña Desarrollo: marca un ticket como YA SUBIDO A MAIN (lo subió el usuario a mano, o ya estaba): queda cerrado, validado y en main, y se cancela cualquier arranque automático pendiente. Úsalo solo cuando hayas comprobado que su trabajo está en main (git log) o el usuario lo confirme. Dile qué ticket cerraste.',
  inputSchema: { stack: z.string().describe('Id o código del ticket') }
}, safe(async ({ stack }) => {
  const out = await mutatePlan(cfg, (plan) => {
    const it = findByRef(plan, stack);
    if (!it) throw new Error(`No hay ninguna tarea con id o código ${stack}.`);
    const made = markDeployed(plan, it.id);
    if (made.error) throw new Error(made.error);
    return { plan: made.plan, result: lineOf(made.plan, made.plan.items.find((i) => i.id === it.id)) };
  });
  return text(`Marcado como subido a main:\n${out}`);
}));

server.registerTool('add_dev_stack', {
  description: 'Pestaña Desarrollo: crea una feature nueva (stack) con su pieza de Desarrollo, sin hora. Para que además empiece sola a una hora, usa assign_order. Luego puedes añadirle Plan y Verificación con add_dev_piece.',
  inputSchema: { name: z.string(), area: z.string().optional().describe('Nombre del área; por defecto MediLyft'), tag: z.string().optional().describe('Producto del ticket como etiqueta (letras: P, T, C, CB, CC, CE, D, A, E, S, M, G en MediLyft). El ticket recibe siempre su código de pedido, p. ej. M0012.1'), module: z.string().optional().describe('Igual que tag (nombre antiguo)'), day: z.string().optional().describe('AAAA-MM-DD, "today", "tomorrow" o "later"'), note: z.string().optional() }
}, safe(async ({ name, area, tag, module, day, note }) => {
  const out = await mutatePlan(cfg, (plan) => {
    const a = area ? areaOf(plan, area) : plan.areas.find((x) => /medilyft/i.test(x.name));
    if (!a) throw new Error(noArea(plan, area || 'MediLyft'));
    const d = day === 'today' ? isoOf(new Date()) : day === 'tomorrow' ? addDays(isoOf(new Date()), 1) : (day || 'later');
    const made = addDevStack(plan, { area: a.id, name, day: d, note: note || '' });
    if (!made.id) throw new Error('La feature necesita un nombre.');
    let np = made.plan;
    { const t = tag || module; const c = assignCode(np, made.id, t ? String(t).toUpperCase() : ''); if (!c.error) np = c.plan; else if (t) throw new Error(c.error); }
    return { plan: np, result: lineOf(np, np.items.find((i) => i.id === made.id)) };
  });
  return text(`Feature creada:\n${out}`);
}));

server.registerTool('list_areas', {
  description: 'Las áreas (columnas) del plan, con cuántas tareas abiertas tiene cada una.',
  inputSchema: {}
}, safe(async () => {
  const { plan } = await readPlan(cfg);
  return text(plan.areas.map((a) => `${a.name} · ${plan.items.filter((i) => i.area === a.id && !i.done).length} abiertas`).join('\n'));
}));

const timing = {
  day: z.string().optional().describe('AAAA-MM-DD, "today", "tomorrow" o "later" (más adelante, sin día)'),
  time: z.string().optional().describe('Hora de inicio HH:MM (24 h). Hace un bloque con hora exacta.'),
  band: z.enum(['am', 'pm', 'ev']).optional().describe('Franja si no hay hora exacta: am mañana, pm tarde, ev noche'),
  duration_minutes: z.number().int().min(15).max(960).optional().describe('Duración, solo con hora exacta (por defecto: la que reserva su área para ese tipo, o 60)')
};

server.registerTool('add_item', {
  description: 'Añade una tarea o bloque al plan. Toda tarea queda con hora: si no la das (o no das día), la ubica el motor con las reglas del usuario y la respuesta dice dónde quedó. Dile al usuario lo que añadiste y cuándo.',
  inputSchema: {
    text: z.string().min(1).describe('Título corto de la tarea'),
    area: z.string().optional().describe('Nombre del área (ver list_areas). Opcional si das "course": entonces es el área de School.'),
    course: z.string().optional().describe('Para un bloque de ESTUDIO de un curso (código, nombre o id; ver school_summary). Va al área de School y, con autostart_item, abre la conversación de ESE curso en su carpeta.'),
    ...timing,
    note: z.string().optional(),
    kind: z.enum(['task', 'meeting']).optional().describe('"meeting" para una reunión (reserva su duración de reunión: 60 min por defecto). Por defecto "task".'),
    source: z.string().optional().describe('De qué conversación o proyecto viene, p. ej. "chat Loginet"')
  }
}, safe(async (a) => {
  const day = resolveDay(a.day) || 'later';
  const at = day === 'later' ? 'any' : atFrom(a);
  const out = await mutatePlan(cfg, (plan) => {
    const course = a.course ? needCourse(plan, a.course) : null;
    const area = course && !a.area ? (plan.areas.find((x) => x.id === Sch.schoolAreaId(plan)) || null) : areaOf(plan, a.area || '');
    if (!area) throw new Error(course && !a.area ? 'No encuentro el área de School en el plan: dime en qué área va el bloque (parámetro area).' : noArea(plan, a.area || ''));
    // Without an explicit duration, a block gets what its area reserves for that kind (meeting 60 min; Loginet task 30 min…).
    const dur = a.duration_minutes || kindDur(getScheduler(plan), area.id, a.kind === 'meeting' ? 'meeting' : 'task') || 60;
    const item = {
      id: uid(), area: area.id, text: a.text.trim(), done: false, day, at,
      ...(course ? { course: course.id } : {}),
      ...(a.kind === 'meeting' ? { kind: 'meeting' } : {}),
      ...(typeof at === 'number' ? { dur } : {}),
      ...(a.note ? { note: a.note } : {}), ...(a.source ? { src: a.source } : {})
    };
    return { plan: { ...plan, items: [...plan.items, item] }, result: lineOf(plan, item) };
  });
  return text(`Añadido:\n${out}`);
}));

// ── Inbox: one-line notes with no day, hour or area yet (captured on the phone). IRIS lists them and places them. ──
const inboxLine = (n, now) => `[${n.id}] ${n.text} · ${ago(n.at, now)}${now - n.at >= STALE_DAYS * 86400000 ? ' · VIEJA (+' + STALE_DAYS + ' d sin clasificar: probablemente no es urgente)' : ''}`;

server.registerTool('list_inbox', {
  description: 'El Inbox de El Boceto: notas e ideas de una línea que el usuario anotó sin día, hora ni área. Cada nota trae su id. Las marcadas VIEJA llevan más de 7 días sin clasificar (probablemente no urgentes): son las que hay que ubicar tú. Para ubicar una usa place_inbox.',
  inputSchema: {}
}, safe(async () => {
  const { plan } = await readPlan(cfg);
  const now = Date.now();
  const all = inboxOf(plan).slice().sort((a, b) => (a.at || 0) - (b.at || 0));
  const old = staleNotes(plan, now).length;
  return text(`INBOX (${all.length}${old ? `, ${old} viejas` : ''})\n${all.map((n) => inboxLine(n, now)).join('\n') || '(vacío)'}\n\nÁreas: ${plan.areas.map((a) => a.name).join(', ')}.`);
}));

server.registerTool('add_inbox', {
  description: 'Anota algo en el Inbox sin decidir cuándo ni en qué área (para ideas o tareas que el usuario te dicta de pasada). Si ya sabes día y área, usa add_item.',
  inputSchema: { text: z.string().min(1).describe('La nota, en una línea') }
}, safe(async ({ text: t }) => {
  const out = await mutatePlan(cfg, (plan) => {
    const next = addInbox(plan, t);
    if (next === plan) throw new Error('La nota está vacía.');
    return { plan: next, result: inboxOf(next).at(-1) };
  });
  return text(`Anotado en el Inbox: [${out.id}] ${out.text}`);
}));

server.registerTool('place_inbox', {
  description: 'Saca una nota del Inbox y la convierte en un bloque normal del plan: elige el área y el día (y opcionalmente hora o franja). Úsala para las notas VIEJAS de list_inbox: elige el área entendiendo el texto y un día con hueco de la semana siguiente (revisa get_range antes). Con urgent=true queda arriba de todo el día. Dile al usuario qué ubicaste y dónde.',
  inputSchema: { id: z.string().describe('Id de la nota (list_inbox)'), area: z.string(), ...timing, urgent: z.boolean().optional().describe('Marca el bloque como urgente (arriba del todo en su día)') }
}, safe(async (a) => {
  const day = resolveDay(a.day);
  if (!day || day === 'later') throw new Error('place_inbox necesita un día concreto (AAAA-MM-DD, today o tomorrow). Si no hay día todavía, deja la nota en el Inbox.');
  const out = await mutatePlan(cfg, (plan) => {
    const note = inboxOf(plan).find((n) => n.id === a.id);
    if (!note) throw new Error(`No hay ninguna nota en el Inbox con id ${a.id}. Usa list_inbox.`);
    const area = areaOf(plan, a.area);
    if (!area) throw new Error(noArea(plan, a.area));
    const at = atFrom(a);
    const dur = typeof at === 'number' ? (a.duration_minutes || kindDur(getScheduler(plan), area.id, 'task') || 60) : undefined;
    const r = placeInbox(plan, a.id, area.id, day, { urgent: !!a.urgent, at, dur });
    const item = r.plan.items.find((i) => i.id === r.itemId);
    return { plan: r.plan, result: lineOf(r.plan, item) };
  });
  return text(`Ubicada:\n${out}`);
}));

// ── School: cursos, fechas de examen/entrega y notas (plan.school). Cada conversación de curso usa esto; la planificación la hace el centro. ──
const noCourse = (plan, ref) => `No existe el curso "${ref}". Cursos: ${Sch.schoolOf(plan).courses.map((c) => c.code || c.name).join(', ') || '(ninguno: el usuario puede cargarlos en la pantalla School, o tú con school_add_course)'}.`;
const needCourse = (plan, ref) => { const c = Sch.courseByRef(plan, ref); if (!c) throw new Error(noCourse(plan, ref)); return c; };
const numTxt = (n) => (n === null || n === undefined ? '—' : String(Math.round(n * 100) / 100).replace('.', ','));
const findGrade = (plan, id) => { for (const c of Sch.schoolOf(plan).courses) { const g = c.grades.find((x) => x.id === id); if (g) return { course: c, grade: g }; } return null; };
const findDeadline = (plan, id) => { for (const c of Sch.schoolOf(plan).courses) { const d = (c.deadlines || []).find((x) => x.id === id); if (d) return { course: c, deadline: d }; } return null; };
const dlLine = (d, days) => `[${d.id}] ${Sch.DEADLINE_KIND_ES[d.kind] || 'Fecha'}: ${d.label} · ${d.date}${d.time ? ` ${d.time}` : ''} (${Sch.daysText(days)})${d.note ? ` · ${d.note}` : ''}`;
const courseTitle = (c) => `${c.name}${c.code ? ` (${c.code})` : ''} · ${Sch.SEMESTER_ES[Sch.semOf(c)]} · ${c.mode || 'sin modo'} · coef ${numTxt(c.coef)}`;
const findPart = (plan, id) => { for (const c of Sch.schoolOf(plan).courses) { const p = (c.parts || []).find((x) => x.id === id); if (p) return { course: c, part: p }; } return null; };

server.registerTool('school_summary', {
  description: 'School: tus cursos con sus fechas (exámenes y entregas, con los días que faltan), notas con su id, promedio y lo que necesitas en lo que falta. Sin "course" da el panorama de todos (lo que usa el centro para planear); con "course" (código, nombre o id) el detalle de uno. Úsala antes de cualquier cambio para ver los ids.',
  inputSchema: { course: z.string().optional().describe('Código de carpeta (26_S1_POO), nombre o id. Vacío = todos.'), semester: z.enum(['S1', 'S2', 'anual']).optional().describe('Solo los cursos de ese semestre') }
}, safe(async ({ course, semester }) => {
  const { plan } = await readPlan(cfg);
  const sch = Sch.schoolOf(plan); const td = today();
  if (!sch.courses.length) return text('SCHOOL\n(no hay cursos todavía: el usuario puede cargarlos con un toque en la pantalla School, o tú con school_add_course)');
  const one = course ? needCourse(plan, course) : null;
  const list = one ? [one] : Sch.byCoef(Sch.coursesOf(plan, semester));
  if (!list.length) return text(`SCHOOL\n(no hay cursos${semester ? ` en ${Sch.SEMESTER_ES[semester]}` : ''})`);
  const body = list.map((c) => {
    const st = Sch.courseStats(c, sch);
    const verdict = st.status === 'none' ? 'sin notas' : st.status === 'closed' ? `nota final ${numTxt(st.final)}` : st.status === 'secured' ? `objetivo ${numTxt(st.target)} asegurado` : st.status === 'impossible' ? `ya no llega a ${numTxt(st.target)}` : `necesita ${numTxt(st.needed)}/${sch.max} en el ${numTxt(st.remaining)}% que falta para ${numTxt(st.target)}`;
    const dls = (c.deadlines || []).map((d) => ({ d, days: Sch.daysUntil(d.date, td) })).sort((a, b) => a.days - b.days).map(({ d, days }) => `    ${dlLine(d, days)}`).join('\n') || '    (sin fechas: pídele al usuario la fecha del examen o la entrega y guárdala con school_set_deadline)';
    const grades = c.grades.map((g) => `    [${g.id}] ${g.label}: ${numTxt(g.score)}/${sch.max} · pesa ${numTxt(g.weight)}%${g.part ? ` · parte ${((c.parts || []).find((x) => x.id === g.part) || {}).label || g.part}` : ''}`).join('\n') || '    (sin notas)';
    const parts = Sch.partsStatus(c).map(({ part: pt, score }) => `    [${pt.id}] ${pt.label}: vale ${numTxt(pt.weight)}% · ${score === null ? 'PENDIENTE (sin nota)' : `nota ${numTxt(score)}/${sch.max}`}`).join('\n') || '    (sin definir: pregúntale al usuario cómo se reparte la nota y guárdalo con school_set_part)';
    return `${courseTitle(c)}\n  Promedio ${numTxt(st.avg)} · ${verdict}\n  Evaluación${(c.parts || []).length ? ` (${Sch.partsTotal(c)}% definido)` : ''}:\n${parts}\n  Fechas:\n${dls}\n  Notas:\n${grades}`;
  }).join('\n\n');
  if (one) return text(`SCHOOL · ${body}`);
  const up = Sch.upcoming(plan, td).map(({ course: c, deadline: d, days }) => `  ${d.date} (${Sch.daysText(days)}) · ${c.code || c.name} · ${Sch.DEADLINE_KIND_ES[d.kind] || 'Fecha'}: ${d.label}`).join('\n') || '  (ninguna fecha cargada)';
  const o = Sch.overall(plan, semester);
  const rk = Sch.risks(plan);
  const warn = [
    ...rk.semesters.map((x) => `  ${Sch.SEMESTER_ES[x.sem]} en ${numTxt(x.avg)}: bajo ${sch.pass} quedaría aplazado`),
    ...rk.courses.map((r) => `  ${r.course.code || r.course.name}: ${r.level === 'ajourne' ? 'APLAZADO (va a recuperación)' : r.level === 'danger' ? `bajo ${numTxt(r.floor)} (aplazaría)` : `bajo ${sch.pass}`}${r.needFloor !== null ? ` · necesita ${numTxt(r.needFloor)} en lo que falta para no quedar aplazado` : ''}`)
  ].join('\n');
  const year = rk.year.avg === null ? '' : `\nAÑO (provisional, ${rk.year.graded}/${rk.year.courses} cursos con nota): ${numTxt(rk.year.avg)}${rk.year.mention ? ` · ${rk.year.mention}` : ''}${warn ? `\nAVISOS\n${warn}` : '\nSin avisos de riesgo.'}`;
  return text(`SCHOOL (hoy ${td}) · escala ${sch.max}, aprobar ${sch.pass} · promedio ${semester ? Sch.SEMESTER_ES[semester] : 'general'} ${numTxt(o.avg)}${year}\n\nPRÓXIMAS FECHAS\n${up}\n\nCURSOS\n${body}`);
}));

server.registerTool('school_add_course', {
  description: 'Crea un curso. code = nombre de su carpeta en el repo de cursos (por ejemplo 26_S1_POO); mode = examen, proyecto o mixto. Si ya existe uno con ese código o nombre, falla.',
  inputSchema: { name: z.string().min(1), code: z.string().optional(), mode: z.enum(['examen', 'proyecto', 'mixto']).optional(), semester: z.enum(['S1', 'S2', 'anual']).optional().describe('Por defecto se lee del código (26_S1_… = S1)'), coef: z.union([z.number(), z.string()]).optional().describe('Peso en el promedio general (por defecto 1)'), target: z.union([z.number(), z.string()]).optional().describe('Nota que quiere sacar (por defecto, la de aprobar)') }
}, safe(async (a) => {
  const out = await mutatePlan(cfg, (plan) => {
    if (a.code && Sch.schoolOf(plan).courses.some((c) => (c.code || '').toLowerCase() === a.code.trim().toLowerCase())) throw new Error(`Ya existe un curso con el código ${a.code}.`);
    if (Sch.schoolOf(plan).courses.some((c) => c.name.toLowerCase() === a.name.trim().toLowerCase())) throw new Error(`Ya existe un curso llamado "${a.name}".`);
    const r = Sch.addCourse(plan, { name: a.name, code: a.code, mode: a.mode, sem: a.semester, coef: a.coef ?? 1, target: a.target });
    if (!r.id) throw new Error('El curso necesita un nombre y un coeficiente mayor que 0.');
    return { plan: r.plan, result: `${a.name.trim()} [${r.id}]${a.code ? ` · ${a.code}` : ''}` };
  });
  return text(`Curso creado: ${out}`);
}));

server.registerTool('school_edit_course', {
  description: 'Cambia el nombre, el código de carpeta, el modo, el coeficiente o la nota objetivo de un curso. target "" quita el objetivo (vuelve a la nota de aprobar).',
  inputSchema: { course: z.string().describe('Código, nombre o id'), name: z.string().optional(), code: z.string().optional(), mode: z.enum(['examen', 'proyecto', 'mixto']).optional(), semester: z.enum(['S1', 'S2', 'anual']).optional(), coef: z.union([z.number(), z.string()]).optional(), target: z.union([z.number(), z.string()]).optional() }
}, safe(async ({ course, semester, ...patch }) => {
  const out = await mutatePlan(cfg, (plan) => {
    const c = needCourse(plan, course);
    return { plan: Sch.editCourse(plan, c.id, { ...patch, ...(semester ? { sem: semester } : {}) }), result: c.name };
  });
  return text(`Curso actualizado: ${out}`);
}));

server.registerTool('school_set_deadline', {
  description: 'Guarda una fecha de un curso: un examen, una entrega u otra. Sin "id" crea una; con "id" (de school_summary) la cambia. Es lo que permite al centro planear las sesiones de estudio hacia atrás. Dile al usuario qué fecha guardaste.',
  inputSchema: { course: z.string().describe('Código, nombre o id del curso'), label: z.string().optional().describe('Por ejemplo "Examen final" o "Entrega MapApp"'), date: z.string().optional().describe('AAAA-MM-DD'), time: z.string().optional().describe('Hora HH:MM (24 h), opcional; "" la quita'), part: z.string().optional().describe('Parte de la evaluación a la que pertenece (id o nombre, ver school_summary), opcional; "" la desvincula'), kind: z.enum(['exam', 'cc', 'delivery', 'other']).optional().describe('exam = examen, cc = control continuo, delivery = entrega o proyecto. Si das part y no kind, se deduce del nombre de la parte.'), note: z.string().optional().describe('Qué entra, duración, documentos permitidos…'), id: z.string().optional().describe('Id de la fecha a cambiar') }
}, safe(async (a) => {
  const out = await mutatePlan(cfg, (plan) => {
    const c = needCourse(plan, a.course);
    if (a.date !== undefined && !Sch.validDay(a.date)) throw new Error(`La fecha "${a.date}" no es válida: usa AAAA-MM-DD.`);
    if (a.time !== undefined && a.time !== '' && !Sch.validTime(a.time)) throw new Error(`La hora "${a.time}" no es válida: usa HH:MM (24 h).`);
    let partId = a.part;
    if (a.part) {
      const pt = (c.parts || []).find((x) => x.id === a.part || x.label.toLowerCase() === a.part.trim().toLowerCase());
      if (!pt) throw new Error(`No existe la parte "${a.part}" en ${c.name}. Partes: ${(c.parts || []).map((x) => x.label).join(', ') || '(ninguna: defínelas con school_set_part)'}.`);
      partId = pt.id;
    }
    if (a.id) {
      const f = findDeadline(plan, a.id);
      if (!f) throw new Error(`No hay ninguna fecha con id ${a.id}. Usa school_summary.`);
      const next = Sch.editDeadline(plan, f.course.id, a.id, { label: a.label, date: a.date, kind: a.kind, note: a.note, time: a.time, part: partId });
      const d = findDeadline(next, a.id).deadline;
      return { plan: next, result: `Fecha actualizada: ${f.course.code || f.course.name} · ${dlLine(d, Sch.daysUntil(d.date, today()))}` };
    }
    if (!a.label || !a.date) throw new Error('Para crear una fecha hacen falta label y date (AAAA-MM-DD).');
    const part = partId ? (c.parts || []).find((x) => x.id === partId) : null;
    const r = Sch.addDeadline(plan, c.id, { label: a.label, date: a.date, time: a.time, part: partId, kind: a.kind || (part ? Sch.kindForPart(part.label) : 'exam'), note: a.note });
    if (!r.id) throw new Error('No se pudo guardar la fecha: revisa el nombre y el formato AAAA-MM-DD.');
    const d = findDeadline(r.plan, r.id).deadline;
    return { plan: r.plan, result: `Fecha guardada: ${c.code || c.name} · ${dlLine(d, Sch.daysUntil(d.date, today()))}` };
  });
  return text(out);
}));

server.registerTool('school_delete_deadline', {
  description: 'Borra una fecha de un curso. Confirma con el usuario antes.',
  inputSchema: { id: z.string() }
}, safe(async ({ id }) => {
  const out = await mutatePlan(cfg, (plan) => {
    const f = findDeadline(plan, id);
    if (!f) throw new Error(`No hay ninguna fecha con id ${id}. Usa school_summary.`);
    return { plan: Sch.deleteDeadline(plan, f.course.id, id), result: `${f.course.code || f.course.name} · ${f.deadline.label} (${f.deadline.date})` };
  });
  return text(`Fecha borrada: ${out}`);
}));

server.registerTool('school_set_part', {
  description: 'Define una parte de la evaluación de un curso (por ejemplo "Examen final" 60 %, "Proyecto" 40 %): el reparto de la nota final, antes de que haya notas. Sin "id" crea una; con "id" (de school_summary) la cambia. Las notas se apuntan luego contra una parte con school_add_grade. Pregunta al usuario el reparto: nunca lo inventes.',
  inputSchema: { course: z.string(), label: z.string().optional(), weight: z.union([z.number(), z.string()]).optional().describe('% de la nota final del curso (1-100)'), id: z.string().optional() }
}, safe(async (a) => {
  const out = await mutatePlan(cfg, (plan) => {
    const c = needCourse(plan, a.course);
    if (a.id) {
      const f = findPart(plan, a.id);
      if (!f) throw new Error(`No hay ninguna parte con id ${a.id}. Usa school_summary.`);
      const next = Sch.editPart(plan, f.course.id, a.id, { label: a.label, weight: a.weight });
      const p = findPart(next, a.id).part;
      return { plan: next, result: `Parte actualizada: ${f.course.code || f.course.name} · ${p.label} vale ${numTxt(p.weight)}% (el curso tiene ${Sch.partsTotal(Sch.courseByRef(next, f.course.id))}% definido)` };
    }
    if (!a.label || a.weight === undefined) throw new Error('Para crear una parte hacen falta label y weight (% del curso).');
    const r = Sch.addPart(plan, c.id, { label: a.label, weight: a.weight });
    if (!r.id) throw new Error('No se pudo guardar la parte: el porcentaje va entre 1 y 100 y hace falta un nombre.');
    const total = Sch.partsTotal(Sch.courseByRef(r.plan, c.id));
    return { plan: r.plan, result: `Parte guardada: ${c.code || c.name} · ${a.label.trim()} vale ${numTxt(Sch.parseCoef(a.weight))}% (el curso tiene ${total}% definido${total !== 100 ? ', no 100%' : ''})` };
  });
  return text(out);
}));

server.registerTool('school_delete_part', {
  description: 'Borra una parte de la evaluación. Sus notas se quedan sueltas, no se borran. Confirma con el usuario antes.',
  inputSchema: { id: z.string() }
}, safe(async ({ id }) => {
  const out = await mutatePlan(cfg, (plan) => {
    const f = findPart(plan, id);
    if (!f) throw new Error(`No hay ninguna parte con id ${id}. Usa school_summary.`);
    return { plan: Sch.deletePart(plan, f.course.id, id), result: `${f.course.code || f.course.name} · ${f.part.label}` };
  });
  return text(`Parte borrada: ${out}`);
}));

server.registerTool('school_add_grade', {
  description: 'Apunta una nota de un curso: nombre del trabajo o examen, nota (sobre la escala del usuario, normalmente 20) y su peso en % de la nota final del curso. Devuelve lo que necesita en lo que falta. Nunca inventes una nota: pregúntala.',
  inputSchema: { course: z.string(), label: z.string().min(1), score: z.union([z.number(), z.string()]), weight: z.union([z.number(), z.string()]).optional().describe('Peso en % del curso (1-100). Opcional si das la parte: toma el de la parte.'), part: z.string().optional().describe('Id o nombre de la parte de la evaluación (ver school_summary)') }
}, safe(async (a) => {
  const out = await mutatePlan(cfg, (plan) => {
    const c = needCourse(plan, a.course);
    const pt = a.part ? (c.parts || []).find((x) => x.id === a.part || x.label.toLowerCase() === a.part.trim().toLowerCase()) : null;
    if (a.part && !pt) throw new Error(`No existe la parte "${a.part}" en ${c.name}. Partes: ${(c.parts || []).map((x) => x.label).join(', ') || '(ninguna: defínelas con school_set_part)'}.`);
    const r = Sch.addGrade(plan, c.id, { label: a.label, score: a.score, weight: a.weight, part: pt && pt.id });
    if (!r.id) throw new Error(`No se pudo apuntar la nota: la nota va entre 0 y ${Sch.schoolOf(plan).max}, el peso entre 1 y 100 (o una parte que lo defina), y hace falta un nombre.`);
    const c2 = Sch.courseByRef(r.plan, c.id); const st = Sch.courseStats(c2, Sch.schoolOf(r.plan));
    const w = st.status === 'open' ? ` Necesita ${numTxt(st.needed)} en el ${numTxt(st.remaining)}% que falta para ${numTxt(st.target)}.` : st.status === 'closed' ? ` Curso cerrado: nota final ${numTxt(st.final)}.` : '';
    return { plan: r.plan, result: `[${r.id}] ${a.label.trim()} en ${c.name}. Promedio ahora ${numTxt(st.avg)}.${w}${st.over ? ' OJO: los pesos suman más de 100%.' : ''}` };
  });
  return text(`Nota apuntada: ${out}`);
}));

server.registerTool('school_edit_grade', {
  description: 'Corrige una nota (nombre, nota o peso) por su id (de school_summary).',
  inputSchema: { id: z.string(), label: z.string().optional(), score: z.union([z.number(), z.string()]).optional(), weight: z.union([z.number(), z.string()]).optional() }
}, safe(async ({ id, ...patch }) => {
  const out = await mutatePlan(cfg, (plan) => {
    const f = findGrade(plan, id);
    if (!f) throw new Error(`No hay ninguna nota con id ${id}. Usa school_summary.`);
    const next = Sch.editGrade(plan, f.course.id, id, patch);
    const g = findGrade(next, id).grade;
    return { plan: next, result: `${f.course.name} · ${g.label}: ${numTxt(g.score)}/${Sch.schoolOf(next).max}, pesa ${numTxt(g.weight)}%` };
  });
  return text(`Nota actualizada: ${out}`);
}));

server.registerTool('school_delete_grade', {
  description: 'Borra una nota. Confirma con el usuario antes.',
  inputSchema: { id: z.string() }
}, safe(async ({ id }) => {
  const out = await mutatePlan(cfg, (plan) => {
    const f = findGrade(plan, id);
    if (!f) throw new Error(`No hay ninguna nota con id ${id}. Usa school_summary.`);
    return { plan: Sch.deleteGrade(plan, f.course.id, id), result: `${f.course.name} · ${f.grade.label}` };
  });
  return text(`Nota borrada: ${out}`);
}));

// ── Finanzas: gastos, ingresos, deseos y cambios (plan.finance). IRIS lee y escribe lo mismo que la pantalla Finanzas del celular. ──
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const monthArg = (m) => { if (!m) return Fin.monthKey(new Date()); if (!MONTH_RE.test(m)) throw new Error('El mes tiene que ser AAAA-MM, por ejemplo 2026-11.'); return m; };
const eurTxt = (n) => `${(Math.round(n * 100) / 100).toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`;
const noCat = (plan, ref) => `No existe la categoría "${ref}". Categorías: ${Fin.financeOf(plan).cats.map((c) => c.name).join(', ') || '(ninguna: crea una con finance_add_category)'}.`;
const finMonth = z.string().optional().describe('Mes AAAA-MM; por defecto el mes actual');

server.registerTool('finance_summary', {
  description: 'Finanzas de un mes: ingresos (convertidos a euros), gastos por categoría con el id de cada línea, cuánto queda, y la lista de deseos con lo que alcanza este mes. Úsala antes de cualquier cambio para ver los ids.',
  inputSchema: { month: finMonth }
}, safe(async ({ month }) => {
  const { plan } = await readPlan(cfg);
  const key = monthArg(month);
  const f = Fin.financeOf(plan), m = Fin.monthOf(plan, key), t = Fin.totals(plan, key);
  if (!f.cats.length && !m.incomes.length) return text(`FINANZAS ${Fin.monthLabel(key)}\n(no hay nada todavía: el usuario puede empezar en la pantalla Finanzas, o tú con finance_add_category y finance_add_expense)`);
  const inc = m.incomes.map((i) => `  [${i.id}] ${i.name}: ${i.cur === 'EUR' ? eurTxt(i.amount) : `${i.amount} ${i.cur} (cambio ${Fin.rateFor(plan, i)}) = ${eurTxt(Fin.incomeEur(plan, i))}`}`).join('\n') || '  (sin ingresos este mes)';
  const cats = t.byCat.map((c) => `  ${c.cat.name}${c.cat.kind === 'saving' ? ' (ahorro)' : ''} · ${eurTxt(c.total)}\n${c.items.map((i) => `    [${i.id}] ${i.label}: ${eurTxt(i.amount)}${i.note ? ` · ${i.note}` : ''}`).join('\n') || '    (sin líneas)'}`).join('\n') || '  (sin categorías)';
  const wish = Fin.wishFit(plan, key).map((w, i) => `  ${i + 1}. [${w.wish.id}] ${w.wish.name}: ${eurTxt(w.wish.price)} · ${w.ok ? 'alcanza' : `falta ${eurTxt(w.missing)}`}`).join('\n') || '  (vacía)';
  return text(`FINANZAS ${Fin.monthLabel(key)}\nIngresos ${eurTxt(t.income)} · Gastos ${eurTxt(t.spend)} (de ellos ahorro ${eurTxt(t.saving)}) · Queda ${eurTxt(t.left)}\nCambio USD→EUR: ${f.rates.USD || '(sin definir: se usa 1)'}\n\nINGRESOS\n${inc}\n\nGASTOS\n${cats}\n\nDESEOS (en orden de prioridad)\n${wish}\n\nCOMPRADOS\n${Fin.boughtSummary(plan).list.map((w) => `  [${w.id}] ${w.name}: ${eurTxt(w.bought.price)} el ${w.bought.date}`).join('\n') || '  (nada todavía)'}\n\nAHORRO TOTAL ${eurTxt(Sav.savingsTotal(plan))}${Sav.savingsTarget(plan) ? ` de una meta de ${eurTxt(Sav.savingsTarget(plan))}` : ''}`);
}));

server.registerTool('finance_add_category', {
  description: 'Crea una categoría de gastos (por ejemplo "Salud"). kind "saving" para ahorro. icon: uno de ' + Fin.FINANCE_ICONS.join(', ') + '.',
  inputSchema: { name: z.string().min(1), icon: z.string().optional(), kind: z.enum(['expense', 'saving']).optional() }
}, safe(async (a) => {
  const out = await mutatePlan(cfg, (plan) => {
    if (Fin.catByRef(plan, a.name)) throw new Error(`Ya existe la categoría "${a.name}".`);
    const r = Fin.addCategory(plan, { name: a.name, icon: a.icon && Fin.FINANCE_ICONS.includes(a.icon) ? a.icon : 'wallet', kind: a.kind });
    if (!r.id) throw new Error('La categoría necesita un nombre.');
    return { plan: r.plan, result: `${a.name.trim()} [${r.id}]` };
  });
  return text(`Categoría creada: ${out}`);
}));

server.registerTool('finance_add_expense', {
  description: 'Anota un gasto (una línea) en una categoría de un mes. Importe en euros; un descuento o ayuda va en negativo. Si la categoría no existe, el error lista las que hay. Dile al usuario qué anotaste.',
  inputSchema: { label: z.string().min(1).describe('Nombre de la línea, por ejemplo "Train"'), amount: z.union([z.number(), z.string()]).describe('Importe en euros'), category: z.string(), month: finMonth, note: z.string().optional(), day: z.number().int().min(1).max(31).optional().describe('Día del mes en que se paga') }
}, safe(async (a) => {
  const key = monthArg(a.month);
  const out = await mutatePlan(cfg, (plan) => {
    const cat = Fin.catByRef(plan, a.category);
    if (!cat) throw new Error(noCat(plan, a.category));
    if (Number.isNaN(Fin.parseAmount(a.amount))) throw new Error(`"${a.amount}" no es un importe válido.`);
    const r = Fin.addItem(plan, key, { cat: cat.id, label: a.label, amount: a.amount, note: a.note, day: a.day });
    if (!r.id) throw new Error('No se pudo anotar el gasto: revisa el nombre y el importe.');
    return { plan: r.plan, result: `[${r.id}] ${a.label.trim()}: ${eurTxt(Fin.parseAmount(a.amount))} en ${cat.name}, ${Fin.monthLabel(key)}` };
  });
  return text(`Gasto anotado: ${out}`);
}));

server.registerTool('finance_edit_expense', {
  description: 'Cambia una línea de gastos por su id (de finance_summary): nombre, importe, categoría o nota.',
  inputSchema: { id: z.string(), label: z.string().optional(), amount: z.union([z.number(), z.string()]).optional(), category: z.string().optional(), note: z.string().optional(), day: z.number().int().min(1).max(31).optional() }
}, safe(async (a) => {
  const out = await mutatePlan(cfg, (plan) => {
    const found = Fin.findItem(plan, a.id);
    if (!found) throw new Error(`No hay ninguna línea con id ${a.id}. Usa finance_summary.`);
    const patch = {};
    if (a.label !== undefined) patch.label = a.label;
    if (a.amount !== undefined) { if (Number.isNaN(Fin.parseAmount(a.amount))) throw new Error(`"${a.amount}" no es un importe válido.`); patch.amount = a.amount; }
    if (a.note !== undefined) patch.note = a.note;
    if (a.day !== undefined) patch.day = a.day;
    if (a.category !== undefined) { const cat = Fin.catByRef(plan, a.category); if (!cat) throw new Error(noCat(plan, a.category)); patch.cat = cat.id; }
    const next = Fin.editItem(plan, found.key, a.id, patch);
    const now = Fin.findItem(next, a.id).item;
    return { plan: next, result: `[${now.id}] ${now.label}: ${eurTxt(now.amount)}` };
  });
  return text(`Línea actualizada: ${out}`);
}));

server.registerTool('finance_delete_expense', {
  description: 'Borra una línea de gastos por su id. Pide confirmación al usuario antes: no se puede deshacer.',
  inputSchema: { id: z.string() }
}, safe(async ({ id }) => {
  const out = await mutatePlan(cfg, (plan) => {
    const found = Fin.findItem(plan, id);
    if (!found) throw new Error(`No hay ninguna línea con id ${id}. Usa finance_summary.`);
    return { plan: Fin.deleteItem(plan, found.key, id), result: `${found.item.label} (${eurTxt(found.item.amount)}, ${Fin.monthLabel(found.key)})` };
  });
  return text(`Borrada: ${out}`);
}));

server.registerTool('finance_add_income', {
  description: 'Anota un ingreso de un mes. currency EUR o USD; si es USD se convierte con el cambio general (finance_set_rate) o con "rate" solo para esta fuente.',
  inputSchema: { name: z.string().min(1), amount: z.union([z.number(), z.string()]), currency: z.enum(['EUR', 'USD']).optional(), rate: z.union([z.number(), z.string()]).optional(), month: finMonth }
}, safe(async (a) => {
  const key = monthArg(a.month);
  const out = await mutatePlan(cfg, (plan) => {
    const r = Fin.addIncome(plan, key, { name: a.name, amount: a.amount, cur: a.currency || 'EUR', rate: a.rate });
    if (!r.id) throw new Error('No se pudo anotar el ingreso: revisa el nombre, el importe y el cambio.');
    const inc = Fin.monthOf(r.plan, key).incomes.find((i) => i.id === r.id);
    return { plan: r.plan, result: `[${r.id}] ${inc.name}: ${inc.amount} ${inc.cur} = ${eurTxt(Fin.incomeEur(r.plan, inc))}, ${Fin.monthLabel(key)}` };
  });
  return text(`Ingreso anotado: ${out}`);
}));

server.registerTool('finance_edit_income', {
  description: 'Cambia un ingreso por su id: nombre, importe, moneda o cambio propio.',
  inputSchema: { id: z.string(), name: z.string().optional(), amount: z.union([z.number(), z.string()]).optional(), currency: z.enum(['EUR', 'USD']).optional(), rate: z.union([z.number(), z.string()]).optional() }
}, safe(async (a) => {
  const out = await mutatePlan(cfg, (plan) => {
    const found = Fin.findIncome(plan, a.id);
    if (!found) throw new Error(`No hay ningún ingreso con id ${a.id}. Usa finance_summary.`);
    const patch = {};
    if (a.name !== undefined) patch.name = a.name; if (a.amount !== undefined) patch.amount = a.amount; if (a.currency !== undefined) patch.cur = a.currency; if (a.rate !== undefined) patch.rate = a.rate;
    const next = Fin.editIncome(plan, found.key, a.id, patch);
    if (next === plan) throw new Error('El cambio no es válido: revisa nombre, importe, moneda y cambio.');
    const inc = Fin.findIncome(next, a.id).item;
    return { plan: next, result: `[${inc.id}] ${inc.name}: ${inc.amount} ${inc.cur} = ${eurTxt(Fin.incomeEur(next, inc))}` };
  });
  return text(`Ingreso actualizado: ${out}`);
}));

server.registerTool('finance_delete_income', {
  description: 'Borra un ingreso por su id. Pide confirmación al usuario antes.',
  inputSchema: { id: z.string() }
}, safe(async ({ id }) => {
  const out = await mutatePlan(cfg, (plan) => {
    const found = Fin.findIncome(plan, id);
    if (!found) throw new Error(`No hay ningún ingreso con id ${id}. Usa finance_summary.`);
    return { plan: Fin.deleteIncome(plan, found.key, id), result: `${found.item.name} (${Fin.monthLabel(found.key)})` };
  });
  return text(`Borrado: ${out}`);
}));

server.registerTool('finance_set_rate', {
  description: 'Fija el cambio general de dólares a euros (cuántos euros vale 1 USD, por ejemplo 0.86). Lo usan los ingresos en USD que no traen su propio cambio.',
  inputSchema: { rate: z.union([z.number(), z.string()]) }
}, safe(async ({ rate }) => {
  await mutatePlan(cfg, (plan) => {
    const next = Fin.setRate(plan, 'USD', rate);
    if (next === plan) throw new Error('El cambio tiene que ser un número mayor que cero.');
    return { plan: next, result: null };
  });
  return text(`Cambio USD→EUR fijado en ${Fin.parseAmount(rate)}.`);
}));

server.registerTool('finance_add_wish', {
  description: 'Añade algo a la lista de deseos (al final: la última prioridad). Precio en euros.',
  inputSchema: { name: z.string().min(1), price: z.union([z.number(), z.string()]), icon: z.string().optional() }
}, safe(async (a) => {
  const out = await mutatePlan(cfg, (plan) => {
    const r = Fin.addWish(plan, { name: a.name, price: a.price, icon: a.icon && Fin.FINANCE_ICONS.includes(a.icon) ? a.icon : 'gift' });
    if (!r.id) throw new Error('No se pudo añadir: revisa el nombre y el precio.');
    return { plan: r.plan, result: `[${r.id}] ${a.name.trim()}: ${eurTxt(Fin.parseAmount(a.price))}` };
  });
  return text(`Deseo añadido: ${out}`);
}));

server.registerTool('finance_edit_wish', {
  description: 'Cambia un deseo por su id: nombre o precio. Para cambiar la prioridad usa move: "up" o "down".',
  inputSchema: { id: z.string(), name: z.string().optional(), price: z.union([z.number(), z.string()]).optional(), move: z.enum(['up', 'down']).optional() }
}, safe(async (a) => {
  const out = await mutatePlan(cfg, (plan) => {
    if (!Fin.financeOf(plan).wish.some((w) => w.id === a.id)) throw new Error(`No hay ningún deseo con id ${a.id}. Usa finance_summary.`);
    let next = plan;
    const patch = {};
    if (a.name !== undefined) patch.name = a.name; if (a.price !== undefined) patch.price = a.price;
    if (Object.keys(patch).length) { next = Fin.editWish(next, a.id, patch); if (next === plan) throw new Error('El nombre o el precio no son válidos.'); }
    if (a.move) next = Fin.moveWish(next, a.id, a.move === 'up' ? -1 : 1);
    const w = Fin.financeOf(next).wish.find((x) => x.id === a.id);
    return { plan: next, result: `[${w.id}] ${w.name}: ${eurTxt(w.price)}` };
  });
  return text(`Deseo actualizado: ${out}`);
}));

server.registerTool('finance_delete_wish', {
  description: 'Quita un deseo de la lista por su id. Pide confirmación al usuario antes.',
  inputSchema: { id: z.string() }
}, safe(async ({ id }) => {
  const out = await mutatePlan(cfg, (plan) => {
    const w = Fin.financeOf(plan).wish.find((x) => x.id === id);
    if (!w) throw new Error(`No hay ningún deseo con id ${id}. Usa finance_summary.`);
    return { plan: Fin.deleteWish(plan, id), result: w.name };
  });
  return text(`Quitado de la lista: ${out}`);
}));

server.registerTool('finance_add_saving', {
  description: 'Anota un movimiento de ahorro (importe positivo = se guardó, negativo = se sacó). Dile al usuario qué anotaste y cuánto queda en total.',
  inputSchema: { amount: z.union([z.number(), z.string()]), date: z.string().optional().describe('AAAA-MM-DD; por defecto hoy'), note: z.string().optional() }
}, safe(async (a) => {
  const d = new Date();
  const date = a.date || `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const out = await mutatePlan(cfg, (plan) => {
    const r = Sav.addSaving(plan, { amount: a.amount, date, note: a.note });
    if (!r.id) throw new Error('No se pudo anotar: revisa el importe y la fecha.');
    return { plan: r.plan, result: Sav.savingsTotal(r.plan) };
  });
  return text(`Ahorro anotado. Total: ${eurTxt(out)}`);
}));

server.registerTool('finance_buy_wish', {
  description: 'Marca un deseo como comprado (id de finance_summary). También lo anota como gasto de ese mes en la categoría Compras. price: lo que se pagó de verdad, si fue distinto.',
  inputSchema: { id: z.string(), price: z.union([z.number(), z.string()]).optional(), date: z.string().optional().describe('AAAA-MM-DD; por defecto hoy') }
}, safe(async (a) => {
  const d = new Date();
  const date = a.date || `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const out = await mutatePlan(cfg, (plan) => {
    const next = Fin.buyWish(plan, a.id, { date, price: a.price });
    if (next === plan) throw new Error(`No se pudo: revisa el id (${a.id}), el precio y la fecha.`);
    const w = Fin.financeOf(next).wish.find((x) => x.id === a.id);
    return { plan: next, result: `${w.name}: ${eurTxt(w.bought.price)} el ${w.bought.date}` };
  });
  return text(`Comprado. ${out}`);
}));

server.registerTool('finance_copy_month', {
  description: 'Empieza un mes copiando las líneas e ingresos del último mes que tiene datos (mismos importes, para cambiar solo lo que difiera). No hace nada si el mes ya tiene datos.',
  inputSchema: { month: finMonth }
}, safe(async ({ month }) => {
  const key = monthArg(month);
  const out = await mutatePlan(cfg, (plan) => {
    const from = Fin.prevMonthWithData(plan, key);
    if (!from) throw new Error('No hay ningún mes anterior con datos para copiar.');
    const next = Fin.copyMonth(plan, from, key);
    if (next === plan) throw new Error(`${Fin.monthLabel(key)} ya tiene datos: no copio encima.`);
    return { plan: next, result: `${Fin.monthLabel(from)} → ${Fin.monthLabel(key)}` };
  });
  return text(`Mes copiado: ${out}`);
}));

server.registerTool('move_item', {
  description: 'Cambia el día / hora / franja (y opcionalmente el área) de una tarea. Para pasarla a "Más adelante" usa day "later".',
  inputSchema: { id: z.string(), ...timing, area: z.string().optional() }
}, safe(async (a) => {
  const day = resolveDay(a.day);
  if (!day) throw new Error('Falta day.');
  const out = await mutatePlan(cfg, (plan) => {
    const it = plan.items.find((i) => i.id === a.id);
    if (!it) throw new Error(`No hay ninguna tarea con id ${a.id}.`);
    if (it.lock) throw new Error(`“${it.text}” tiene candado: tiene que hacerse donde está. Si el usuario quiere moverla, quítale el candado primero con lock_item (locked=false).`);
    const area = a.area ? areaOf(plan, a.area) : null;
    if (a.area && !area) throw new Error(noArea(plan, a.area));
    let next = placeAreaItem(plan, a.id, { day, at: day === 'later' ? 'any' : atFrom(a), area: area && area.id });
    if (typeof atFrom(a) === 'number' && a.duration_minutes && day !== 'later') {
      next = { ...next, items: next.items.map((i) => (i.id === a.id ? { ...i, dur: a.duration_minutes } : i)) };
    }
    const moved = next.items.find((i) => i.id === a.id);
    // The area that owns the block is told, so its conversation is not surprised later.
    const told = addNotes(next, [{ area: moved.area, kind: 'change', from: 'hub', item: moved.id, text: `“${moved.text}” se movió de ${whenText(it.day, it.at)} a ${whenText(moved.day, moved.at)}.${area && area.id !== it.area ? ' Cambió de área.' : ''}` }]);
    return { plan: told, result: lineOf(told, moved) };
  });
  return text(`Movido:\n${out}`);
}));

server.registerTool('lock_item', {
  description: 'Pone o quita el candado de una tarea. Con candado la tarea tiene que hacerse exactamente en su día y hora: ni el usuario arrastrándola, ni el motor de reagendamiento, ni move_item la mueven. Solo tiene sentido con día fijo (no "Más adelante").',
  inputSchema: { id: z.string(), locked: z.boolean().optional().describe('true (por defecto) pone el candado, false lo quita') }
}, safe(async ({ id, locked = true }) => {
  const out = await mutatePlan(cfg, (plan) => {
    const it = plan.items.find((i) => i.id === id);
    if (!it) throw new Error(`No hay ninguna tarea con id ${id}.`);
    if (locked && !dated(it)) throw new Error('Solo se puede poner candado a algo con día fijo; esta está en "Más adelante".');
    const { lock: _l, ...rest } = it;
    const upd = locked ? { ...rest, lock: true } : rest;
    const next = addNotes({ ...plan, items: plan.items.map((i) => (i.id === id ? upd : i)) }, [{ area: it.area, kind: 'change', from: 'hub', item: id, text: locked ? `“${it.text}” (${whenText(it.day, it.at)}) ahora tiene candado: tiene que hacerse justo ahí.` : `“${it.text}” ya no tiene candado: se puede mover.` }]);
    return { plan: next, result: lineOf(next, upd) };
  });
  return text(`${locked ? 'Candado puesto' : 'Candado quitado'}:\n${out}`);
}));

server.registerTool('complete_item', {
  description: 'Marca una tarea como hecha (o deshecha con done=false).',
  inputSchema: { id: z.string(), done: z.boolean().optional() }
}, safe(async ({ id, done = true }) => {
  const out = await mutatePlan(cfg, (plan) => {
    const it = plan.items.find((i) => i.id === id);
    if (!it) throw new Error(`No hay ninguna tarea con id ${id}.`);
    const next = { ...plan, items: plan.items.map((i) => (i.id === id ? { ...i, done } : i)) };
    return { plan: next, result: lineOf(next, { ...it, done }) };
  });
  return text(`Actualizado:\n${out}`);
}));

server.registerTool('edit_item', {
  description: 'Cambia el título o la nota de una tarea, o la liga a una materia de School (course = código, nombre o id; "" la desliga). Las tareas de School deben ir ligadas a su materia.',
  inputSchema: { id: z.string(), text: z.string().optional(), note: z.string().optional(), course: z.string().optional().describe('Materia de School (ver school_summary); "" para quitarla') }
}, safe(async ({ id, text: title, note, course }) => {
  const out = await mutatePlan(cfg, (plan) => {
    const it = plan.items.find((i) => i.id === id);
    if (!it) throw new Error(`No hay ninguna tarea con id ${id}.`);
    let base = plan;
    if (course !== undefined) { const cr = course === '' ? null : needCourse(plan, course); base = Sch.setTaskCourse(plan, id, cr ? cr.id : ''); }
    const cur = base.items.find((i) => i.id === id);
    const upd = { ...cur, ...(title ? { text: title.trim() } : {}), ...(note !== undefined ? { note } : {}) };
    return { plan: { ...base, items: base.items.map((i) => (i.id === id ? upd : i)) }, result: lineOf(base, upd) };
  });
  return text(`Actualizado:\n${out}`);
}));

server.registerTool('delete_item', {
  description: 'Borra una tarea del plan. Solo si el usuario lo ha pedido; si dudas, márcala como hecha o muévela.',
  inputSchema: { id: z.string() }
}, safe(async ({ id }) => {
  const out = await mutatePlan(cfg, (plan) => {
    const it = plan.items.find((i) => i.id === id);
    if (!it) throw new Error(`No hay ninguna tarea con id ${id}.`);
    const next = addNotes({ ...plan, items: plan.items.filter((i) => i.id !== id) }, [{ area: it.area, kind: 'change', from: 'hub', text: `“${it.text}” (${whenText(it.day, it.at)}) se borró del plan.` }]);
    return { plan: next, result: lineOf(plan, it) };
  });
  return text(`Borrado:\n${out}`);
}));

server.registerTool('import_content_plan', {
  description: 'Importa o actualiza un plan de contenido (formato "boceto-content-plan": Reels, Stories, Posts con fechas). Es idempotente: lo ya existente y las ediciones del usuario se respetan.',
  inputSchema: { plan: z.record(z.any()).describe('El JSON del plan de contenido') }
}, safe(async ({ plan: content }) => {
  const error = validateContentPlan(content);
  if (error) throw new Error(error);
  const out = await mutatePlan(cfg, (plan) => {
    const r = importContentPlan(plan, content);
    return { plan: r.plan, result: `${r.added} bloques nuevos, ${r.moved} movidos, ${r.total} en el archivo (área ${content.area}).` };
  });
  return text(`Plan de contenido importado: ${out}`);
}));

// ---- Scheduler: the same engine as the app's Motor tab ----
const propose = (plan) => {
  const t = today();
  const inp = buildEngineInput(plan, t);
  return { t, inp, res: runEngine(inp.cfg, inp.tasks, { today: t, nowMin: nowMinutes(), blocks: inp.blocks }) };
};
const span = (res, c, dur) => `${res.G.days[c.d]} ${hhmm(c.start)}–${hhmm(c.start + dur)}`;
const areaName = (plan, id) => (plan.areas.find((a) => a.id === id) || {}).name || '?';

server.registerTool('get_overdue_proposals', {
  description: 'Lo atrasado (días pasados sin hacer) con la propuesta del motor de planificación de El Boceto: nuevo hueco, motivo y alternativas. Úsalo antes de resolver con resolve_overdue.',
  inputSchema: {}
}, safe(async () => {
  const { plan } = await readPlan(cfg);
  const { t, res } = propose(plan);
  const od = overdueItems(plan, t);
  if (!od.length) return text(`Hoy es ${t}. Nada atrasado.`);
  const lines = od.map((it) => {
    const pl = res.placed.find((p) => p.task.id === it.id);
    const nr = res.unplaced.find((p) => p.task.id === it.id);
    const head = `${it.text} · ${areaName(plan, it.area)} · era ${when(it)} (hace ${daysBetween(it.day, t)} d) · id ${it.id}`;
    if (pl) {
      const why = whyPlaced(pl.choice.parts);
      return `${head}\n   propuesta: ${span(res, pl.choice, pl.task.dur)}${why ? ` (por ${why})` : ''}\n   alternativas: ${pl.alts.map((a) => span(res, a, pl.task.dur)).join(' | ') || '(ninguna)'}`;
    }
    if (it.lock) return `${head}\n   CON CANDADO: no se mueve sola. Pregunta al usuario: quitar el candado (lock_item locked=false) y volver a proponer, later, done o skip.`;
    return `${head}\n   sin hueco: ${nr ? nr.reason : 'no entra en la propuesta'} Opciones: later, done o move a mano.`;
  });
  return text(`Hoy es ${t}. ATRASADO (${od.length})\n${lines.join('\n')}`);
}));

server.registerTool('resolve_overdue', {
  description: 'Resuelve una tarea atrasada: "accept" aplica la propuesta actual del motor, "move" la lleva a un día y hora concretos, "done" la marca hecha, "later" la pasa a Más adelante, "skip" la deja como está (queda registrado). Confirma con el usuario antes de mover cosas en bloque.',
  inputSchema: {
    id: z.string(),
    action: z.enum(['accept', 'move', 'done', 'later', 'skip']),
    day: z.string().optional().describe('Solo con move: AAAA-MM-DD'),
    time: z.string().optional().describe('Solo con move: HH:MM')
  }
}, safe(async ({ id, action, day, time }) => {
  const out = await mutatePlan(cfg, (plan) => {
    const it = plan.items.find((i) => i.id === id);
    if (!it) throw new Error(`No hay ninguna tarea con id ${id}.`);
    const t = today();
    if (it.lock && (action === 'accept' || action === 'move')) throw new Error(`“${it.text}” tiene candado: no se mueve. Si el usuario quiere moverla, quítalo primero con lock_item (locked=false).`);
    let opts;
    if (action === 'accept') {
      const { res } = propose(plan);
      const pl = res.placed.find((p) => p.task.id === id);
      if (!pl) throw new Error('El motor no tiene propuesta para esta tarea (no hay hueco, o no está atrasada). Usa move, later, done o skip.');
      opts = { action: 'move', via: 'accept', target: { day: res.G.days[pl.choice.d], at: pl.choice.start, dur: pl.task.dur } };
    } else if (action === 'move') {
      const d = resolveDay(day);
      if (!d || d === 'later') throw new Error('Con move hace falta day (AAAA-MM-DD).');
      const at = parseTime(time);
      opts = { action: 'move', via: 'manual', target: { day: d, at, dur: it.dur || 60 } };
    } else opts = { action };
    const r = resolveItem(plan, id, { ...opts, today: t, by: 'claude' });
    const moved = r.plan.items.find((i) => i.id === id);
    const told = action === 'accept' || action === 'move' || action === 'later'
      ? addNotes(r.plan, [{ area: it.area, kind: 'change', from: 'hub', item: id, text: `“${it.text}” (era ${whenText(it.day, it.at)}) ${action === 'later' ? 'pasó a Más adelante' : `se reagendó a ${whenText(moved.day, moved.at)}`}.` }])
      : r.plan;
    return { plan: told, result: lineOf(told, moved) };
  });
  return text(`Hecho (${action}):\n${out}`);
}));

// ---------------- IRIS: inbox between the planner and one conversation per area ----------------
const areaArg = z.string().describe('Nombre del área (ver list_areas)');

server.registerTool('leave_note', {
  description: 'IRIS: deja una nota en el buzón de un área para que su conversación la lea al empezar (un hook se la muestra sola). Úsala para avisar de un cambio, dar contexto o pasar un encargo sin fecha. Si el encargo tiene fecha y hora, usa assign_order.',
  inputSchema: { area: areaArg, text: z.string().min(1).describe('La nota, clara y autosuficiente (la conversación del área no ve este chat)'), kind: z.enum(NOTE_KINDS).optional().describe('note (por defecto), order, change o report') }
}, safe(async ({ area, text: body, kind }) => {
  const out = await mutatePlan(cfg, (plan) => {
    const a = areaOf(plan, area);
    if (!a) throw new Error(noArea(plan, area));
    return { plan: addNotes(plan, [{ area: a.id, kind: kind || 'note', from: 'hub', text: body }]), result: `Nota dejada en ${a.name}.` };
  });
  return text(out);
}));

server.registerTool('assign_order', {
  description: 'IRIS: encarga un trabajo a un área. Crea el bloque en el calendario (con día y hora, respetando lo que ya hay) y deja el encargo completo en el buzón del área, con el id del bloque. Úsalo cuando el usuario pega un feature o una tarea para un área. Confirma con el usuario el día y la hora si no los dio.',
  inputSchema: {
    area: areaArg, text: z.string().min(1).describe('Título corto del bloque'),
    brief: z.string().min(1).describe('El encargo completo para la conversación del área: qué hay que hacer, contexto, criterios de terminado. Debe entenderse sin este chat.'),
    ...timing, kind: z.enum(['task', 'meeting']).optional(), lock: z.boolean().optional().describe('true si tiene que hacerse justo en ese bloque (entrega, reunión)'),
    autostart: z.boolean().optional().describe('Que la conversación del área se abra SOLA cuando empiece el bloque, con este encargo (IRIS+). POR DEFECTO ESTÁ ACTIVADO para una tarea con día y hora exactos, que aún no ha pasado, en un área con carpeta registrada en este ordenador: no hace falta pedirlo ni preguntarlo. Pon false solo si el usuario dice que NO quiere que se abra sola. true fuerza el intento (requiere día y hora exactos).')
  }
}, safe(async (a) => {
  const day = resolveDay(a.day) || 'later';
  const at = day === 'later' ? 'any' : atFrom(a);
  if (a.autostart && typeof at !== 'number') throw new Error('Para que se abra sola hacen falta día y hora exactos (time).');
  let warn = '';
  let auto = false;
  const out = await mutatePlan(cfg, (plan) => {
    const area = areaOf(plan, a.area);
    if (!area) throw new Error(noArea(plan, a.area));
    const dur = a.duration_minutes || kindDur(getScheduler(plan), area.id, a.kind === 'meeting' ? 'meeting' : 'task') || 60;
    const hasDir = Object.keys(loadAreas().areas).some((k) => k.trim().toLowerCase() === area.name.trim().toLowerCase());
    // Default: ON for a timed task that has not ended yet, in an area whose repo is registered here. A meeting is a person, not a coding session.
    const now = new Date(); const nowMin = now.getHours() * 60 + now.getMinutes();
    const notOver = typeof at === 'number' && (day > today() || (day === today() && nowMin < at + dur));
    auto = a.autostart === true ? true : a.autostart === false ? false : (a.kind !== 'meeting' && notOver && hasDir);
    if (auto && !hasDir) warn = `\nOJO: el área ${area.name} no tiene carpeta registrada en este ordenador, así que NO se abrirá sola. Corre: npm run iris:install -- "${area.name}" /ruta/al/repo`;
    else if (!auto && a.autostart === undefined && a.kind !== 'meeting' && notOver && !hasDir) warn = `\n(El área ${area.name} no tiene carpeta registrada en este ordenador, así que no se abrirá sola. Para registrarla: npm run iris:install -- "${area.name}" /ruta/al/repo)`;
    const item = {
      id: uid(), area: area.id, text: a.text.trim(), done: false, day, at, src: 'iris',
      ...(auto ? { iris: { launch: true, state: 'pending' } } : {}),
      ...(a.kind === 'meeting' ? { kind: 'meeting' } : {}), ...(a.lock && day !== 'later' ? { lock: true } : {}),
      ...(typeof at === 'number' ? { dur } : {})
    };
    const slot = auto && typeof at === 'number' ? nightSlotFor(plan, item) : null;
    if (slot) { Object.assign(item, slot); warn += `\nSe movió al lote de la noche: ${slot.day} ${fmtMin(slot.at)} (con las demás automáticas del área, hasta 3). Con candado se respeta la hora que tenga.`; }
    const next = addNotes({ ...plan, items: [...plan.items, item] }, [{ area: area.id, kind: 'order', from: 'hub', item: item.id, text: `${a.brief.trim()}\n(Bloque: ${a.text.trim()} · ${when(item)}${item.lock ? ' · con candado' : ''}.)` }]);
    return { plan: next, result: lineOf(next, item) };
  });
  return text(`Encargo creado y avisado al área${auto ? '; se abrirá sola cuando empiece el bloque' : ''}:\n${out}${warn}`);
}));

server.registerTool('autostart_item', {
  description: 'IRIS+: activa o desactiva que la conversación del área se abra SOLA cuando empiece este bloque (con el encargo que el centro dejó para él). El bloque necesita día y hora exactos. assign_order ya lo activa por defecto; úsalo para bloques que ya existían o para quitarlo (on=false) si el usuario no quiere que se abra sola.',
  inputSchema: { id: z.string(), on: z.boolean().optional().describe('true (por defecto) la activa; false la quita') }
}, safe(async ({ id, on = true }) => {
  let warn = '';
  const out = await mutatePlan(cfg, (plan) => {
    const it = plan.items.find((i) => i.id === id);
    if (!it) throw new Error(`No hay ninguna tarea con id ${id}.`);
    if (on && typeof it.at !== 'number') throw new Error('Para que se abra sola hacen falta día y hora exactos.');
    const area = plan.areas.find((a) => a.id === it.area);
    const cr = it.course ? Sch.courseByRef(plan, it.course) : null;
    if (on && it.course) {
      if (!cr || !cr.code) warn = '\nOJO: el curso de este bloque no tiene código de carpeta: ponselo con school_edit_course (code) o no se abrirá sola.';
      else if (!loadAreas().courseRoot) warn = `\nOJO: este ordenador no sabe dónde están las carpetas de los cursos, así que no se abrirá sola. Define "courseRoot" en ~/.config/boceto-mcp/iris-areas.json (por ejemplo /Users/…/Documents/_26_MASTER).`;
    } else if (on && area && !Object.keys(loadAreas().areas).some((k) => k.trim().toLowerCase() === area.name.trim().toLowerCase())) warn = `\nOJO: el área ${area.name} no tiene carpeta registrada en este ordenador, así que no se abrirá sola. Corre: npm run iris:install -- "${area.name}" /ruta/al/repo`;
    const { iris: _i, ...rest } = it;
    let upd = on ? { ...rest, iris: { launch: true, state: 'pending' } } : rest;
    // automatic work goes to the night batch (21:00, up to 3 per area and night), unless it is fixed with a padlock
    const slot = on ? nightSlotFor(plan, upd) : null;
    if (slot) { upd = { ...upd, ...slot }; warn += `\nSe movió al lote de la noche: ${slot.day} ${fmtMin(slot.at)} (con las demás automáticas del área, hasta 3). Con candado se respeta la hora que tenga.`; }
    return { plan: { ...plan, items: plan.items.map((i) => (i.id === id ? upd : i)) }, result: `${lineOf(plan, upd)}${on ? `\n(se abrirá sola a las ${fmtMin(upd.at)})` : ''}` };
  });
  return text(`${on ? 'Arranque automático activado' : 'Arranque automático quitado'}:\n${out}${warn}`);
}));

server.registerTool('read_notes', {
  description: 'IRIS: lee notas del buzón. Una conversación de área llama con su área y for="area" (lo normal: lo que el centro le dejó). El centro de mando llama con for="hub" para ver los avances que dejaron las áreas.',
  inputSchema: {
    area: z.string().optional().describe('Nombre del área; sin él, todas'),
    for: z.enum(['area', 'hub']).optional().describe('"area" (por defecto): notas dirigidas al área. "hub": avances que las áreas dejaron al centro.'),
    include_read: z.boolean().optional().describe('Incluir las ya leídas (por defecto solo las nuevas)'),
    mark_read: z.boolean().optional().describe('Marcarlas como leídas al devolverlas (por defecto true)'),
    limit: z.number().int().min(1).max(100).optional()
  }
}, safe(async ({ area, for: dest = 'area', include_read, mark_read = true, limit = 30 }) => {
  const dir = dest === 'hub' ? 'to_hub' : 'to_area';
  const out = await mutatePlan(cfg, (plan) => {
    const a = area ? areaOf(plan, area) : null;
    if (area && !a) throw new Error(noArea(plan, area));
    const pool = notesOf(plan).filter((n) => n.dir === dir && (!a || n.area === a.id) && (include_read || !n.read)).slice(-limit);
    const body = pool.length ? pool.map((n) => noteLine(plan, n)).join('\n') : '(sin notas nuevas)';
    const head = `${pool.length} nota${pool.length === 1 ? '' : 's'}${include_read ? '' : ' sin leer'}${a ? ` de ${a.name}` : ''}:`;
    const unread = pool.filter((n) => !n.read).map((n) => n.id);
    if (mark_read && unread.length) return { plan: markRead(plan, { ids: unread }).plan, result: `${head}\n${body}` };
    return { plan, result: `${head}\n${body}` };
  });
  return text(out);
}));

server.registerTool('mark_notes_read', {
  description: 'IRIS: marca notas como leídas, por ids o todas las de un área.',
  inputSchema: { ids: z.array(z.string()).optional(), area: z.string().optional(), for: z.enum(['area', 'hub']).optional() }
}, safe(async ({ ids, area, for: dest = 'area' }) => {
  if (!ids && !area) throw new Error('Dame ids o un área.');
  const out = await mutatePlan(cfg, (plan) => {
    const a = area ? areaOf(plan, area) : null;
    if (area && !a) throw new Error(noArea(plan, area));
    const r = markRead(plan, { ids, area: a && a.id, dir: dest === 'hub' ? 'to_hub' : 'to_area' });
    return { plan: r.plan, result: `${r.changed} nota${r.changed === 1 ? '' : 's'} marcada${r.changed === 1 ? '' : 's'} como leída${r.changed === 1 ? '' : 's'}.` };
  });
  return text(out);
}));

server.registerTool('report_progress', {
  description: 'IRIS: la conversación de un área avisa al centro de mando de un avance o de que terminó un encargo. Opcionalmente marca el bloque como hecho. Úsalo al terminar algo relevante (una rama lista, algo bloqueado, una duda). Escribe el texto con ESTE FORMATO (cada sección en su línea, viñetas cortas, sin párrafos largos; omite una sección solo si no aplica):\nRESUMEN: una línea\nHECHO:\n- qué quedó hecho\nVERIFICAR:\n1. pasos concretos para que el usuario lo compruebe\nDECISIONES:\n- todas las que tomaste tú, sin límite ni resumir, una por línea: ¿Pregunta? | A) opción | B) opción | C) opción | RECOMIENDO: B | ELEGIDA: B (ante una duda no te detengas: elige la recomendada, la de menos fricción, e impleméntala; el usuario las revisa después)\nPENDIENTE:\n- lo que no pudiste completar y por qué\nRAMA: nombre · COMMIT: hash\nSi dejas un documento .md para leer, escribe su ruta relativa tal cual (docs/x.md): el usuario podrá abrirlo y descargarlo desde la web.',
  inputSchema: { area: areaArg, text: z.string().min(1).describe('Qué pasó: qué se hizo, dónde está (rama, archivo) y qué falta'), item_id: z.string().optional().describe('Id del bloque del encargo, si lo hay'), done: z.boolean().optional().describe('true si el encargo quedó terminado: marca el bloque como hecho') }
}, safe(async ({ area, text: body, item_id, done }) => {
  const out = await mutatePlan(cfg, (plan) => {
    const a = areaOf(plan, area);
    if (!a) throw new Error(noArea(plan, area));
    let next = plan;
    if (item_id) {
      const it = plan.items.find((i) => i.id === item_id);
      if (!it) throw new Error(`No hay ningún bloque con id ${item_id}.`);
      if (done) next = { ...next, items: next.items.map((i) => (i.id === item_id ? { ...i, done: true } : i)) };
    }
    next = addNotes(next, [{ area: a.id, dir: 'to_hub', kind: 'report', from: 'area', item: item_id, text: body }]);
    return { plan: next, result: `Avance registrado para el centro de mando (${a.name})${item_id && done ? '; bloque marcado como hecho' : ''}.` };
  });
  return text(out);
}));

server.registerTool('agenda_review', {
  description: 'Qué se puede mejorar en los próximos días, ya calculado: choques (bloques encimados), bloques contra las reglas del usuario (horas despierto, comidas, horario de cada área), huecos libres, día más cargado y más ligero, y atrasados. Úsala antes de proponer cambios al horario.',
  inputSchema: { days: z.number().int().min(1).max(14).optional().describe('Cuántos días desde hoy, por defecto 7') }
}, safe(async ({ days }) => {
  const { plan } = await readPlan(cfg);
  return text(reviewAgenda(plan, { days: days || 7 }));
}));

server.registerTool('week_brief', {
  description: 'La semana ya digerida: carga comparada con las anteriores, clases, noches libres, entregas, deporte, viajes, dinero, ahorro y objetivos cercanos. ÚSALA para "¿cómo vamos esta semana?", "resumen", "¿es una semana tranquila?", "¿cuándo hacemos gym?", "¿cómo van las cuentas?". Responde con 3 o 4 frases a partir de ella, no la copies.',
  inputSchema: { next: z.boolean().optional().describe('true = la semana que viene') }
}, safe(async ({ next }) => {
  const { plan } = await readPlan(cfg);
  return text(weekBrief(plan, { next: !!next }));
}));

server.registerTool('goals_summary', {
  description: 'Los objetivos del usuario: forma de cada uno, constancia de los últimos 7 días (acciones hechas / pedidas) y cómo va el resultado. Úsala para "¿cómo voy con mis objetivos?" o antes de proponer bloques para uno. Responde corto.',
  inputSchema: {}
}, safe(async () => {
  const { plan } = await readPlan(cfg);
  const t = today();
  const all = Gs.consistency(plan, t);
  const lines = plan.areas.flatMap((a) => allGoals(plan).filter((g) => g.area === a.id && !g.done).map((g) => {
    const c = Gs.goalConsistency(plan, g, t); const r = Gs.resultShare(plan, g, t); const s = Gs.sysOf(g);
    return `${a.name}: ${g.text}${g.date ? ` (para ${g.date})` : ''} · ${s ? Gs.TYPES[s.type][0] : 'sin sistema'}${c ? ` · constancia ${Math.round(c.share * 100)}% (${c.rows.map((x) => `${x.action.text} ${x.done}/${x.action.perWeek}`).join(', ')})` : ' · sin acciones'}${r === null ? '' : ` · resultado ${Math.round(r * 100)}%`}`;
  }));
  return text(`Constancia general (7 días): ${all.tracked ? `${all.pct}%` : 'sin acciones definidas'}\n${lines.join('\n') || '(sin objetivos)'}`);
}));

const shopLine = (i) => `[${i.id}] ${i.name} (${(Shop.KINDS[i.kind] || Shop.KINDS.otro)[0]})`;
server.registerTool('grocery_list', {
  description: 'La lista del súper, lo que seguramente toca reponer y el resumen del mes.',
  inputSchema: {}
}, safe(async () => {
  const { plan } = await readPlan(cfg);
  const t = today();
  const s = Shop.summary(plan, t);
  return text(`EN LA LISTA\n${Shop.groceryOf(plan).items.filter((i) => i.need).map(shopLine).join('\n') || '(vacía)'}\n\nTOCA REPONER\n${Shop.due(plan, t).map((d) => `${d.item.name} (cada ${d.every} días, hace ${d.since})`).join(', ') || '(nada)'}\n\nMES: ${s.trips} idas, ${s.spent} € gastados${s.budget ? ` de ${s.budget} € presupuestados en comida` : ''}${s.lastTrip ? `, última el ${s.lastTrip}` : ''}.`);
}));
server.registerTool('grocery_add', {
  description: 'Añade cosas a la lista del súper (o las vuelve a poner si ya existían).',
  inputSchema: { items: z.array(z.object({ name: z.string(), kind: z.enum(['fresco', 'congelado', 'despensa', 'otro']).optional() })).min(1) }
}, safe(async ({ items }) => {
  await mutatePlan(cfg, (p) => ({ plan: items.reduce((acc, i) => Shop.addProduct(acc, i), p), result: null }));
  return text(`En la lista: ${items.map((i) => i.name).join(', ')}.`);
}));
server.registerTool('grocery_register_trip', {
  description: 'Registra una compra, normalmente leída de la FOTO del ticket o de la captura de Lidl Plus que te mande el usuario. bought: los productos del ticket con nombres cortos en español (agrupa marcas: "leche", "huevos"). total en euros. Lo comprado sale de la lista; lo que no aparece se queda. No inventes productos ni el total: si no se leen, pregúntalo.',
  inputSchema: { bought: z.array(z.object({ name: z.string(), kind: z.enum(['fresco', 'congelado', 'despensa', 'otro']).optional() })), total: z.union([z.number(), z.string()]).optional(), date: z.string().optional().describe('AAAA-MM-DD; por defecto hoy') }
}, safe(async ({ bought, total, date }) => {
  const day = date || today();
  const out = await mutatePlan(cfg, (p) => {
    let next = p;
    const ids = [];
    bought.forEach((b) => {
      let found = Shop.findProduct(next, b.name);
      if (!found) { next = Shop.addProduct(next, b); found = Shop.findProduct(next, b.name); }
      ids.push(found.id);
    });
    const done = Shop.finishTrip(next, { date: day, total, ids });
    if (done === next) throw new Error('No se pudo registrar: revisa la fecha, el total y que haya productos.');
    return { plan: done, result: Shop.groceryOf(done).items.filter((i) => i.need).map((i) => i.name) };
  });
  return text(`Compra del ${day} registrada: ${bought.length} productos${total !== undefined ? `, ${total} €` : ''}. Quedan en la lista: ${out.join(', ') || 'nada'}.`);
}));

server.registerTool('night_mode', {
  description: 'Modo nocturno de IRIS: sin "mode" dice el modo actual, si la cuota permite correr y qué hay en cola. Con "mode" (off, suave, normal, agresivo) lo cambia; cámbialo solo si el usuario lo pide.',
  inputSchema: { mode: z.enum(['off', 'suave', 'normal', 'agresivo']).optional() }
}, safe(async ({ mode }) => {
  if (mode) await mutatePlan(cfg, (p) => ({ plan: setNightMode(p, mode), result: null }));
  const { plan } = await readPlan(cfg);
  const q = quota(plan);
  const queue = nightQueue(plan);
  return text(`Modo nocturno: ${NIGHT_LABEL[nightModeOf(plan)]}.\n${q.ok ? 'Puede adelantar trabajo.' : `En espera: ${q.why}.`}${q.rate !== undefined ? ` Semana usada ${q.used}%, quedan ${q.daysLeft} días, ${q.rate}% por día (mínimo ${q.floor}%).` : ''}\nCola nocturna: ${queue.map((i) => `${(i.dev && i.dev.code) || i.text} (${i.day} ${fmtMin(i.at)})`).join(' · ') || 'vacía'}.`);
}));

server.registerTool('areas_summary', {
  description: 'IRIS: una línea por área: abiertas, atrasadas, con candado, lo próximo, y cuántas notas sin leer hay (hacia el área y hacia el centro). Úsalo para "¿cómo voy?" y al empezar en el centro de mando.',
  inputSchema: {}
}, safe(async () => {
  const { plan } = await readPlan(cfg);
  const t = today();
  const od = new Set(overdueItems(plan, t).map((i) => i.id));
  const rows = areaSummary(plan, t, od);
  const status = todayStatus(plan);
  const lines = rows.map((r) => `${r.name}: ${r.open} abiertas · ${r.overdue} atrasadas · ${r.locked} con candado · hoy ${r.todayCount} · notas sin leer: ${r.unreadToArea} para el área, ${r.unreadToHub} para el centro${r.next ? `\n   próximo: ${r.next}` : ''}`);
  return text(`${status}\n\n` + `HOY ${t}\n${lines.join('\n')}`);
}));

server.registerTool('get_scheduler_settings', {
  description: 'Los ajustes del motor de planificación: perfil (sueño, comidas, energía, topes), eventos fijos con sus semanas rotativas, pila de áreas y pesos. Solo lectura.',
  inputSchema: {}
}, safe(async () => {
  const { plan } = await readPlan(cfg);
  const { inp } = propose(plan);
  const c = inp.cfg; const P = c.profile; const days = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  const fixed = c.fixed.map((f) => `${f.name}: ${f.days.map((d) => days[d]).join('')} ${f.from}–${f.to}${f.place ? ` @${f.place}` : ''}${(f.cycle || 1) > 1 ? ` · ciclo ${f.cycle} semanas, activo en ${f.weeks.map((w) => w + 1).join(',')} (semana 1 desde ${f.anchor})` : ''}${f.skip && f.skip.length ? ` · sin: ${f.skip.join(', ')}` : ''}`);
  return text([
    `Despierto ${P.wake}–${P.bed}. Trabajo flexible ${P.window.from}–${P.window.to}, días abiertos: ${P.open.map((o, i) => (o ? days[i] : '')).join('')}.`,
    `Comidas: ${P.meals.filter((m) => m.on).map((m) => `${m.name} ${m.start} (${m.dur} min)`).join(', ')}.`,
    `Energía (1–5): mañana ${P.energy.am}, tarde ${P.energy.pm}, noche ${P.energy.ev}. Máx. ${P.deepCap} h profundas/día; colchón ${P.buffer} min (${P.bufferFixed} tras algo fijo).`,
    `Traslados: ${P.places.map((p) => `${p.name} ${p.min} min`).join(', ')}.`,
    `Pila de áreas (de más a menos prioritaria): ${c.areaOrder.map((id) => areaName(plan, id)).join(' > ')}.`,
    `Eventos fijos (${fixed.length}):${fixed.length ? `\n${fixed.join('\n')}` : ' ninguno'}`,
    `Reglas por área:${plan.areas.map((ar) => { const r = c.areaRules[ar.id] || {}; const t = areaWindow(c, ar.id, 'task'); const m = areaWindow(c, ar.id, 'meeting'); return `\n  ${ar.name}: tareas ${t ? windowLabel(t) : 'cualquier hora'}${r.taskMin ? `, ${r.taskMin} min cada una` : ''}; reuniones ${m ? windowLabel(m) : 'cualquier hora'}, ${r.meetMin || 60} min`; }).join('')}`,
    `Pesos: ${WEIGHTS.map((w) => `${w.label} ${c.weights[w.id]}`).join('; ')}.`
  ].join('\n'));
}));

await server.connect(new StdioServerTransport());
