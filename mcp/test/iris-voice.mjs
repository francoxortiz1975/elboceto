import assert from 'node:assert';
import { speakable, takeSentences } from '../src/irisVoice.mjs';

assert.equal(speakable('**Hoy** tienes:\n- [TP](http://x) a las 8\n- ver https://a.com/b'), 'Hoy tienes: TP a las 8 ver un enlace');
assert.equal(speakable('Mira ```js\nx()\n``` ya'), 'Mira (el código está en pantalla) ya');
let [ready, rest] = takeSentences('Sí. Hoy tienes tres cosas. Y mañ');
assert.deepEqual(ready, ['Sí. Hoy tienes tres cosas.']); // a very short first piece waits for the next
assert.equal(rest, ' Y mañ');
assert.deepEqual(takeSentences('Son las 14.30 y aún no')[0], []); // a dot inside a number does not cut
assert.deepEqual(takeSentences('El cambio es este: ```\nconst a = 1;\n')[0], []); // waits for the code block to close
console.log('iris-voice: ok');
