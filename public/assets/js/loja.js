// Loja de créditos: pacotes → dados → Pix (ou cartão) → créditos na conta. E "Já comprei" (link por e-mail).
// O preço mostrado aqui é só vitrine: quem cobra é o servidor.
import { tokenRobo } from './robo.js?v=dev';
import { ocupar, etapa } from './botao.js?v=dev';
import { medir, etiqueta } from './medir.js?v=dev';
export const PACOTES = [
  { id: 1, creditos: 1, valor: 6.90, nome: '1 vídeo' },
  { id: 3, creditos: 3, valor: 14.90, nome: '3 vídeos', selo: 'mais pedido' },
  { id: 6, creditos: 6, valor: 24.90, nome: '6 vídeos', selo: 'melhor preço' },
];
const reais = v => 'R$ ' + v.toFixed(2).replace('.', ',');
// Pacote no formato dos eventos de comércio do GA4.
const item = p => ({ item_id: 'pack_' + p.id, item_name: p.nome, price: p.valor, quantity: 1 });
const carrinho = p => ({ items: [item(p)], value: p.valor, currency: 'BRL' });
const TIPO_PAGAMENTO = { pix: 'pix', cartao: 'card' };

// Compras pagas que o servidor ainda não viu medidas (Conta::estado → a_medir). Um purchase por pedido; só depois de
// entregue à medição o servidor marca como medido. Sem consentimento, nada sai e nada é marcado.
const medidos = new Set();
export function medirCompras(lista) {
  if (!Array.isArray(lista) || !ctx) return;
  const feitos = [];
  for (const c of lista) {
    if (medidos.has(c.pedido)) continue;
    const p = PACOTES.find(x => x.id === c.pacote);
    if (!p) continue;
    const ok = medir('purchase', { transaction_id: c.pedido, value: c.valor, currency: 'BRL', payment_type: TIPO_PAGAMENTO[c.metodo] || 'pix', items: [{ ...item(p), price: c.valor }] });
    if (!ok) return; // sem consentimento (ou medição desligada): fica para quando houver
    medidos.add(c.pedido);
    feitos.push(c.pedido);
  }
  if (!feitos.length) return;
  etiqueta('comprou', 'sim');
  api('conta.php', { acao: 'medido', pedidos: feitos }).catch(() => {});
}

let ctx = null; // { dispositivo, aoAtualizar(j) }
const $ = id => document.getElementById(id);
const dlg = () => $('loja');

export function iniciarLoja(c) {
  ctx = c;
  desenharPacotes();
  $('loja-fechar').addEventListener('click', () => fechar(false));
  dlg().addEventListener('cancel', e => { e.preventDefault(); fechar(false); });
  dlg().addEventListener('click', e => { if (e.target === dlg()) fechar(false); });
  document.querySelectorAll('#loja [data-ir]').forEach(b => b.addEventListener('click', () => mostrar(b.dataset.ir)));
  document.querySelectorAll('#loja-metodo button').forEach(b => b.addEventListener('click', () => escolherMetodo(b.dataset.v)));
  $('loja-form').addEventListener('submit', pagar);
  $('loja-entrar-form').addEventListener('submit', pedirLink);
  $('pix-copiar').addEventListener('click', copiarPix);
  $('pix-simular').addEventListener('click', async () => { const s = ocupar($('pix-simular'), 'Simulando…'); await consultar('simular'); s(); });
  mascaras();
  retomarPedido();
}

