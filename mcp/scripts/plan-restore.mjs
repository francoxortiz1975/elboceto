// Puts a daily copy of the plan back in the cloud.
//   npm run plan:restore                       lists the copies on this Mac
//   npm run plan:restore -- <file>             shows what that copy holds, changes nothing
//   npm run plan:restore -- <file> --si        replaces the cloud plan with it (the current one is saved aside first)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { loadConfig, readPlan, writePlan } from '../src/cloud.mjs';
import { backupDir, listBackups, readBackup } from '../src/planBackup.mjs';

const dir = backupDir();
const [name, flag] = process.argv.slice(2);
const say = (p) => `${p.items.length} bloques, ${p.areas.length} áreas, ${((p.school || {}).courses || []).length} cursos, ${(p.goals || []).length} objetivos`;
if (!name) {
  const list = listBackups(dir);
  console.log(list.length ? list.map((f) => `${f}  ·  ${say(readBackup(path.join(dir, f)))}`).join('\n') : 'Todavía no hay copias.');
  process.exit(0);
}
const file = fs.existsSync(name) ? name : path.join(dir, name);
const copy = readBackup(file);
const cfg = loadConfig();
const { plan, stamp } = await readPlan(cfg);
console.log(`Copia:      ${say(copy)}\nNube ahora: ${say(plan)}`);
if (flag !== '--si') { console.log('\nNo he cambiado nada. Para restaurar, repite el comando añadiendo --si'); process.exit(0); }
const aside = path.join(dir, `antes-de-restaurar-${new Date().toISOString().replace(/[:.]/g, '-')}.json.gz`);
fs.writeFileSync(aside, zlib.gzipSync(Buffer.from(JSON.stringify(plan))), { mode: 0o600 });
await writePlan(cfg, copy, stamp);
try { fs.unlinkSync(path.join(dir, 'index.json')); } catch { /* none */ }
console.log(`\nRestaurado. Lo que había en la nube quedó guardado en ${aside}`);
