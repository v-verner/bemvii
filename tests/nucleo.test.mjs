import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { parseConversa, participantes, nomeExibicao } from '../public/assets/js/parser.js';
import { calcularStats, ehMensagemDeJogo } from '../public/assets/js/stats.js';
import { montarAmostra, filtrarPeriodo, ehSensivel, enxugar, idsDoPeriodo, idsDaAmostra } from '../public/assets/js/amostra.js';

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
    assert.ok(/^\d+[A-Z] /m.test(am.texto) && !/^m\d/m.test(am.texto), 'formato da amostra');
  }
}

// Distribuição e compactação: medidas numa conversa com falas variadas (as outras duas repetem ~30 frases).
{
  const { mensagens } = parseConversa(readFileSync(new URL('./fixtures/casal-realista.txt', import.meta.url), 'utf8'));
  const fatia = (tema) => {
    const am = montarAmostra(mensagens, { tema, limite: 45000 });
    const ids = [...am.ids];
    assert.ok(am.texto.length <= 47000, 'teto estourado');
    assert.ok(am.texto.length > 40000, 'orçamento sobrando: ' + am.texto.length);
    assert.ok(!/R\$|exemplo\.com/.test(am.texto), 'dado sensível ou link na amostra');
    // cada número da amostra aponta para a fala certa do período
    const linhas = am.texto.split('\n').filter(l => /^\d/.test(l));
    assert.equal(linhas.length, am.mapa.length - 1);
    for (const l of linhas.slice(0, 200)) {
      const [, n, resto] = l.match(/^(\d+)[A-Z] (.*)$/);
      assert.ok(resto.startsWith(enxugar(mensagens[am.mapa[+n]].texto).slice(0, 20)), 'mapa desalinhado em ' + l);
    }
    assert.ok(!/k{3,}|(\p{Extended_Pictographic})\1/u.test(am.texto), 'risada ou emoji repetido sem encurtar');
    console.log(`casal-realista ${tema}: ${mensagens.length} msgs, amostra ${am.texto.length} chars, ${linhas.length} falas`);
    return { recentes: ids.filter(i => i > mensagens.length / 2).length / ids.length, inicio: ids.filter(i => i < mensagens.length * 0.1).length / ids.length, am };
  };
  const retro = fatia('retrospectiva'), amor = fatia('amor');
  assert.ok(retro.recentes > 0.6, 'retrospectiva deveria puxar o recente: ' + retro.recentes);
  assert.ok(amor.inicio > 0.08, 'amor deveria trazer o começo: ' + amor.inicio);

  // ida e volta dos ids: a IA devolve o número da amostra; o roteiro guarda "m" + posição no período
  const mapa = retro.am.mapa;
  const ida = idsDoPeriodo([{ tipo: 'conversa', mensagens: ['3', '4A', '99999'] }], mapa);
  assert.deepEqual(ida[0].mensagens, [`m${mapa[3]}`, `m${mapa[4]}`, '99999']);
  assert.deepEqual(idsDaAmostra(ida, mapa)[0].mensagens, ['3', '4', '99999']);
  assert.deepEqual(idsDoPeriodo([{ mensagens: ['m12'] }], null)[0].mensagens, ['m12']); // prévia antiga, sem mapa
}

// iPhone grava segundos e às vezes fora de ordem (mensagem que chegou atrasada): o período pode
// começar por uma fala com horário depois da seguinte. A amostra não pode quebrar por isso.
{
  let t = '[03/05/2026, 10:00:05] Ana: oi amor tudo bem com voce hoje\n[03/05/2026, 10:00:03] Bia: tudo sim e voce como esta\n';
  for (let i = 0; i < 60; i++) t += `[0${4 + (i % 5)}/05/2026, 11:${String(i).padStart(2, '0')}:00] ${i % 2 ? 'Ana' : 'Bia'}: mensagem de teste numero ${i} bem legal\n`;
  t += '[08/05/2026, 09:00:00] Ana: essa chegou atrasada e ficou no fim\n';
  const periodo = filtrarPeriodo(parseConversa(t).mensagens, '2026-05-03', '2026-05-30');
  assert.equal(periodo.length, 63);
  const am = montarAmostra(periodo);
  assert.ok(am.mapa.length > 30, 'amostra vazia com horários fora de ordem');
}

assert.equal(enxugar('kkkkkkkkkk nãooooo 😂😂😂 😂!!!!'), 'kk nãoo 😂!!');
assert.equal(enxugar('linha um\nlinha dois'), 'linha um / linha dois');
assert.ok(ehMensagemDeJogo('Termo #900 3/6 🟩🟩'));
assert.ok(ehSensivel('meu cpf é 123.456.789-00'));
assert.equal(nomeExibicao('+55 11 98765-4321', 1), 'Contato 2');
console.log('tudo certo');
