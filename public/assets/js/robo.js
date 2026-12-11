// Anti-robô (Cloudflare Turnstile). Invisível na maioria das vezes: o quadro só aparece se a Cloudflare pedir um toque.
// Cada token vale uma vez; por isso cada pedido protegido pega um novo.
let chave = '';
let carregando = null;

let buscarChave = null;

export function definirChaveRobo(k) { if (k) chave = k; }
/** Como buscar a chave de novo quando a primeira consulta ao servidor falhou (internet oscilando ao abrir a página). */
export function aoFaltarChaveRobo(fn) { buscarChave = fn; }

function carregar() {
  return carregando ||= new Promise((ok, erro) => {
    window.__benviiTurnstile = () => ok(window.turnstile);
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__benviiTurnstile';
    s.async = true;
    s.onerror = () => { carregando = null; erro(new Error('Não conseguimos carregar a verificação anti-robô. Confira a internet e tente de novo.')); };
    document.head.append(s);
  });
}

function caixa() {
  let el = document.getElementById('robo');
  if (!el) {
    el = document.createElement('div');
    el.id = 'robo';
    el.className = 'robo';
    el.setAttribute('aria-live', 'polite');
  }
  // Com a loja aberta (janela modal), o que fica fora dela não aparece nem recebe toque: o quadro vai para dentro.
  const casa = document.querySelector('dialog[open]') || document.body;
  if (el.parentNode !== casa) casa.append(el);
  return el;
}

/** Token novo para uma ação ('previa', 'compra' ou 'link'). */
export async function tokenRobo(acao) {
  let motivo = null;
  if (!chave && buscarChave) await buscarChave().catch(e => { motivo = e; });
  // Servidor fora do ar ou em manutenção: a mensagem dele explica melhor que "anti-robô".
  if (!chave && motivo?.message && !(motivo instanceof TypeError)) throw motivo; // TypeError = sem internet: fica a mensagem de baixo
  if (!chave) throw new Error('A verificação anti-robô ainda não carregou. Tente de novo em instantes.');
  const ts = await carregar();
  const alvo = document.createElement('div');
  caixa().replaceChildren(alvo);
  return new Promise((ok, erro) => {
    let id;
    // Se nada voltar em 2 minutos, o botão não fica preso em "carregando".
    const limite = setTimeout(() => { fim(); erro(new Error('A verificação anti-robô demorou demais. Tente de novo.')); }, 120000);
    const fim = () => { clearTimeout(limite); try { ts.remove(id); } catch { /* já removido */ } alvo.remove(); };
    id = ts.render(alvo, {
      sitekey: chave,
      action: acao,
      appearance: 'interaction-only',
      language: 'pt-br',
      callback: t => { fim(); ok(t); },
      'error-callback': () => { fim(); erro(new Error('A verificação anti-robô falhou. Tente de novo.')); },
      'timeout-callback': () => { fim(); erro(new Error('A verificação anti-robô demorou demais. Tente de novo.')); },
    });
  });
}
