// Conversa fictícia com cara de conversa real, para medir a compactação da amostra:
// mensagens curtas em rajada, risadas de tamanhos variados, emojis repetidos, "bom dia" todo dia,
// algumas mensagens longas e de várias linhas. Tudo inventado. Uso: node tests/gerar-realista.mjs
import { writeFileSync } from 'node:fs';

let s = 7;
const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const pick = a => a[Math.floor(rnd() * a.length)];
const vezes = (c, min, max) => c.repeat(min + Math.floor(rnd() * (max - min + 1)));

const A = 'Marina Costa', B = 'Rafa';
const rotina = ['bom dia', 'bom diaa', 'bom dia amor', 'boa noite', 'boa noite, dorme bem', 'já acordou?', 'chegou bem?', 'cheguei', 'tô indo', 'ok', 'sim', 'blz', 'aham', 'te amo', 'te amo ❤️', 'saudade', 'dorme bem 😴', 'almoçou?', 'já comi', 'tô saindo do trabalho'];
const sujeitos = ['o ônibus', 'minha chefe', 'o cachorro do vizinho', 'a Bia', 'meu irmão', 'o porteiro', 'aquela série', 'o mercado', 'a professora de pilates', 'o gato', 'minha mãe', 'o uber', 'a reunião', 'o pessoal do trabalho', 'a tia Lúcia', 'o delivery'];
const acoes = ['atrasou de novo', 'me mandou um áudio de cinco minutos', 'latiu a noite inteira', 'esqueceu meu aniversário', 'tá impossível hoje', 'acabou do nada', 'derrubou café no teclado', 'perguntou de você', 'cancelou em cima da hora', 'me fez rir sozinha na rua', 'quer marcar um churrasco', 'dormiu no sofá', 'subiu em cima do armário', 'veio com aquela história de novo'];
const comentarios = ['não tô acreditando', 'eu avisei', 'só acontece comigo', 'você ia amar', 'a gente precisa repetir isso', 'lembrei de você na hora', 'que dia', 'me espera pra ver', 'depois te conto direito', 'isso é a sua cara', 'quero só ver', 'nunca mais faço isso', 'melhor decisão da semana', 'tô rindo até agora'];
const planos = ['vamo ver o filme hoje?', 'pizza ou japonês?', 'sábado tem a festa da Carol', 'bora viajar no feriado', 'compra pão na volta', 'preciso te contar uma coisa', 'adivinha o que eu achei', 'olha o que eu comprei', 'faz aquele macarrão de novo', 'domingo é dia de feira', 'a gente podia adotar um cachorro', 'escolhe o filme dessa vez'];
const carinho = ['você é a melhor pessoa do mundo', 'obrigada por ontem, foi perfeito', 'sorte a minha ter você', 'tô com orgulho de você', 'lembra quando a gente se perdeu em Ouro Preto', 'ainda bem que você existe', 'você me faz rir todo dia', 'melhor dia do ano foi aquele da praia'];
const emojis = ['😂', '🤣', '❤️', '🥰', '😴', '🙃', '😭', '🍕', '🐶', '👀', '🔥', '😍', '🤡', '☀️'];
const longas = [
  'gente você não vai acreditar no que aconteceu hoje, eu tava no elevador com a caixa de bolo na mão e a porta abriu no andar errado, aí entrou o diretor e eu fiquei tão nervosa que ofereci um pedaço e ele aceitou e ficou comendo do meu lado até o térreo',
  'tava pensando aqui que faz tempo que a gente não faz nada só nós dois sem celular, sem pressa, sem ninguém chamando, só andar por aí e parar onde der vontade igual naquela viagem',
  'resumo do dia:\nacordei atrasada\nperdi o ônibus\nchoveu\nesqueci o guarda-chuva\nmas achei dez reais no bolso do casaco',
];

function fala() {
  const r = rnd();
  if (r < 0.22) return pick(rotina);
  if (r < 0.34) return vezes('k', 3, 14);
  if (r < 0.38) return 'ha'.repeat(2 + Math.floor(rnd() * 5));
  if (r < 0.43) return vezes(pick(emojis), 1, 6);
  if (r < 0.62) return `${pick(sujeitos)} ${pick(acoes)}` + (rnd() < 0.3 ? ' ' + vezes(pick(emojis), 1, 4) : '') + (rnd() < 0.2 ? ' ' + vezes('k', 4, 10) : '');
  if (r < 0.76) return pick(comentarios) + (rnd() < 0.25 ? vezes('!', 2, 6) : '') + (rnd() < 0.2 ? ' ' + vezes(pick(emojis), 1, 3) : '');
  if (r < 0.86) return pick(planos);
  if (r < 0.92) return pick(carinho) + (rnd() < 0.5 ? ' ' + pick(['❤️', '🥰', '😍']) : '');
  if (r < 0.95) return pick(['nãooooo', 'simmmmm', 'aaaaaaaa', 'socorroooo', 'meu deussss', 'paraaaa']) ;
  if (r < 0.965) return pick(longas);
  if (r < 0.98) return '<Mídia oculta>';
  if (r < 0.99) return 'me manda o pix de R$ ' + (10 + Math.floor(rnd() * 90));
  return 'https://exemplo.com/' + Math.floor(rnd() * 1e6);
}

const linhas = ['01/01/2026 07:58 - As mensagens e as chamadas são protegidas com a criptografia de ponta a ponta.'];
let d = new Date(2026, 0, 1, 8, 0);
const fim = new Date(2026, 11, 8);
const p2 = n => String(n).padStart(2, '0');
while (d < fim) {
  const rajadas = 14 + Math.floor(rnd() * 30);
  for (let k = 0; k < rajadas; k++) {
    d = new Date(+d + rnd() * 22 * 60000);
    const autor = rnd() < 0.55 ? A : B;
    const n = rnd() < 0.55 ? 1 : 2 + Math.floor(rnd() * 3); // rajada: várias seguidas da mesma pessoa
    for (let j = 0; j < n; j++) {
      d = new Date(+d + rnd() * 40000);
      linhas.push(`${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())} - ${autor}: ${fala()}`);
    }
  }
  d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 7 + Math.floor(rnd() * 3), Math.floor(rnd() * 60));
}
writeFileSync(new URL('./fixtures/casal-realista.txt', import.meta.url), linhas.join('\n'));
console.log(`${linhas.length} linhas`);
