#!/usr/bin/env node
// IRIS voice call on this Mac. ElevenLabs hears and speaks; the thinking is a Claude Code conversation kept open while you talk.
//   npm run iris:voz -- --clave    save your ElevenLabs key (typed hidden, kept in ~/.config/boceto-mcp/voz.json)
//   npm run iris:voz               open http://127.0.0.1:5199
// Without a key the page still works by typing. Listens on this computer only. Nothing is deployed, pushed or published by voice.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn, execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import { loadAreas } from './irisAreas.mjs';
import { pinnedSession, pinnedDir, sessionExists, sessionInUse, cleanModel, cleanEffort, cleanPermissionMode, cleanDeny, DEFAULT_DENY } from './irisResume.mjs';
import { speakable, takeSentences, VOICE_PROMPT, PROACTIVE_PROMPT, OPENING, SPOKEN_MAX } from './irisVoice.mjs';
import { PAGE } from './irisVoicePage.mjs';
import { startRelay } from './irisRelay.mjs';

const PORT = Number(process.env.IRIS_VOZ_PORT) || 5199;
const DIR = process.env.IRIS_VOZ_DIR || path.join(os.homedir(), '.config', 'boceto-mcp', 'voz');
const CONF = path.join(path.dirname(DIR), 'voz.json');
const IDLE_MS = 10 * 60000; // then the conversation is released
const HUB = 'IRIS (central)';

const readConf = () => { try { return JSON.parse(fs.readFileSync(CONF, 'utf8')); } catch { return {}; } };
const saveConf = (patch) => { fs.mkdirSync(path.dirname(CONF), { recursive: true }); fs.writeFileSync(CONF, JSON.stringify({ ...readConf(), ...patch }, null, 2), { mode: 0o600 }); };

if (process.argv.includes('--clave')) {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  console.log('Pega tu clave de ElevenLabs y pulsa Enter (no se verá):'); // on its own line: readline clears the line it types on
  rl._writeToOutput = () => {};
  rl.question('', (key) => {
    rl.close();
    if (!key.trim()) { console.log('\nNo se guardó nada.'); process.exit(1); }
    saveConf({ apiKey: key.trim() });
    console.log(`\nGuardada en ${CONF}. Ahora: npm run iris:voz`);
    process.exit(0);
  });
} else start();

