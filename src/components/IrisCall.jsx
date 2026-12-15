// Calling IRIS from any screen: a bubble that opens a side panel (a low sheet on the phone), so the app stays in view.
// Sound and words go to the voice running on the Mac through the relay (lib/voiceRelay.js); the keys stay on the Mac.
import React, { useEffect, useRef, useState } from 'react';
import { Mic, X, PhoneOff, Send } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { split, makeJoiner, channelName } from '../lib/voiceRelay';
import './IrisCall.css';

const OPEN_KEY = 'fldsmdfr_iris_call_open';
const LOG_KEY = 'fldsmdfr_iris_call_log';
const read = (k, fallback) => { try { return JSON.parse(sessionStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
const keep = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } };
const secretNow = () => { try { return JSON.parse(localStorage.getItem('el_boceto_area_plan_v1')).voice.channel; } catch { return ''; } };
const toBase64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = no; r.readAsDataURL(blob); });

export function IrisCall() {
  const [ready, setReady] = useState(() => !!secretNow()); // no bubble for who has no Mac listening (visitors, other accounts)
  useEffect(() => { const t = setInterval(() => setReady(!!secretNow()), 3000); return () => clearInterval(t); }, []);
  const [open, setOpen] = useState(() => read(OPEN_KEY, false));
  const [log, setLog] = useState(() => read(LOG_KEY, []));
  const [status, setStatus] = useState('Conectando con tu Mac…');
  const [mac, setMac] = useState(null); // what the Mac answered: { targets, voice }
  const [con, setCon] = useState('IRIS (central)');
  const [inCall, setInCall] = useState(false);
  const [talking, setTalking] = useState(false); // she is speaking
  const [barge, setBarge] = useState(true);
  const [text, setText] = useState('');
  const level = useRef(null);
  const end = useRef(null);
  const a = useRef({ channel: null, ctx: null, stream: null, rec: null, inCall: false, busy: false, queue: [], playing: null, tick: 0, watch: 0, turn: { muted: false }, pending: 0, last: Promise.resolve(), con: 'IRIS (central)', barge: true, waiting: null }).current;
  a.con = con; a.barge = barge;

  useEffect(() => { keep(OPEN_KEY, open); document.documentElement.classList.toggle('iv-open', open && ready); }, [open, ready]);
  useEffect(() => { keep(LOG_KEY, log.slice(-30)); if (end.current) end.current.scrollIntoView({ block: 'end' }); }, [log]);

  const add = (who, t) => setLog((l) => [...l, { who, t, id: `${Date.now()}-${Math.random()}` }]);
  const hers = (id, piece) => setLog((l) => (l.some((x) => x.id === id) ? l.map((x) => (x.id === id ? { ...x, t: x.t + piece } : x)) : [...l, { who: 'iris', t: piece, id }]));
  const send = (m) => { if (a.channel) a.channel.send({ type: 'broadcast', event: 'app', payload: m }); };

  // ----- sound out -----
  const unlock = () => { // a browser only lets sound start from a touch: wake the engine inside it
    a.ctx = a.ctx || new (window.AudioContext || window.webkitAudioContext)();
    a.ctx.resume();
    const s = a.ctx.createBufferSource(); s.buffer = a.ctx.createBuffer(1, 1, 22050); s.connect(a.ctx.destination); s.start(0);
  };
  const silence = () => {
    clearInterval(a.watch); a.queue = [];
    if (a.playing && a.playing.src) { a.playing.src.onended = null; a.playing.src.stop(); }
    a.playing = null; setTalking(false);
  };
  const playNext = async () => {
    if (a.playing || !a.queue.length) { if (!a.playing) { setTalking(false); if (!a.busy && a.inCall) listen(); } return; }
    const me = a.playing = { src: null };
    try {
      const bytes = Uint8Array.from(atob(a.queue.shift()), (c) => c.charCodeAt(0));
      const buf = await new Promise((ok, no) => a.ctx.decodeAudioData(bytes.buffer, ok, no));
      if (a.playing !== me) return;
      if (a.ctx.state !== 'running') await a.ctx.resume();
      me.src = a.ctx.createBufferSource(); me.src.buffer = buf; me.src.connect(a.ctx.destination);
      me.src.onended = () => { if (a.playing === me) { a.playing = null; playNext(); } };
      me.src.start(0); setTalking(true); setStatus('IRIS habla…'); watchVoice();
    } catch (e) { add('err', `No pude reproducir la voz: ${e.message}`); a.playing = null; playNext(); }
  };
  // Cutting her off: the voice stops and no more of that answer is spoken (or paid); what she was doing is left to finish.
  const interrupt = (speaking) => {
    if (!a.playing && !a.queue.length) return;
    a.turn.muted = true; silence(); send({ t: 'callar' });
    if (a.inCall) listen(speaking); else setStatus('Cortada');
  };
  const watchVoice = () => {
    clearInterval(a.watch);
    if (!a.stream || !a.inCall || !a.barge) return;
    const an = a.ctx.createAnalyser(); an.fftSize = 1024;
    const src = a.ctx.createMediaStreamSource(a.stream); src.connect(an);
    const data = new Float32Array(an.fftSize);
    let loud = 0;
    const mine = a.watch = setInterval(() => {
      if (!a.playing) { clearInterval(mine); src.disconnect(); return; }
      an.getFloatTimeDomainData(data);
      loud = Math.sqrt(data.reduce((s, v) => s + v * v, 0) / data.length) > 0.07 ? loud + 1 : 0;
      if (loud >= 6) { src.disconnect(); interrupt(true); }
    }, 50);
  };

  // ----- turns: one after another -----
  const run = async (body) => {
    const id = `t${Date.now()}`;
    const me = a.turn = { muted: false };
    const join = makeJoiner();
    a.busy = true;
    setStatus(body.kind === 'audio' ? 'Escuchando lo que dijiste…' : 'IRIS piensa…');
    await new Promise((resolve) => {
      const timer = setTimeout(() => { add('err', 'Tu Mac no respondió. ¿Está encendido y despierto?'); resolve(); }, 180000);
      a.waiting = {
        id,
        event: (m) => {
          if (m.heard) add('yo', m.heard);
          if (m.text) hers(id, m.text);
          if (m.tool) setStatus(`Usando ${m.tool}…`);
          if (m.error) add('err', m.error);
          if (m.audio && !me.muted) { const whole = join('audio', m.part, m.parts, m.audio); if (whole !== null) { a.queue.push(whole); playNext(); } }
        },
        done: () => { clearTimeout(timer); resolve(); }
      };
      const parts = split(body.data);
      parts.forEach((data, part) => send({ t: 'turno', id, con: a.con, kind: body.kind, type: body.type, part, parts: parts.length, data }));
    });
    a.waiting = null; a.busy = false;
    if (!a.playing && !a.queue.length && !a.pending) { if (a.inCall) listen(); else setStatus('Lista'); }
  };
  const turn = (body) => { a.pending++; a.last = a.last.then(() => { a.pending--; return run(body); }); };

  // ----- sound in: listens until a pause -----
  const listen = (speaking) => {
    if (!a.inCall || (a.busy && !a.turn.muted) || a.pending || a.playing || (a.rec && a.rec.state === 'recording')) return;
    const an = a.ctx.createAnalyser(); an.fftSize = 1024;
    const src = a.ctx.createMediaStreamSource(a.stream); src.connect(an);
    const data = new Float32Array(an.fftSize);
    const chunks = [];
    const rec = a.rec = new MediaRecorder(a.stream);
    let floor = 0; let n = 0; let spoke = speaking ? 4 : 0; let quiet = 0; let sendIt = false;
    const started = Date.now();
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = async () => {
      clearInterval(a.tick); src.disconnect(); if (level.current) level.current.style.boxShadow = '';
      if (!a.inCall) return;
      if (!sendIt) { listen(); return; }
      const type = (rec.mimeType || 'audio/webm').split(';')[0];
      turn({ kind: 'audio', type, data: await toBase64(new Blob(chunks, { type })) });
    };
    rec.start(); setStatus('Te escucho…');
    a.tick = setInterval(() => {
      an.getFloatTimeDomainData(data);
      const rms = Math.sqrt(data.reduce((s, v) => s + v * v, 0) / data.length);
      if (level.current) level.current.style.boxShadow = `0 0 0 ${Math.min(14, rms * 160)}px rgba(111,177,255,.35)`;
      if (!speaking && Date.now() - started < 400) { floor = (floor * n + rms) / (n + 1); n++; return; }
      if (rms > Math.max(0.02, floor * 3)) { spoke++; quiet = 0; } else quiet++;
      if (spoke >= 4 && quiet >= 26) { sendIt = true; rec.stop(); } // about 1.3 s of silence after speaking
      else if (spoke < 4 && Date.now() - started > 15000) rec.stop(); // nothing said: nothing is sent
      else if (Date.now() - started > 45000) { sendIt = spoke >= 4; rec.stop(); }
    }, 50);
  };

  const hangUp = () => {
    a.inCall = false; setInCall(false); silence();
    if (a.rec && a.rec.state === 'recording') a.rec.stop();
    if (a.stream) a.stream.getTracks().forEach((t) => t.stop());
    a.stream = null; send({ t: 'colgar' }); setStatus('Llamada terminada');
  };
  const call = async () => {
    if (a.inCall) { hangUp(); return; }
    unlock(); // before anything is awaited
    try { a.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch { setStatus('Sin permiso de micrófono'); return; }
    a.inCall = true; setInCall(true);
    if (a.con === 'IRIS (central)' && !a.busy) turn({ kind: 'inicio', type: '', data: '' }); else listen(); // the central one speaks first
  };
  const write = (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t || (a.busy && !a.turn.muted)) return;
    setText(''); unlock();
    if (a.rec && a.rec.state === 'recording') { a.rec.onstop = () => clearInterval(a.tick); a.rec.stop(); }
    turn({ kind: 'texto', type: 'text/plain', data: t });
  };

  // the line to the Mac lives while the panel is open
  useEffect(() => {
    if (!open || !ready) return undefined;
    setMac(null);
    const secret = secretNow();
    if (!supabase || !secret) { setStatus(supabase ? 'Inicia sesión para hablar con tu Mac (o espera a que sincronice).' : 'Falta la conexión a la nube.'); return undefined; }
    let here = false;
    setStatus('Conectando con tu Mac…');
    const channel = supabase.channel(channelName(secret), { config: { broadcast: { self: false } } });
    channel.on('broadcast', { event: 'mac' }, ({ payload: m }) => {
      if (m.t === 'aqui') { if (!here) { here = true; setMac(m); setStatus(m.voice ? 'Pulsa Llamar' : 'Falta la clave de ElevenLabs en tu Mac'); } }
      else if (a.waiting && m.id === a.waiting.id) { if (m.t === 'ev') a.waiting.event(m.m); else if (m.t === 'fin') a.waiting.done(); }
    });
    a.channel = channel;
    const hello = () => { if (!here) send({ t: 'hola' }); };
    channel.subscribe((s) => { if (s === 'SUBSCRIBED') hello(); });
    const again = setInterval(hello, 3000);
    const late = setTimeout(() => { if (!here) setStatus('Tu Mac no contesta. Tiene que estar encendido y despierto.'); }, 9000);
    return () => { clearInterval(again); clearTimeout(late); if (a.inCall) hangUp(); a.channel = null; supabase.removeChannel(channel); };
  }, [open, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) return null;
  if (!open) return <button type="button" className="iv-bubble" onClick={() => setOpen(true)} aria-label="Llamar a IRIS" title="Llamar a IRIS"><Mic size={22} /></button>;
  return (
    <aside className="iv-panel" aria-label="IRIS">
      <header>
        <strong>IRIS</strong>
        {mac && <select value={con} onChange={(e) => setCon(e.target.value)} aria-label="Conversación">{mac.targets.map((t) => <option key={t}>{t}</option>)}</select>}
        <button type="button" className="iv-x" onClick={() => setOpen(false)} aria-label="Cerrar"><X size={18} /></button>
      </header>
      <div className="iv-log" aria-live="polite">
        {log.map((l) => <p key={l.id} className={l.who}>{l.t}</p>)}
        <span ref={end} />
      </div>
      <span className="iv-state" role="status">{status}</span>
      <div className="iv-row">
        <button ref={level} type="button" className={`iv-call${inCall ? ' on' : ''}`} onClick={call} disabled={!inCall && !(mac && mac.voice)}>
          {inCall ? <><PhoneOff size={17} /> Colgar</> : <><Mic size={17} /> Llamar</>}
        </button>
        {talking && <button type="button" className="iv-cut" onClick={() => interrupt(false)}>Cortar</button>}
        <label><input type="checkbox" checked={barge} onChange={(e) => setBarge(e.target.checked)} /> Cortar hablando</label>
      </div>
      <form onSubmit={write}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="O escríbele…" aria-label="Escribir a IRIS" enterKeyHint="send" disabled={!mac} />
        <button type="submit" disabled={!mac || !text.trim()} aria-label="Enviar"><Send size={16} /></button>
      </form>
    </aside>
  );
}
