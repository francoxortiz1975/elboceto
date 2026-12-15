// The road between the app (computer or phone) and the voice on the Mac: a Supabase realtime channel whose secret name lives in
// the person's own plan (plan.voice.channel). Nothing is stored; long audio travels in pieces.
export const CHUNK = 120000; // characters per message, well under the realtime limit
export const channelName = (secret) => `voz:${secret}`;

export const split = (data) => Array.from({ length: Math.max(1, Math.ceil((data || '').length / CHUNK)) }, (_, i) => (data || '').slice(i * CHUNK, (i + 1) * CHUNK));

// Collects the pieces of one thing; returns the whole when the last one arrives, else null.
export function makeJoiner() {
  const held = new Map();
  return (key, part, parts, data) => {
    if (!parts || parts === 1) return data || '';
    const list = held.get(key) || Array(parts).fill(null);
    list[part] = data;
    if (list.some((x) => x === null)) { held.set(key, list); return null; }
    held.delete(key);
    return list.join('');
  };
}
