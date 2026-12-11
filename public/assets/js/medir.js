// Medição (GA4 + Clarity). Regras em docs/MEDICAO.md:
// - nada carrega sem o aceite da pessoa, nem antes de iniciarMedicao() (chamada depois que o link de entrada saiu da URL);
// - só opções fixas e números saem daqui: o filtro abaixo barra e-mail, CPF, nome e texto de conversa;
// - medir() nunca lança erro e nunca é esperada com await.
const GA_ID = 'G-YKDYM433YY';     // vazio = GA4 desligado
const CLARITY_ID = 'zqz9w0rrke';  // vazio = Clarity desligado

// Fora do site de verdade (localhost, túnel de teste) fica desligado, para não sujar os números.
// Para testar: localStorage.setItem('benvii-medicao-teste', '1') e recarregar. Os eventos saem em modo de depuração (DebugView).
const SITES = ['bemvii.com.br', 'www.bemvii.com.br'];
const CHAVE = 'benvii-medicao';
const ler = k => { try { return localStorage.getItem(k); } catch { return null; } };
const TESTE = !SITES.includes(location.hostname) && ler('benvii-medicao-teste') === '1';
const LIGADO = !!(GA_ID || CLARITY_ID) && (SITES.includes(location.hostname) || TESTE);

let escolha = LIGADO ? ler(CHAVE) : null; // 'sim', 'nao' ou null (ainda não escolheu)
let iniciado = false;   // iniciarMedicao() já rodou: a URL está limpa
let carregado = false;  // GA e Clarity já foram pedidos
let fila = [];          // eventos de quem já aceitou, feitos antes de iniciarMedicao()
const ouvintes = [];

// ---------- filtro ----------

const RE_PEDIDO = /^[a-f0-9]{24}$/; // código do pedido (transaction_id): aleatório, não é dado pessoal
function valorSeguro(v) {
  if (typeof v === 'number') return Number.isFinite(v);
  if (typeof v === 'boolean') return true;
  // 5 dígitos no total (e não só seguidos): assim CPF, telefone e cartão escritos com pontos e traços também ficam de fora.
  return typeof v === 'string' && v.length > 0 && v.length <= 40 && !v.includes('@') && (v.match(/\d/g) || []).length < 5;
}
/** Devolve só o que pode sair: número, booleano ou texto curto (até 40 letras) sem "@" e com menos de 5 dígitos. */
export function filtrar(params) {
  const limpo = {};
  if (!params || typeof params !== 'object') return limpo;
  for (const [k, v] of Object.entries(params)) {
    if (k === 'items' && Array.isArray(v)) {
      limpo.items = v.slice(0, 6).map(item => filtrar({ ...item, items: undefined }));
    } else if (k === 'transaction_id') {
      if (typeof v === 'string' && RE_PEDIDO.test(v)) limpo[k] = v;
    } else if (valorSeguro(v)) {
      limpo[k] = v;
    }
  }
  return limpo;
}

// ---------- API ----------

/** Registra um evento. Devolve true se foi entregue às ferramentas (ou vai ser, assim que carregarem). */
export function medir(evento, params = {}) {
  try {
    if (!LIGADO || escolha !== 'sim' || !/^[a-z][a-z0-9_]{0,39}$/.test(evento)) return false;
    const limpo = filtrar(params);
    if (!iniciado) { fila.push(['evento', evento, limpo]); return true; }
    enviar(evento, limpo);
    return true;
  } catch { return false; }
}

/** Etiqueta do Clarity para filtrar gravações (valores fixos: etapa, comprou, so_ajuda). */
export function etiqueta(chave, valor) {
  try {
    if (!LIGADO || escolha !== 'sim' || !CLARITY_ID || !valorSeguro(valor)) return;
    if (!iniciado) { fila.push(['etiqueta', chave, valor]); return; }
    window.clarity?.('set', chave, String(valor));
  } catch { /* medição nunca quebra o site */ }
}

/** Avisa quando a pessoa aceita (para medir o que ficou esperando, como uma compra já paga). */
export function aoConsentir(fn) { ouvintes.push(fn); }

/** Liga a medição nesta página. Chamar só depois que a URL estiver limpa (entrarPeloLink). */
export function iniciarMedicao() {
  try {
    if (iniciado) return;
    iniciado = true;
    document.querySelectorAll('[data-cookies]').forEach(b => {
      b.hidden = !LIGADO;
      b.addEventListener('click', () => mostrarAviso(true));
    });
    if (!LIGADO) return;
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = 'assets/css/medir.css?v=dev';
    document.head.append(l);
    ligarPagina();
    if (escolha === 'sim') carregar();
    else if (escolha !== 'nao') mostrarAviso(false);
  } catch { /* medição nunca quebra o site */ }
}

// ---------- envio ----------

function enviar(evento, params) {
  // O endereço vai fixo em cada evento, além do ajuste global em carregar().
  if (GA_ID) window.gtag?.('event', evento, { ...params, page_location: paginaLimpa(), ...(TESTE ? { debug_mode: true } : {}) });
  if (CLARITY_ID) window.clarity?.('event', evento);
}

const semParametros = url => { try { const u = new URL(url); return u.origin + u.pathname; } catch { return ''; } };
// Endereço que as ferramentas recebem: sem nada da URL além das marcações de campanha (utm_*), que são rótulos fixos
// de onde a visita veio. O link de entrada (?entrar=...) nunca passa daqui.
const UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
let pagina = '';
function paginaLimpa() {
  if (pagina) return pagina;
  const q = new URLSearchParams();
  try {
    const atual = new URLSearchParams(location.search);
    for (const k of UTM) { const v = atual.get(k); if (v && valorSeguro(v)) q.set(k, v); }
  } catch { /* sem parâmetros */ }
  const txt = q.toString();
  return (pagina = location.origin + location.pathname + (txt ? '?' + txt : ''));
}

