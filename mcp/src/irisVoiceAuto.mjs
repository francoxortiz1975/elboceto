// Keeps the voice call running on this Mac: the IRIS launcher (every minute) starts it when it is not there.
// Only once an ElevenLabs key is saved. "auto": false in ~/.config/boceto-mcp/voz.json turns it off.
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const listening = (port) => new Promise((resolve) => {
  const s = net.connect({ port, host: '127.0.0.1' });
  const done = (v) => { s.destroy(); resolve(v); };
  s.once('connect', () => done(true)).once('error', () => done(false)).setTimeout(800, () => done(true));
});

export async function ensureVoice() {
  let conf = {};
  try { conf = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.config', 'boceto-mcp', 'voz.json'), 'utf8')); } catch { return false; }
  if (!conf.apiKey || conf.auto === false) return false;
  if (await listening(Number(process.env.IRIS_VOZ_PORT) || 5199)) return false;
  const log = fs.openSync(path.join(os.homedir(), 'Library', 'Logs', 'iris-voice.log'), 'a');
  const script = fileURLToPath(new URL('../dist/iris-voice.mjs', import.meta.url)); // built; same place seen from src/ and from dist/
  spawn(process.execPath, [script], { detached: true, stdio: ['ignore', log, log], env: { ...process.env, IRIS_VOZ_NO_OPEN: '1', IRIS_VOZ_AUTO: '1' } }).unref();
  return true;
}
