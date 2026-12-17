// Ticket files live in the dev_files table (supabase/dev_files.sql); the plan keeps only their names and hashes.
// Until that SQL has been run, everything stays in the plan as before.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const heavy = (f) => f.text !== undefined || f.b64 !== undefined;
export const light = ({ text, b64, ...f }) => (text !== undefined || b64 !== undefined ? { ...f, stored: true } : f);

// What still has its content in the plan, plus what was just read from disk (which wins).
export function pendingFiles(plan, found = {}) {
  const old = Object.entries(plan.devFiles || {}).filter(([, list]) => list.some(heavy));
  return { ...Object.fromEntries(old), ...found };
}

// Returns { [itemId]: lightList } once every list is safely in the table, or null if the table is not there yet.
export async function storeFiles(call, lists, backupFile = path.join(os.homedir(), '.config', 'boceto-mcp', 'devfiles-backup.json')) {
  try { await call('mcp_files_set', { p_item: null, p_files: [] }); } catch (e) {
    if (/could not find the function|PGRST202|does not exist/i.test(e.message)) return null;
    throw e;
  }
  let kept = {};
  try { kept = JSON.parse(fs.readFileSync(backupFile, 'utf8')); } catch { /* first time */ }
  const out = {};
  for (const [item, list] of Object.entries(lists)) {
    // a list that is already light has nothing to upload, and uploading it would erase the stored content
    if (!list.some(heavy)) { out[item] = list; continue; }
    kept[item] = list;
    fs.mkdirSync(path.dirname(backupFile), { recursive: true, mode: 0o700 });
    fs.writeFileSync(backupFile, JSON.stringify(kept), { mode: 0o600 });
    await call('mcp_files_set', { p_item: item, p_files: list });
    out[item] = list.map(light);
  }
  return out;
}