// Pagamento pendente sobrevive à recarga da aba (voltar do app do banco): guarda só o código do pedido,
// e ao abrir a página confere com o servidor se ele já foi pago.
const CHAVE_PEDIDO = 'benvii-pedido';
function lembrarPedido(id) {
  try {
    if (id) localStorage.setItem(CHAVE_PEDIDO, JSON.stringify({ id, ts: Date.now() }));
    else localStorage.removeItem(CHAVE_PEDIDO);
  } catch { /* armazenamento bloqueado */ }
}
async function retomarPedido() {
  let salvo = null;
  try { salvo = JSON.parse(localStorage.getItem(CHAVE_PEDIDO) || 'null'); } catch { /* nada */ }
  if (!salvo?.id || Date.now() - salvo.ts > 24 * 60 * 60 * 1000) return lembrarPedido(null);
  // Até uns 10 minutos, de 15 em 15 s. Abrir a loja de novo encerra esta espera.
  for (let n = 0; n < 40 && !dlg().open; n++) {
    try {
      const j = await api('compra.php', { acao: 'status', pedido: salvo.id });
      if (j.status === 'pago') { lembrarPedido(null); ctx.aoPagar?.(j); return; }
      if (!['pendente', 'incerto'].includes(j.status)) return lembrarPedido(null);
    } catch (err) {
      if (err.status === 404) return lembrarPedido(null);
    }
    await new Promise(r => setTimeout(r, 15000));
  }
}

let resolver = null, pacote = PACOTES[1], metodo = 'pix', pedido = null, timer = null, comprou = false, telaAtual = 'pacotes';

/** Abre a loja. Resolve true quando a compra entra (créditos na conta), false se a pessoa fechar. */
export function abrirLoja({ tela = 'pacotes', motivo = '', origem = 'chip' } = {}) {
  comprou = false;
  etiqueta('etapa', 'loja');
  if (tela === 'pacotes') medir('view_item_list', { item_list_name: 'loja', trigger: origem, items: PACOTES.map(item) });
  $('loja-motivo').textContent = motivo;
  $('loja-motivo').hidden = !motivo;
  mostrar(tela);
  if (!dlg().open) dlg().showModal();
  return new Promise(r => { resolver = r; });
}

function fechar(ok) {
  clearInterval(timer); timer = null;
  if (dlg().open && !ok && !comprou) medir('shop_close', { last_screen: telaAtual });
  if (dlg().open) dlg().close();
  resolver?.(ok || comprou); resolver = null; // pagou e fechou no X: a compra vale do mesmo jeito
}

function mostrar(tela) {
  telaAtual = tela;
  if (tela === 'dados') medir('begin_checkout', carrinho(pacote));
  document.querySelectorAll('#loja .tela-loja').forEach(t => { t.hidden = t.dataset.tela !== tela; });
  $('loja-titulo').textContent = { pacotes: 'Escolha seu pacote', dados: 'Seus dados', pix: 'Pague com Pix', pronto: 'Pronto! 🎉', entrar: 'Já comprei' }[tela] || '';
  if (tela !== 'pix') { clearInterval(timer); timer = null; }
  const foco = document.querySelector(`#loja .tela-loja[data-tela="${tela}"] input, #loja .tela-loja[data-tela="${tela}"] button`);
  if (tela !== 'pacotes') setTimeout(() => foco?.focus(), 50);
}

function desenharPacotes() {
  const ul = $('loja-pacotes');
  ul.replaceChildren(...PACOTES.map(p => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pacote'; b.dataset.id = p.id;
    b.innerHTML = `<span class="pacote-nome"></span><span class="pacote-preco"></span><span class="pacote-cada"></span>`;
    b.querySelector('.pacote-nome').textContent = p.nome;
    b.querySelector('.pacote-preco').textContent = reais(p.valor);
    b.querySelector('.pacote-cada').textContent = p.creditos > 1 ? `${reais(p.valor / p.creditos)} por vídeo` : 'para este vídeo';
    if (p.selo) { const s = document.createElement('span'); s.className = 'pacote-selo'; s.textContent = p.selo; b.append(s); }
    b.addEventListener('click', () => {
      pacote = p;
      medir('select_item', { item_list_name: 'loja', ...carrinho(p) });
      medir('add_to_cart', carrinho(p));
      $('loja-resumo').textContent = `${p.nome} · ${reais(p.valor)}`;
      $('loja-pagar').textContent = metodo === 'pix' ? `Gerar Pix de ${reais(p.valor)}` : `Pagar ${reais(p.valor)}`;
      mostrar('dados');
    });
    return b;
  }));
}

