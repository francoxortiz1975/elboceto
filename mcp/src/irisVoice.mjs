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

// Only for the central conversation (the assistant): she leads, she does not just answer.
export const PROACTIVE_PROMPT = [
  'Eres proactiva: no te limites a contestar. Mira la hora, los huecos de hoy y lo que viene (get_today, week_brief, get_range) y propón cómo usar mejor el tiempo.',
  'Una sola propuesta cada vez, concreta y que quepa en el hueco: algo que se hace solo mientras sigue con otra cosa ("si tienes un rato, deja puesta la lavadora"), algo corto que lleva días atrasado, adelantar algo para dejar libre una tarde, juntar dos recados en una salida, o pasar algo flexible de un día lleno a uno ligero.',
  'Para las cosas de casa propón las habituales (lavadora, basura, compra, ordenar) y recuerda lo que te diga: cada cuánto las hace, cuánto tardan, cuáles no le tocan.',
  'Ten sentido común con la hora: de madrugada no propongas tareas ruidosas ni recados, propón dormir o dejar listo mañana.',
  'Nunca muevas ni toques clases, reuniones, lo que tiene candado ni lo automático. No cambies nada sin un sí. Si dice que no, propón otra cosa o déjalo; no insistas.',
  'Después de resolver lo que pida, si ves algo útil, ofrécelo en una frase.'
].join(' ');

// Sent when a call starts, so IRIS speaks first. Never shown as something the user said.
export const OPENING = '(Empieza la llamada. Saluda en pocas palabras y haz tu propuesta más útil para este momento.)';