function carregar() {
  if (carregado) return;
  carregado = true;
  if (GA_ID) {
    window['ga-disable-' + GA_ID] = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' });
    window.gtag('consent', 'update', { analytics_storage: 'granted' });
    // Com 'set' e não só no 'config': conferido em 10/12/2026 que a etiqueta desta propriedade ignora as opções do
    // 'config' na página (mandava o page_view sozinha, com a URL inteira) e respeita as do 'set'.
    const opcoes = { send_page_view: false, page_location: paginaLimpa(), page_referrer: semParametros(document.referrer), allow_google_signals: false, allow_ad_personalization_signals: false };
    window.gtag('set', opcoes);
    window.gtag('js', new Date());
    window.gtag('config', GA_ID, opcoes);
    enviar('page_view', { page_title: document.title });
    por('https://www.googletagmanager.com/gtag/js?id=' + GA_ID);
  }
  if (CLARITY_ID) {
    window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
    window.clarity('consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' });
    por('https://www.clarity.ms/tag/' + CLARITY_ID);
  }
  const pendentes = fila; fila = [];
  for (const [tipo, a, b] of pendentes) tipo === 'evento' ? enviar(a, b) : window.clarity?.('set', a, String(b));
}

function por(src) {
  const s = document.createElement('script');
  s.async = true; s.src = src;
  document.head.append(s);
}

function escolher(valor) {
  const antes = escolha;
  escolha = valor;
  try { localStorage.setItem(CHAVE, valor); } catch { /* armazenamento bloqueado: vale só nesta visita */ }
  if (valor === 'sim') {
    if (carregado) {
      if (GA_ID) { window['ga-disable-' + GA_ID] = false; window.gtag?.('consent', 'update', { analytics_storage: 'granted' }); }
      if (CLARITY_ID) window.clarity?.('consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' });
    } else carregar();
    if (antes !== 'sim') ouvintes.forEach(fn => { try { fn(); } catch { /* nada */ } });
  } else {
    fila = [];
    if (carregado) {
      // Mudou de ideia: para de enviar e apaga os cookies de medição deste site.
      if (GA_ID) { window.gtag?.('consent', 'update', { analytics_storage: 'denied' }); window['ga-disable-' + GA_ID] = true; }
      if (CLARITY_ID) { window.clarity?.('consentv2', { ad_Storage: 'denied', analytics_Storage: 'denied' }); window.clarity?.('consent', false); }
    }
    apagarCookies();
  }
}

function apagarCookies() {
  const partes = location.hostname.split('.');
  const dominios = ['', ...partes.map((_, i) => partes.slice(i).join('.')).filter(d => d.includes('.'))];
  for (const c of document.cookie.split(';')) {
    const nome = c.split('=')[0].trim();
    if (!/^(_ga|_gid|_gat|_clck|_clsk|CLID|MUID)/.test(nome)) continue;
    for (const d of dominios) document.cookie = `${nome}=; Max-Age=0; path=/` + (d ? `; domain=.${d}` : '');
  }
}

// ---------- aviso de consentimento ----------

function mostrarAviso(focar) {
  let el = document.getElementById('aviso-medicao');
  if (!el) {
    el = document.createElement('div');
    el.id = 'aviso-medicao'; el.className = 'aviso-medicao';
    el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Cookies de medição');
    el.innerHTML = `<p>Usamos cookies de medição para entender onde o site trava e melhorar. Sua conversa nunca entra nisso. <a href="privacidade.html#cookies">Saiba mais</a></p>
      <div class="aviso-medicao-botoes"><button type="button" data-v="nao">Recusar</button><button type="button" data-v="sim">Aceitar</button></div>`;
    el.addEventListener('click', e => {
      const bt = e.target.closest('button[data-v]');
      if (!bt) return;
      escolher(bt.dataset.v);
      el.hidden = true;
    });
    document.body.append(el);
  }
  el.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(escolha === b.dataset.v)));
  el.hidden = false;
  if (focar) el.querySelector('button').focus();
}

// ---------- eventos da página (venda e rodapé) ----------

const SECOES = { 'como-funciona': 'como_funciona', 'o-que-aparece': 'cenas', temas: 'temas', privacidade: 'privacidade', precos: 'precos', perguntas: 'faq' };

function ligarPagina() {
  document.addEventListener('click', e => {
    const cta = e.target.closest?.('#venda .v-cta');
    if (cta) medir('cta_click', { cta: SECOES[cta.closest('section')?.id] || 'outro' });
    const legal = e.target.closest?.('a[href^="privacidade.html"], a[href^="termos.html"]');
    if (legal) medir('legal_click', { doc: legal.getAttribute('href').startsWith('termos') ? 'termos' : 'privacidade' });
  });
  const perguntas = [...document.querySelectorAll('#perguntas details')];
  perguntas.forEach((d, i) => d.addEventListener('toggle', () => { if (d.open) medir('faq_open', { question_index: i + 1 }); }));
  if (typeof IntersectionObserver === 'undefined') return;
  const obs = new IntersectionObserver(entradas => {
    for (const en of entradas) {
      // Só conta (e deixa de olhar) se a pessoa já aceitou: quem aceita depois ainda é contado ao rolar.
      if (en.isIntersecting && medir('section_view', { section: SECOES[en.target.id] })) obs.unobserve(en.target);
    }
  }, { threshold: 0.25 });
  Object.keys(SECOES).forEach(id => { const s = document.getElementById(id); if (s) obs.observe(s); });
}
