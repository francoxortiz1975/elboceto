// The Mac's end of the road to the app: listens on the secret channel and hands each sentence to the voice server.
// The same limits apply as on the local page; whoever can read your plan is the only one who can find the channel.
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { loadConfig, readPlan, writePlan } from './cloud.mjs';
import { split, makeJoiner, channelName } from '../../src/lib/voiceRelay.js';

async function secretOf(cfg) {
  if (process.env.IRIS_VOZ_CANAL) return process.env.IRIS_VOZ_CANAL; // tests use their own channel
  for (let attempt = 0; ; attempt++) {
    const { plan, stamp } = await readPlan(cfg);
    if (plan.voice && plan.voice.channel) return plan.voice.channel;
    const channel = randomBytes(24).toString('hex');
    try { await writePlan(cfg, { ...plan, voice: { ...(plan.voice || {}), channel } }, stamp); return channel; } // only this key is added
    catch (e) { if (!e.conflict || attempt === 2) throw e; }
  }
}

export function startRelay({ hello, turn, quiet, hangUp, log }) {
  let client = null;
  let channel = null;
  let secret = '';
  let readAt = 0;
  const join = makeJoiner();
  const send = (m) => channel && channel.send({ type: 'broadcast', event: 'mac', payload: m });
  const sendEvent = (id, m) => {
    if (!m.audio) { send({ t: 'ev', id, m }); return; }
    const parts = split(m.audio);
    parts.forEach((data, part) => send({ t: 'ev', id, m: { audio: data, part, parts: parts.length } }));
  };
  const onMessage = async ({ payload: m }) => {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'hola') send({ t: 'aqui', ...hello() });
    else if (m.t === 'callar') quiet();
    else if (m.t === 'colgar') hangUp();
    else if (m.t === 'turno') {
      const id = String(m.id || '').slice(0, 40);
      const data = join(id, m.part, Math.min(Number(m.parts) || 1, 60), String(m.data || ''));
      if (data === null) return;
      await turn({ con: String(m.con || ''), kind: m.kind, type: String(m.type || ''), data }, (ev) => sendEvent(id, ev));
      send({ t: 'fin', id });
    }
  };
  const connect = async () => {
    try {
      const cfg = loadConfig();
      const down = !channel || ['closed', 'errored'].includes(channel.state);
      if (!down && Date.now() - readAt < 600000) return; // the plan is only looked at again every 10 minutes
      const next = await secretOf(cfg);
      readAt = Date.now();
      if (next === secret && !down) return;
      if (client) await client.removeAllChannels();
      client = client || createClient(cfg.url, cfg.key, { auth: { persistSession: false, autoRefreshToken: false } });
      secret = next;
      channel = client.channel(channelName(secret), { config: { broadcast: { self: false } } });
      channel.on('broadcast', { event: 'app' }, onMessage).subscribe((s) => { if (s === 'SUBSCRIBED') log('Escuchando también a la app (computador y teléfono).'); });
    } catch (e) { log(`Sin conexión con la app todavía: ${e.message}`); }
  };
  connect();
  setInterval(connect, 60000);
}
