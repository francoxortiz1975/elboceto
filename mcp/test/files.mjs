import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pendingFiles, storeFiles } from '../src/filesStore.mjs';

const backup = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'files-')), 'b.json');
const plan = { devFiles: { a: [{ path: 'x.md', hash: '1', text: 'hola' }], b: [{ path: 'y.md', hash: '2', stored: true }] } };
assert.deepStrictEqual(Object.keys(pendingFiles(plan)), ['a']);
const none = await storeFiles(async () => { throw new Error('Could not find the function public.mcp_files_set'); }, pendingFiles(plan), backup);
assert.strictEqual(none, null);
const sent = [];
const out = await storeFiles(async (name, args) => { if (args.p_item) sent.push(args); }, pendingFiles(plan), backup);
assert.deepStrictEqual(out, { a: [{ path: 'x.md', hash: '1', stored: true }] });
assert.strictEqual(sent[0].p_files[0].text, 'hola');
assert.strictEqual(JSON.parse(fs.readFileSync(backup, 'utf8')).a[0].text, 'hola');
await assert.rejects(storeFiles(async (n, args) => { if (args.p_item) throw new Error('caída'); }, pendingFiles(plan), backup));
console.log('ok   ticket files move out of the plan only after the upload');
