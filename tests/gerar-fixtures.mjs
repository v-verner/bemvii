// Gera conversas fictícias para teste (Android e iPhone). Nomes e falas inventados.
import { writeFileSync } from 'node:fs';

let s = 42;
const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const pick = a => a[Math.floor(rnd() * a.length)];

const A = 'Marina', B = 'Rafa';
const falas = [
  'bom diaaa ☀️', 'já acordou?', 'to morrendo de sono', 'kkkkkkkk', 'para que eu to no trabalho',
  'olha esse gato 😂😂', 'hoje tem pizza?', 'te amo ❤️', 'saudade de você', 'chegou bem?',
  'lembra quando a gente se perdeu em Ouro Preto kkkk', 'você é a melhor pessoa do mundo',
  'o ônibus atrasou DE NOVO', 'comprei aquele sorvete de pistache 🍦', 'vamo ver o filme hoje?',
  'dormi no sofá kkkk', 'sua mãe mandou beijo', 'tô indo', 'ok', 'hahahaha não acredito',
  'quem esqueceu a chave fui eu 🙃', 'o cachorro do vizinho latiu a noite toda',
  'meu número novo é 11 98765-4321', 'o exame do médico deu tudo certo', 'me manda o pix de R$ 50',
  'Wordle 1.234 3/6\n\n⬜🟨⬜⬜⬜\n🟩🟩⬜🟨⬜\n🟩🟩🟩🟩🟩', 'obrigada por ontem, foi perfeito 🥰',
  '<Mídia oculta>', 'Mensagem apagada', 'boa noite amor 😴', 'hj foi o pior dia', 'chocolate resolve 🍫',
];

function gerar(formato) {
  const linhas = [];
  let d = new Date(2025, 5, 3, 8, 0);
  const fim = new Date(2026, 11, 8);
  if (formato === 'android') linhas.push('03/06/2025 08:00 - As mensagens e as chamadas são protegidas com a criptografia de ponta a ponta.');
  while (d < fim) {
    const n = 2 + Math.floor(rnd() * 14);
    for (let k = 0; k < n; k++) {
      d = new Date(+d + rnd() * 50 * 60000);
      const autor = rnd() < 0.55 ? A : B;
      const t = pick(falas);
      const dd = String(d.getDate()).padStart(2, '0'), mm = String(d.getMonth() + 1).padStart(2, '0');
      const hh = String(d.getHours()).padStart(2, '0'), mi = String(d.getMinutes()).padStart(2, '0');
      if (formato === 'android') linhas.push(`${dd}/${mm}/${d.getFullYear()} ${hh}:${mi} - ${autor}: ${t}`);
      else linhas.push(`‎[${dd}/${mm}/${d.getFullYear()}, ${hh}:${mi}:${String(Math.floor(rnd() * 60)).padStart(2, '0')}] ${autor}: ${t === '<Mídia oculta>' ? '‎imagem ocultada' : t}`);
    }
    d = new Date(+d + (6 + rnd() * 40) * 3600000);
  }
  return linhas.join(formato === 'android' ? '\n' : '\r\n');
}

writeFileSync(new URL('./fixtures/casal-android.txt', import.meta.url), gerar('android'));
writeFileSync(new URL('./fixtures/casal-iphone.txt', import.meta.url), gerar('iphone'));
console.log('ok');