// ---------- ElevenLabs ----------
async function eleven(route, init) {
  const r = await fetch(`https://api.elevenlabs.io${route}`, { ...init, headers: { 'xi-api-key': readConf().apiKey, ...(init && init.headers) } });
  if (!r.ok) throw new Error(`ElevenLabs ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r;
}
// The voices that speak Spanish and that the free plan may use through the API (library voices answer 402). Sarah first.
async function voices() {
  const all = (await (await eleven('/v1/voices')).json()).voices || [];
  return all
    .filter((v) => v.category !== 'professional' && (v.verified_languages || []).some((l) => l.language === 'es'))
    .map((v) => ({ id: v.voice_id, name: v.name.split(' - ')[0] }))
    .sort((x, y) => (y.name === 'Sarah') - (x.name === 'Sarah'));
}
async function voiceId() {
  const c = readConf();
  const list = await voices();
  if (c.spanishVoice && list.some((v) => v.id === c.spanishVoice)) return c.spanishVoice;
  if (!list.length) throw new Error('Tu cuenta de ElevenLabs no tiene voces.');
  saveConf({ spanishVoice: list[0].id });
  return list[0].id;
}
async function hear(audio, type) {
  const form = new FormData();
  form.append('model_id', 'scribe_v2');
  form.append('language_code', 'es');
  form.append('file', new Blob([audio], { type }), type.includes('mp4') ? 'voz.mp4' : 'voz.webm');
  return ((await (await eleven('/v1/speech-to-text', { method: 'POST', body: form })).json()).text || '').trim();
}
async function say(text) {
  const r = await eleven(`/v1/text-to-speech/${await voiceId()}?output_format=mp3_22050_32`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, model_id: 'eleven_flash_v2_5', language_code: 'es', voice_settings: { speed: 1.2 } }) });
  return Buffer.from(await r.arrayBuffer()).toString('base64');
}

// ---------- the conversation ----------
let live = null; // { name, child, onEvent, timer }
const mine = new Set(); // conversations this call already had open: their fresh timestamp is our own
const stop = () => { if (live) { clearTimeout(live.timer); live.child.kill(); live = null; } };

export function targets(conf) {
  return [HUB, ...Object.keys(conf.sessions || {})];
}

function open(name) {
  if (live && live.name === name) return live;
  stop();
  const conf = loadAreas();
  let cwd = DIR;
  let sid;
  let fresh = false;
  if (name === HUB) {
    fs.mkdirSync(DIR, { recursive: true });
    sid = readConf().hubSession;
    if (!sid || !sessionExists(DIR, sid)) { sid = randomUUID(); fresh = true; }
  } else {
    sid = pinnedSession(conf, name);
    cwd = pinnedDir(conf, name) || conf.areas[name];
    if (!sid || !cwd || !sessionExists(cwd, sid)) throw new Error(`No encuentro la conversación fijada de ${name}.`);
  }
  // The central one is only used by this call. Others: recently written or open with --resume somewhere else means hands off.
  if (!fresh && sessionInUse(cwd, sid, name === HUB || mine.has(sid) ? { quietMs: 0 } : {})) throw new Error('Esa conversación está en uso ahora mismo (ciérrala en la terminal y prueba otra vez).');
  if (!conf.claudeBin) throw new Error('No encuentro el comando claude.');
  // Same limits as an unattended IRIS run, without the per-area exceptions: a misheard word must not push or deploy.
  const deny = cleanDeny([...new Set([...DEFAULT_DENY, ...conf.disallowedTools])]);
  const allow = cleanDeny(conf.allowedTools);
  const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--include-partial-messages',
    fresh ? '--session-id' : '--resume', sid,
    '--model', cleanModel(conf.model), '--effort', cleanEffort(conf.effort), '--permission-mode', cleanPermissionMode(conf.permissionMode),
    '--append-system-prompt', name === HUB ? `${VOICE_PROMPT} ${PROACTIVE_PROMPT}` : VOICE_PROMPT,
    ...(allow.length ? ['--allowedTools', allow.join(',')] : []), '--disallowedTools', deny.join(',')];
  // CLAUDE_CODE_* from a parent Claude would make this one think it is a child and not save the conversation
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('CLAUDE')));
  env.PATH = `${path.dirname(conf.claudeBin)}:${env.PATH || ''}`;
  const child = spawn(conf.claudeBin, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
  const me = { name, child, onEvent: null, timer: null, errors: '' };
  child.stderr.on('data', (d) => { me.errors = (me.errors + d).slice(-500); });
  createInterface({ input: child.stdout }).on('line', (line) => {
    let e;
    try { e = JSON.parse(line); } catch { return; }
    if (name === HUB && fresh && e.type === 'result') saveConf({ hubSession: sid });
    if (me.onEvent) me.onEvent(e);
  });
  child.on('exit', () => { if (live === me) live = null; if (me.onEvent) me.onEvent({ type: 'result', is_error: true, result: me.errors || 'La conversación se cerró.' }); });
  live = me;
  mine.add(sid);
  return me;
}

// Sends one sentence of the user and calls `out` with { text | audio | tool | error } as the answer arrives.
function ask(name, text, out) {
  const conv = open(name);
  clearTimeout(conv.timer);
  conv.muted = false;
  const voiced = !!readConf().apiKey;
  let buffer = '';
  let spoken = 0;
  let chain = Promise.resolve();
  const speak = (piece) => {
    const clean = speakable(piece);
    if (!voiced || !clean || conv.muted || spoken >= SPOKEN_MAX) return;
    spoken += clean.length;
    chain = chain.then(async () => { if (!conv.muted) out({ audio: await say(clean) }); }).catch((e) => { spoken = SPOKEN_MAX; out({ error: e.message }); });
  };
  return new Promise((resolve) => {
    conv.onEvent = (e) => {
      if (e.type === 'stream_event') {
        const ev = e.event || {};
        if (ev.type === 'content_block_delta' && ev.delta && ev.delta.type === 'text_delta') {
          out({ text: ev.delta.text });
          const [ready, rest] = takeSentences(buffer + ev.delta.text);
          buffer = rest;
          ready.forEach(speak);
        } else if (ev.type === 'content_block_start' && ev.content_block && ev.content_block.type === 'tool_use') {
          speak(buffer); buffer = '';
          out({ tool: String(ev.content_block.name || '').replace(/^mcp__\w+?__/, '') });
          out({ text: ' ' });
        }
        return;
      }
      if (e.type !== 'result') return;
      conv.onEvent = null;
      if (e.is_error) out({ error: String(e.result || 'IRIS no pudo responder.').slice(0, 300) });
      speak(buffer);
      conv.timer = setTimeout(stop, IDLE_MS);
      chain.then(resolve);
    };
    conv.child.stdin.write(`${JSON.stringify({ type: 'user', message: { role: 'user', content: text } })}\n`);
  });
}

// One sentence of the person, from this page or from the app: hear it if it is sound, then ask.
async function converse(name, opening, type, raw, out) {
  if (!targets(loadAreas()).includes(name)) throw new Error('No conozco esa conversación.');
  const text = opening ? (name === HUB ? OPENING : '') : type.startsWith('audio/') ? await hear(raw, type) : raw.toString('utf8').trim().slice(0, 4000);
  if (text) { if (!opening) out({ heard: text }); await ask(name, text, out); }
}

// ---------- the page, only for this computer; the app comes in through the relay ----------
function start() {
  let busy = false;
  startRelay({
    log: (m) => console.log(m),
    hello: () => ({ voice: !!readConf().apiKey, targets: targets(loadAreas()) }),
    quiet: () => { if (live) live.muted = true; },
    hangUp: () => { stop(); busy = false; },
    turn: async ({ con, kind, type, data }, out) => {
      if (busy) { out({ error: 'Espera a que termine la respuesta anterior.' }); return; }
      busy = true;
      try {
        const audio = kind === 'audio';
        if (data.length > 6e6) throw new Error('Audio demasiado largo.');
        await converse(con || HUB, kind === 'inicio', audio && /^audio\/[\w.+-]+$/.test(type) ? type : 'text/plain', Buffer.from(data, audio ? 'base64' : 'utf8'), out);
      } catch (e) { out({ error: e.message }); }
      busy = false;
    }
  });
  const hosts = [`127.0.0.1:${PORT}`, `localhost:${PORT}`];
  const body = (req) => new Promise((resolve, reject) => {
    const parts = [];
    let size = 0;
    req.on('data', (d) => { size += d.length; if (size > 8e6) { req.destroy(); reject(new Error('Audio demasiado largo.')); } else parts.push(d); });
    req.on('end', () => resolve(Buffer.concat(parts)));
  });
  const server = http.createServer(async (req, res) => {
    // Another web page must not be able to talk to your conversation: right host, own header (forces a preflight that is never answered).
    if (!hosts.includes(req.headers.host)) { res.writeHead(403).end(); return; }
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (req.method === 'GET' && url.pathname === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(PAGE); return; }
    if (req.method === 'GET' && url.pathname === '/estado') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ voice: !!readConf().apiKey, targets: targets(loadAreas()) })); return; }
    if (req.method === 'GET' && url.pathname === '/voces') {
      let list = []; let current = '';
      try { if (readConf().apiKey) { list = await voices(); current = await voiceId(); } } catch { /* the page keeps the default */ }
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ list, current })); return;
    }
    const origin = req.headers.origin;
    if (req.method !== 'POST' || req.headers['x-iris'] !== '1' || (origin && !hosts.includes(origin.replace(/^http:\/\//, '')))) { res.writeHead(403).end(); return; }
    if (url.pathname === '/colgar') { stop(); busy = false; res.writeHead(204).end(); return; }
    if (url.pathname === '/callar') { if (live) live.muted = true; res.writeHead(204).end(); return; }
    if (url.pathname === '/voz') { const id = url.searchParams.get('id') || ''; if (/^[\w-]{5,40}$/.test(id)) saveConf({ spanishVoice: id }); res.writeHead(204).end(); return; }
    if (url.pathname !== '/turno') { res.writeHead(404).end(); return; }
    if (busy) { res.writeHead(409).end(); return; }
    busy = true;
    res.writeHead(200, { 'content-type': 'application/x-ndjson' });
    const out = (o) => { if (!res.writableEnded) res.write(`${JSON.stringify(o)}\n`); };
    try {
      const type = String(req.headers['content-type'] || '');
      const raw = await body(req);
      const name = url.searchParams.get('con') || HUB;
      await converse(name, url.searchParams.has('inicio'), type, raw, out);
    } catch (e) { out({ error: e.message }); }
    busy = false;
    res.end();
  });
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`IRIS por voz: http://127.0.0.1:${PORT}  (Ctrl+C para cerrar)`);
    if (!readConf().apiKey) console.log('Sin clave de ElevenLabs todavía: solo texto. Guárdala con: npm run iris:voz -- --clave');
    if (!process.env.IRIS_VOZ_NO_OPEN) execFile('open', [`http://127.0.0.1:${PORT}`], () => {});
  });
  // Started by the launcher: after an update it leaves (between turns) and the launcher starts the new one within a minute.
  if (process.env.IRIS_VOZ_AUTO) {
    let stale = false;
    fs.watch(path.dirname(fileURLToPath(import.meta.url)), (_e, f) => { if (f === 'iris-voice.mjs') stale = true; });
    setInterval(() => { if (stale && !busy) { stop(); process.exit(0); } }, 5000);
  }
  process.on('SIGINT', () => { stop(); process.exit(0); });
  process.on('SIGTERM', () => { stop(); process.exit(0); });
}
