import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { parseConversa, participantes, nomeExibicao } from '../public/assets/js/parser.js';
import { calcularStats, ehMensagemDeJogo } from '../public/assets/js/stats.js';
import { montarAmostra, ehSensivel } from '../public/assets/js/amostra.js';

for (const arq of ['casal-android.txt', 'casal-iphone.txt']) {
  const txt = readFileSync(new URL('./fixtures/' + arq, import.meta.url), 'utf8');
  const { mensagens, formato } = parseConversa(txt);
  assert.ok(mensagens.length > 1000, arq + ': poucas mensagens ' + mensagens.length);
  assert.deepEqual(participantes(mensagens).map(p => p.autor).sort(), ['Marina', 'Rafa']);
  assert.ok(mensagens.some(m => m.texto.includes('🟩🟩🟩🟩🟩')), 'mensagem em várias linhas');

  const st = calcularStats(mensagens);
  const emojis = st.emojis_top.valor.map(e => e.emoji);
  assert.ok(!emojis.some(e => /🟩|🟨|⬜/u.test(e)), 'quadrado no ranking: ' + emojis.join(' '));

  for (const tema of ['retrospectiva', 'amor']) {
    const am = montarAmostra(mensagens, { tema, limite: 45000 });
    assert.ok(am.texto.length <= 47000, 'teto estourado');
    assert.ok(!/98765|R\$|exame do m[ée]dico|Wordle/.test(am.texto), 'dado sensível na amostra');
    const ids = [...am.ids], meio = mensagens.length / 2;
    const recentes = ids.filter(i => i > meio).length / ids.length;
    const inicio = ids.filter(i => i < mensagens.length * 0.1).length / ids.length;
    console.log(`${arq} ${formato} ${tema}: ${mensagens.length} msgs, amostra ${am.texto.length} chars, recente ${(recentes * 100).toFixed(0)}%, começo ${(inicio * 100).toFixed(0)}%, emojis ${emojis.join('')}`);
    if (tema === 'retrospectiva') assert.ok(recentes > 0.6, 'retrospectiva deveria puxar o recente');
    if (tema === 'amor') assert.ok(inicio > 0.08, 'amor deveria trazer o começo');
  }
}

assert.ok(ehMensagemDeJogo('Termo #900 3/6 🟩🟩'));
assert.ok(ehSensivel('meu cpf é 123.456.789-00'));
assert.equal(nomeExibicao('+55 11 98765-4321', 1), 'Contato 2');
console.log('tudo certo');