function escolherMetodo(v) {
  metodo = v;
  document.querySelectorAll('#loja-metodo button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
  $('loja-cartao').hidden = v !== 'cartao';
  $('loja-cartao').querySelectorAll('input').forEach(i => { i.disabled = v !== 'cartao'; });
  $('loja-pagar').textContent = v === 'pix' ? `Gerar Pix de ${reais(pacote.valor)}` : `Pagar ${reais(pacote.valor)}`;
}

function mascaras() {
  const so = (el, fmt) => el.addEventListener('input', () => { el.value = fmt(el.value.replace(/\D/g, '')); });
  so($('loja-cpf'), d => d.slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2'));
  so($('cartao-numero'), d => d.slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 '));
  so($('cartao-validade'), d => d.slice(0, 4).replace(/(\d{2})(\d)/, '$1/$2'));
  so($('cartao-cvv'), d => d.slice(0, 4));
}

function erroCampo(texto, campo) {
  $('loja-erro').textContent = texto;
  $('loja-erro').hidden = !texto;
  document.querySelectorAll('#loja [aria-invalid]').forEach(i => i.removeAttribute('aria-invalid'));
  const el = campo && ($(`loja-${campo}`) || $(campo));
  if (el) { el.setAttribute('aria-invalid', 'true'); el.focus(); }
}

async function api(arquivo, corpo) {
  const r = await fetch('api/' + arquivo, { method: 'POST', headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' }, body: JSON.stringify({ dispositivo: ctx.dispositivo, ...corpo }) });
  const j = await r.json().catch(() => ({ mensagem: 'Sem resposta do servidor.' }));
  if ('saldo' in j) ctx.aoAtualizar(j);
  if (!r.ok) throw Object.assign(new Error(j.mensagem || 'Algo deu errado. Tente de novo.'), { campo: j.campo, status: r.status });
  return j;
}

const CAMPOS_ERRO = ['nome', 'email', 'cpf', 'cartao-numero', 'cartao-validade', 'cartao-cvv', 'cartao-nome'];

async function pagar(e) {
  e.preventDefault();
  erroCampo('');
  const bt = $('loja-pagar');
  const soltar = ocupar(bt, 'Verificando…');
  try {
    const robo = await tokenRobo('compra');
    etapa(bt, metodo === 'pix' ? 'Gerando o Pix…' : 'Falando com o banco…');
    const j = await api('compra.php', {
      acao: 'criar', pacote: pacote.id, metodo, robo,
      nome: $('loja-nome').value, email: $('loja-email').value, cpf: $('loja-cpf').value,
      cartao: metodo === 'cartao' ? { numero: $('cartao-numero').value, validade: $('cartao-validade').value, cvv: $('cartao-cvv').value, nome: $('cartao-nome').value } : undefined,
    });
    pedido = j.pedido;
    lembrarPedido(pedido);
    medir('add_payment_info', { payment_type: TIPO_PAGAMENTO[metodo], ...carrinho(pacote) });
    if (metodo === 'cartao') {
      // Os dados do cartão saem da tela assim que a cobrança volta.
      ['cartao-numero', 'cartao-validade', 'cartao-cvv'].forEach(id => { $(id).value = ''; });
      if (j.status === 'pago') return concluir(j);
      // Em análise: o webhook confirma depois; seguimos consultando.
      $('pix-qr').hidden = true; $('pix-copia').hidden = true;
      $('pix-aguardando').textContent = 'O banco está analisando o cartão. Pode levar alguns minutos.';
      mostrar('pix'); vigiar();
      return;
    }
    $('pix-qr').src = j.qr_imagem; $('pix-qr').hidden = !j.qr_imagem;
    $('pix-texto').value = j.qr_texto; $('pix-copia').hidden = false;
    $('pix-valor').textContent = reais(j.valor);
    $('pix-simular').hidden = !j.sandbox;
    $('pix-aguardando').textContent = 'Esperando o pagamento… esta tela atualiza sozinha.';
    mostrar('pix'); vigiar();
    medir('pix_shown', { value: pacote.valor });
  } catch (err) {
    medir('checkout_error', { field: CAMPOS_ERRO.includes(err.campo) ? err.campo : err.status === 403 ? 'robo' : err.status === 429 ? 'limite' : 'gateway' });
    erroCampo(err.message, err.campo);
  } finally {
    soltar();
  }
}

function vigiar() {
  clearInterval(timer);
  const ate = Date.now() + 20 * 60 * 1000;
  timer = setInterval(() => { if (Date.now() > ate) { clearInterval(timer); return; } consultar('status'); }, 4000);
}

let consultando = false;
async function consultar(acao) {
  if (!pedido || consultando) return;
  consultando = true;
  try {
    const j = await api('compra.php', { acao, pedido });
    if (j.status === 'pago') concluir(j);
    else if (['cancelado', 'estornado'].includes(j.status)) { clearInterval(timer); lembrarPedido(null); $('pix-aguardando').textContent = 'Esse pagamento foi cancelado. Feche e tente de novo.'; }
  } catch { /* rede instável: a próxima rodada tenta de novo */ } finally { consultando = false; }
}

function concluir(j) {
  clearInterval(timer); timer = null;
  comprou = true;
  lembrarPedido(null);
  $('pronto-texto').textContent = `${j.creditos} ${j.creditos === 1 ? 'crédito entrou' : 'créditos entraram'} na sua conta (${j.email}). Agora você tem ${j.saldo}.`;
  mostrar('pronto');
  $('pronto-seguir').onclick = () => fechar(true);
}

async function copiarPix() {
  const t = $('pix-texto');
  medir('pix_copy');
  try { await navigator.clipboard.writeText(t.value); } catch { t.select(); document.execCommand('copy'); }
  $('pix-copiar').textContent = 'Copiado! Cole no app do banco';
  setTimeout(() => { $('pix-copiar').textContent = 'Copiar código Pix'; }, 3000);
}

async function pedirLink(e) {
  e.preventDefault();
  const bt = e.submitter || e.target.querySelector('button[type=submit]');
  const soltar = ocupar(bt, 'Verificando…');
  try {
    const robo = await tokenRobo('link');
    etapa(bt, 'Enviando o link…');
    const j = await api('conta.php', { acao: 'recuperar', email: $('entrar-email').value, robo });
    $('entrar-msg').textContent = j.mensagem;
    medir('login_link_request');
  } catch (err) {
    $('entrar-msg').textContent = err.message;
  } finally {
    $('entrar-msg').hidden = false;
    soltar();
  }
}

/** Link do e-mail (?entrar=...): liga este aparelho à conta e limpa a URL. */
export async function entrarPeloLink() {
  const busca = new URLSearchParams(location.search);
  const convite = busca.get('convite');
  if (convite) {
    history.replaceState(null, '', location.pathname);
    try {
      const j = await api('conta.php', { acao: 'convite', token: convite });
      medir('invite_used', { credits: j.ganhou });
      return `Você ganhou ${j.ganhou} ${j.ganhou === 1 ? 'vídeo' : 'vídeos'} de presente! Envie a conversa e gere o seu. Os créditos ficam neste celular.`;
    } catch (err) {
      return err.message;
    }
  }
  const token = busca.get('entrar');
  if (!token) return null;
  history.replaceState(null, '', location.pathname);
  try {
    const j = await api('conta.php', { acao: 'entrar', token });
    medir('login_link_used');
    return `Pronto! Você entrou como ${j.email}. Saldo: ${j.saldo} ${j.saldo === 1 ? 'crédito' : 'créditos'}.`;
  } catch (err) {
    return err.message;
  }
}
