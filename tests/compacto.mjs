// Experimento: quanto um formato compacto da amostra economiza, contando tokens de verdade.
// Uso: node tests/compacto.mjs tests/fixtures/casal-android.txt
import { readFileSync } from 'node:fs';
import { parseConversa } from '../public/assets/js/parser.js';
import { montarAmostra } from '../public/assets/js/amostra.js';

const arq = process.argv[2] || 'tests/fixtures/casal-android.txt';
const chave = readFileSync(new URL('../.env', import.meta.url), 'utf8').match(/^ANTHROPIC_API_KEY=['"]?([^'"\r\n]+)/m)[1];
const { mensagens } = parseConversa(readFileSync(arq, 'utf8'));
const atual = montarAmostra(mensagens, { tema: 'retrospectiva', limite: 40000 });

const RISADA_SO = /^\s*(k{3,}|(ha){2,}h?|(rs){2,}|hu(eh|e){2,}|kkk+)\s*[!😂🤣]*\s*$/i;
const VAZIA = /^(ok|okk|blz|beleza|sim|s|n|não|nao|ss|aham|uhum|tá|ta|tô indo|to indo|indo|👍|❤️)\.?$/i;

function compacta(ids) {
  const autores = [...new Set(ids.map(i => mensagens[i].autor))];
  const sigla = Object.fromEntries(autores.map((a, k) => [a, String.fromCharCode(65 + k)]));
  const linhas = ['Pessoas: ' + autores.map(a => `${sigla[a]} = ${a}`).join(', ')];
  let dia = '', anterior = -2;
  for (let k = 0; k < ids.length; k++) {
    const i = ids[k], m = mensagens[i];
    // Risada sozinha vira marca na fala anterior: mostra o que fez rir sem gastar uma linha.
    if (RISADA_SO.test(m.texto) && k > 0 && ids[k - 1] === i - 1) { linhas[linhas.length - 1] += ` [${sigla[m.autor]} riu]`; anterior = i; continue; }
    if (VAZIA.test(m.texto.trim())) { anterior = i; continue; }
    const d = m.data, chaveDia = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(2)}`;
    if (chaveDia !== dia) { linhas.push(`== ${chaveDia}`); dia = chaveDia; }
    else if (i !== anterior + 1) linhas.push('…');
    linhas.push(`${i.toString(36)} ${sigla[m.autor]}: ${m.texto.replace(/\n/g, ' / ')}`);
    anterior = i;
  }
  return linhas.join('\n');
}

async function tokens(texto) {
  const r = await fetch('https://api.anthropic.com/v1/messages/count_tokens', {
    method: 'POST',
    headers: { 'x-api-key': chave, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'claude-opus-5-5', messages: [{ role: 'user', content: texto }] }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(JSON.stringify(j).slice(0, 200));
  return j.input_tokens;
}

const ids = [...atual.ids].sort((a, b) => a - b);
const mesmoConteudo = compacta(ids);

// Com o mesmo teto de caracteres, o formato compacto cabe mais conversa.
let maior = montarAmostra(mensagens, { tema: 'retrospectiva', limite: 70000 });
let idsMaior = [...maior.ids].sort((a, b) => a - b);
let texto40 = compacta(idsMaior);
for (let lim = 70000; texto40.length > 40000 && lim > 40000; lim -= 3000) {
  maior = montarAmostra(mensagens, { tema: 'retrospectiva', limite: lim });
  idsMaior = [...maior.ids].sort((a, b) => a - b);
  texto40 = compacta(idsMaior);
}

const [tAtual, tCompacto, t40] = await Promise.all([tokens(atual.texto), tokens(mesmoConteudo), tokens(texto40)]);
const pct = (a, b) => `${Math.round((1 - a / b) * 100)}%`;
console.log(`formato atual:            ${atual.texto.length} chars, ${tAtual} tokens, ${ids.length} mensagens`);
console.log(`compacto, mesmo conteúdo: ${mesmoConteudo.length} chars, ${tCompacto} tokens (−${pct(tCompacto, tAtual)})`);
console.log(`compacto, teto 40 mil:    ${texto40.length} chars, ${t40} tokens, ${idsMaior.length} mensagens (+${Math.round((idsMaior.length / ids.length - 1) * 100)}% de conversa)`);
console.log('\nexemplo:\n' + mesmoConteudo.split('\n').slice(0, 14).join('\n'));
