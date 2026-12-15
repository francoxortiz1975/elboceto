// Pure helpers of the IRIS voice call: what of a written answer is read aloud, and when a sentence is ready to be read.
export const SPOKEN_MAX = 700; // characters read aloud per turn (credits); the rest stays on screen
export const FIRST_MIN = 20; // shorter pieces wait for the next sentence, so the voice does not stutter

export const speakable = (text) => String(text || '')
  .replace(/```[\s\S]*?```/g, ' (el código está en pantalla) ')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/https?:\/\/\S+/g, 'un enlace')
  .replace(/^\s*(?:[-*•]|#{1,6}|\d+\.)\s+/gm, '')
  .replace(/[*_`|>#]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

// Takes the streamed text so far and returns [sentences ready to be read, what is left].
export function takeSentences(buffer) {
  const out = [];
  let rest = buffer;
  for (;;) {
    if ((rest.match(/```/g) || []).length % 2) break; // inside a code block
    const re = /[.!?…:](?=\s)|\n/g;
    let cut = -1;
    let m;
    while ((m = re.exec(rest))) { if (m.index + 1 >= FIRST_MIN) { cut = m.index + 1; break; } }
    if (cut < 0) break;
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  return [out, rest];
}

export const VOICE_PROMPT = [
  'Estás en una llamada de voz con el usuario: lo que escribas se lee en voz alta y lo que recibes es su voz pasada a texto (puede traer errores; si algo importante no se entiende, pregunta).',
  'Te llamas IRIS. Responde en español, como hablando: una a tres frases cortas, sin listas, tablas, markdown, rutas largas ni identificadores.',
  'Si vas a usar herramientas y puede tardar, di primero en una frase corta qué vas a mirar.',
  'Las tareas marcadas como AUTOMÁTICA las hace IRIS sola: no son cosas que el usuario tenga que hacer. No las mezcles con las suyas; como mucho di aparte cuántas hay, salvo que pregunte por ellas.',
  'Antes de borrar algo, o de un cambio grande, dilo y espera a que el usuario diga que sí.'
].join(' ');
