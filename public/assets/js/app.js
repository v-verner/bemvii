import { parseConversa, participantes, nomeExibicao } from './parser.js?v=dev';
import { calcularStats, statsParaIA } from './stats.js?v=dev';
import { montarAmostra, filtrarPeriodo, idsDoPeriodo, idsDaAmostra } from './amostra.js?v=dev';
import { desenharQuadro, FORMATOS } from './render.js?v=dev';
import { exportarMP4, entregarArquivo, suportaExportacao } from './exportar.js?v=dev';
import { iniciarLoja, abrirLoja, entrarPeloLink, medirCompras, PACOTES } from './loja.js?v=dev';
import { definirChaveRobo, aoFaltarChaveRobo } from './robo.js?v=dev';
import { ocupar } from './botao.js?v=dev';
import { guardarVideo, lerVideo, apagarVideo } from './guardar.js?v=dev';
import { medir, etiqueta, iniciarMedicao, aoConsentir } from './medir.js?v=dev';
import { lerConversaDoZip, MENSAGENS_ZIP } from './zip.js?v=dev';

const $ = id => document.getElementById(id);
// Identifica o aparelho para os créditos e as trocas de cena (não é pessoal: é só um número aleatório).
// Navegador com armazenamento bloqueado (modo privado, cookies desligados): segue com um número só desta visita.
const DISPOSITIVO = (() => {
  try { const salvo = localStorage.getItem('benvii-dispositivo'); if (salvo) return salvo; } catch { /* bloqueado */ }
  const id = (crypto.randomUUID?.() || String(Math.random()).slice(2) + Date.now() + String(Math.random()).slice(2)).replace(/[^a-z0-9]/gi, '');
  try { localStorage.setItem('benvii-dispositivo', id); } catch { /* bloqueado */ }
  return id;
})();
const ROTULO_TIPO = { abertura: 'Abertura', narracao: 'Narração', conversa: 'Conversa', numero: 'Número', ranking: 'Ranking', emojis: 'Emojis', encerramento: 'Encerramento' };

const estado = {
  sessao: String(Date.now()) + String(Math.random()).slice(2, 10),
  todas: [], pessoas: [], nomes: {},
  escolhas: { tema: 'retrospectiva', tom: 'emocionante', formato: 'story', duracao: 20 },
  periodo: [], amostra: null, stats: null,
  roteiro: null, trocas: 0, tocando: true, t0: 0, pausaEm: 0,
  // 'amostra': prévia grátis montada aqui, só com números (sem IA). 'video': roteiro da IA, pago com 1 crédito.
  modo: 'amostra',
};

// ---------- passo 1: arquivo ----------

// Erros do aparelho da pessoa chegam ao servidor (só mensagem técnica e navegador, nada da conversa).
function registrarErro(err, onde) {
  try {
    const corpo = JSON.stringify({ onde, msg: String(err?.message || err).slice(0, 300), pilha: String(err?.stack || '').slice(0, 800), ua: navigator.userAgent });
    navigator.sendBeacon?.('api/erro.php', new Blob([corpo], { type: 'application/json' })) || fetch('api/erro.php', { method: 'POST', body: corpo, keepalive: true });
  } catch { /* nada */ }
}
window.addEventListener('error', e => registrarErro(e.error || e.message, 'janela'));
window.addEventListener('unhandledrejection', e => registrarErro(e.reason, 'promessa'));

// Pela assinatura, não pelo nome: no Android o arquivo pode chegar sem extensão.
async function ehZip(arquivo) {
  const inicio = new Uint8Array(await arquivo.slice(0, 2).arrayBuffer());
  return (inicio[0] === 0x50 && inicio[1] === 0x4b) || /\.zip$/i.test(arquivo.name);
}

async function lerArquivo(arquivo) {
  if (await ehZip(arquivo)) {
    return lerConversaDoZip(arquivo, async () => {
      if (!window.JSZip) await carregarScript('assets/vendor/jszip.min.js?v=dev');
      return window.JSZip;
    });
  }
  return arquivo.text();
}

function carregarScript(src) {
  return new Promise((ok, falha) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => falha(Object.assign(new Error(MENSAGENS_ZIP.ERRO_ABRIR), { motivo: 'zip_load' }));
    document.head.appendChild(s);
  });
}

// Tipos que a pessoa às vezes escolhe por engano: mensagem que diz o que fazer.
const TIPO_ERRADO = [
  [/^image\/|\.(jpe?g|png|heic|webp|gif)$/i, 'Isso é uma foto.'],
  [/^video\/|\.(mp4|mov)$/i, 'Isso é um vídeo.'],
  [/^audio\/|\.(opus|ogg|m4a|mp3)$/i, 'Isso é um áudio.'],
  [/pdf$/i, 'Isso é um PDF.'],
];
function tipoErrado(arquivo) {
  const achado = TIPO_ERRADO.find(([re]) => re.test(arquivo.type) || re.test(arquivo.name));
  return achado ? achado[1] : '';
}

// Várias de uma vez (o .zip e as fotos, por exemplo): fica com o .zip ou .txt; entre eles, o maior.
async function escolherArquivo(lista) {
  const arquivos = [...lista];
  if (arquivos.length < 2) return arquivos[0];
  const candidatos = [];
  for (const a of arquivos) if (/\.(zip|txt)$/i.test(a.name) || await ehZip(a)) candidatos.push(a);
  return (candidatos.length ? candidatos : arquivos).sort((a, b) => b.size - a.size)[0];
}

async function receberArquivo(arquivo, via) {
  const erro = $('erro-arquivo');
  erro.hidden = true;
  const soltarEl = $('soltar'), titulo = soltarEl.querySelector('strong'), tituloAntes = titulo.textContent;
  soltarEl.classList.add('lendo'); soltarEl.setAttribute('aria-busy', 'true');
  titulo.textContent = 'Lendo a conversa…';
  try {
    const zip = await ehZip(arquivo);
    const errado = zip ? '' : tipoErrado(arquivo);
    medir('file_selected', { file_kind: zip ? 'zip' : errado ? 'other' : 'txt', via });
    etiqueta('etapa', 'arquivo');
    if (errado) throw Object.assign(new Error(`${errado} A conversa é um arquivo .zip ou .txt que o WhatsApp cria em Exportar conversa. Veja o passo a passo logo abaixo.`), { motivo: 'wrong_type' });
    const texto = await lerArquivo(arquivo);
    const { mensagens, formato } = parseConversa(texto);
    if (mensagens.length < 30) throw Object.assign(new Error('Não reconhecemos esse arquivo como uma conversa exportada do WhatsApp, ou ela é curta demais.'), { motivo: 'not_whatsapp' });
    estado.todas = mensagens;
    estado.pessoas = participantes(mensagens);
    estado.nomes = Object.fromEntries(estado.pessoas.map((p, i) => [p.autor, nomeExibicao(p.autor, i)]));
    apagarVideo(); // arquivo novo: a prévia guardada no aparelho era da conversa anterior
    mostrarEscolhas();
    const n = mensagens.length;
    medir('file_parsed', {
      messages_bucket: n < 500 ? '<500' : n < 2000 ? '500-2k' : n < 10000 ? '2k-10k' : '10k+',
      people: estado.pessoas.length > 2 ? '3+' : '2', chat_format: formato === 'iphone' ? 'iphone' : 'android',
    });
    etiqueta('etapa', 'escolhas');
  } catch (e) {
    medir('file_error', { reason: e.motivo || 'other' });
    registrarErro(e, 'arquivo');
    erro.textContent = e.message || 'Não conseguimos ler esse arquivo.';
    erro.hidden = false;
  } finally {
    soltarEl.classList.remove('lendo'); soltarEl.removeAttribute('aria-busy');
    titulo.textContent = tituloAntes;
  }
}

// iPhone: sem filtro, o seletor abre um menu com a Fototeca e a pessoa fica presa na galeria, onde o
// .zip não aparece. Só com tipos de arquivo (nenhuma imagem ou vídeo), o iOS abre direto o app Arquivos.
// No Android fica sem filtro: o export pode chegar sem extensão e sumiria da lista.
const IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
if (IOS) $('arquivo').accept = '.zip,.txt,application/zip,text/plain';

// Medição do funil do arquivo: abriu o seletor, desistiu nele, ou escolheu.
let seletorAberto = false;
$('arquivo').addEventListener('click', () => { seletorAberto = true; medir('file_picker_open', { os: /iPhone|iPad/i.test(navigator.userAgent) ? 'iphone' : /Android/i.test(navigator.userAgent) ? 'android' : 'computador' }); });
$('arquivo').addEventListener('cancel', () => { if (seletorAberto) medir('file_picker_cancel'); seletorAberto = false; });
$('arquivo').addEventListener('change', async e => {
  seletorAberto = false;
  if (e.target.files.length) receberArquivo(await escolherArquivo(e.target.files), 'picker');
  e.target.value = ''; // escolher o mesmo arquivo de novo também dispara
});
const soltar = $('soltar');
['dragenter', 'dragover'].forEach(ev => soltar.addEventListener(ev, e => { e.preventDefault(); soltar.classList.add('sobre'); }));
['dragleave', 'drop'].forEach(ev => soltar.addEventListener(ev, () => soltar.classList.remove('sobre')));
soltar.addEventListener('drop', async e => { e.preventDefault(); if (e.dataTransfer.files.length) receberArquivo(await escolherArquivo(e.dataTransfer.files), 'drop'); });

// ---------- passo 2: escolhas ----------

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const br = d => d.toLocaleDateString('pt-BR');

// Padrão: o ano da última mensagem, de 1º de janeiro até a última conversa (retrospectiva do ano).
// Começo de ano com pouca conversa: volta 12 meses para o vídeo ter assunto.
function periodoPadrao() {
  const primeira = estado.todas[0].data, ultima = estado.todas.at(-1).data;
  let inicio = new Date(ultima.getFullYear(), 0, 1);
  const noAno = estado.todas.filter(m => m.data >= inicio).length;
  if (noAno < 200) { inicio = new Date(ultima); inicio.setFullYear(inicio.getFullYear() - 1); }
  if (inicio < primeira) inicio = primeira;
  $('data-inicio').value = iso(inicio);
  $('data-fim').value = iso(ultima);
  estado.padrao = { ini: iso(inicio), fim: iso(ultima), rotulo: noAno < 200 ? 'últimos 12 meses' : `ano de ${ultima.getFullYear()}` };
  $('data-inicio').min = $('data-fim').min = iso(primeira);
  $('data-inicio').max = $('data-fim').max = iso(ultima);
  $('dica-periodo').textContent = `O arquivo vai de ${br(primeira)} a ${br(ultima)}. O WhatsApp pode cortar conversas longas, então o vídeo nunca diz quando a história começou.`;
}

function mostrarEscolhas() {
  const n = estado.pessoas.length;
  const nomes = estado.pessoas.slice(0, 3).map(p => estado.nomes[p.autor]).join(', ') + (n > 3 ? ` e mais ${n - 3}` : '');
  const resumo = $('resumo');
  resumo.replaceChildren();
  const b = document.createElement('b'); b.textContent = nomes;
  const s = document.createElement('span'); s.textContent = `${estado.todas.length.toLocaleString('pt-BR')} mensagens no arquivo`;
  resumo.append(b, s);
  $('aviso-grupo').hidden = n <= 2;
  periodoPadrao();
  resumirAjustes();
  $('passo-arquivo').hidden = true;
  $('passo-escolhas').hidden = false;
  $('passo-previa').hidden = true;
}

// Nomes dos campos nos eventos de medição (só opções fixas; o pedido livre nunca entra).
const CAMPO_MEDIDO = { tema: 'theme', tom: 'tone', formato: 'format', duracao: 'duration' };
const simNao = v => (v ? 'sim' : 'nao');
const escolhasMedidas = () => ({
  theme: estado.escolhas.tema, tone: estado.escolhas.tom, format: estado.escolhas.formato, duration: estado.escolhas.duracao,
  has_direction: simNao($('direcionamento').value.trim()), paid: simNao(estado.conta.saldo > 0),
});

document.querySelectorAll('.chips').forEach(grupo => {
  grupo.addEventListener('click', e => {
    const bt = e.target.closest('button');
    if (!bt) return;
    grupo.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === bt)));
    const campo = grupo.dataset.campo;
    estado.escolhas[campo] = campo === 'duracao' ? +bt.dataset.v : bt.dataset.v;
    if (CAMPO_MEDIDO[campo]) medir('options_changed', { field: CAMPO_MEDIDO[campo], value: bt.dataset.v });
  });
});

$('trocar-arquivo').addEventListener('click', () => {
  $('arquivo').value = '';
  $('passo-escolhas').hidden = true;
  $('passo-arquivo').hidden = false;
});

async function pedirRoteiro(corpo) {
  const r = await fetch('api/roteiro.php', { method: 'POST', headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' }, body: JSON.stringify(corpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) registrarErro(new Error(`roteiro ${r.status} ${j.erro || ''}`), 'api');
  if (!r.ok) throw Object.assign(new Error(j.mensagem || 'Algo deu errado. Tente de novo.'), { conta: 'saldo' in j ? j : null, codigo: j.erro });
  return j;
}

function corpoBase() {
  return {
    sessao: estado.sessao, dispositivo: DISPOSITIVO, tema: estado.escolhas.tema, tom: estado.escolhas.tom,
    duracao: estado.escolhas.duracao, amostra: estado.amostra.texto, stats: statsParaIA(estado.stats),
    direcionamento: $('direcionamento').value,
  };
}

// Aviso visível dentro do formulário: o Safari do iPhone bloqueia o envio de campo obrigatório sem mostrar nada.
function avisarEscolhas(texto, alvo) {
  const el = $('erro-escolhas');
  el.textContent = texto;
  el.hidden = !texto;
  if (alvo) {
    alvo.classList.remove('chamar'); void alvo.offsetWidth; alvo.classList.add('chamar');
    alvo.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}
// Abas Android/iPhone das instruções: abre na do aparelho da pessoa.
function mostrarSO(so) {
  document.querySelectorAll('#como .abas button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.so === so)));
  document.querySelectorAll('#como ol[data-so], #como .dica-como[data-so]').forEach(el => { el.hidden = el.dataset.so !== so; });
}
document.querySelectorAll('#como .abas button').forEach(b => b.addEventListener('click', () => { mostrarSO(b.dataset.so); medir('export_help_tab', { os: b.dataset.so }); etiqueta('so_ajuda', b.dataset.so); }));
mostrarSO(/iPhone|iPad/i.test(navigator.userAgent) ? 'iphone' : 'android');

// Resumo dos ajustes recolhidos.
// O vídeo é sempre Story 9:16; a duração aparece como número de cards (6 = 20 s, 8 = 30 s).
const CARDS = { 20: 6, 30: 8 };
function resumirAjustes() {
  const ini = $('data-inicio').value, fim = $('data-fim').value;
  const tudo = ini === $('data-inicio').min && fim === $('data-fim').max;
  const per = estado.padrao && ini === estado.padrao.ini && fim === estado.padrao.fim ? estado.padrao.rotulo : tudo ? 'conversa toda' : 'período escolhido';
  $('resumo-ajustes').textContent = `${CARDS[estado.escolhas.duracao]} cards · ${per}`;
}
document.querySelectorAll('.chips, #data-inicio, #data-fim').forEach(el => el.addEventListener(el.tagName === 'INPUT' ? 'change' : 'click', () => setTimeout(resumirAjustes)));

$('passo-escolhas').addEventListener('submit', async e => {
  e.preventDefault();
  try {
    const periodo = filtrarPeriodo(estado.todas, $('data-inicio').value, $('data-fim').value);
    if (periodo.length < 30) { avisarEscolhas('Esse período tem poucas mensagens. Escolha um intervalo maior.', $('data-inicio')); return; }
    estado.periodo = periodo;
    estado.stats = calcularStats(periodo, estado.nomes);
    estado.amostra = montarAmostra(periodo, { tema: estado.escolhas.tema, limite: 45000, nomes: estado.nomes });
  } catch (err) {
    registrarErro(err, 'preparar');
    avisarEscolhas('Não conseguimos preparar essa conversa. Tente outro período ou exporte de novo.');
    return;
  }
  avisarEscolhas('');
  // Quem já tem crédito vai direto para o vídeo com IA; quem não tem vê antes a prévia grátis.
  // Pedido de "Gerar novo vídeo" também passa pela prévia: o crédito só sai quando a pessoa confirmar.
  estado.fixas = null;
  if (estado.conta.saldo > 0 && !estado.novoVideo) gerarVideo($('gerar'));
  else mostrarAmostraGratis();
});

// Prévia grátis: montada aqui no aparelho, só com os números da conversa. Não vai nada ao servidor nem gasta IA.
// Os cards de números dela entram iguais no vídeo pago (o servidor encaixa entre as cenas da IA), para o
// vídeo final não quebrar o que a pessoa já viu. Abertura e encerramento são só a moldura da amostra.
// 6 cards: 2 de números; 8 cards: 3. Sobra lugar para abertura, encerramento e pelo menos 2 conversas.
function cenasDeNumeros() {
  const c = (tipo, stat) => ({ tipo, texto: '', mensagens: [], stat });
  const lista = [c('numero', 'total_mensagens'), c('ranking', 'quem_mais_falou')];
  if ((CARDS[estado.escolhas.duracao] || 6) >= 8) lista.push(estado.stats.emojis_top.valor.length ? c('emojis', 'emojis_top') : c('numero', 'dia_recorde'));
  return lista;
}

function mostrarAmostraGratis() {
  estado.modo = 'amostra';
  estado.fixas = cenasDeNumeros();
  estado.roteiro = [
    { tipo: 'abertura', texto: 'Vocês em números', mensagens: [], stat: '' },
    ...estado.fixas.map(c => ({ ...c })),
    { tipo: 'encerramento', texto: 'A história de vocês vem aí', mensagens: [], stat: '' },
  ];
  estado.videoId = null;
  estado.conta.video = null;
  estado.video = null;
  document.querySelector('.palco').classList.add('com-previa');
  window.scrollTo({ top: 0, behavior: 'smooth' }); // no celular, a prévia fica no topo
  mostrarPrevia();
  medir('teaser_view', escolhasMedidas());
  etiqueta('etapa', 'previa');
  guardarAtual(); // fica no aparelho: pagar o Pix no app do banco costuma recarregar a página
}

// Chave do pedido de vídeo: fica guardada até a resposta chegar. Se a conexão cair no meio,
// o toque seguinte manda a mesma chave e o servidor refaz o vídeo sem cobrar outro crédito.
function chaveGeracao() {
  try {
    let c = localStorage.getItem('benvii-geracao');
    if (!c) { c = (crypto.randomUUID?.() || String(Math.random()).slice(2) + Date.now() + String(Math.random()).slice(2)).replace(/[^a-z0-9]/gi, ''); localStorage.setItem('benvii-geracao', c); }
    return c;
  } catch { return (estado.chaveGeracao ||= String(Math.random()).slice(2) + Date.now() + String(Math.random()).slice(2)); }
}
function soltarChaveGeracao() {
  try { localStorage.removeItem('benvii-geracao'); } catch { /* bloqueado */ }
  estado.chaveGeracao = null;
}

// Vídeo com IA: gasta 1 crédito (sem saldo, abre a loja antes). bt é o botão que a pessoa tocou.
async function gerarVideo(bt) {
  const daAmostra = estado.modo === 'amostra' && !$('passo-previa').hidden;
  if (estado.conta.saldo < 1) {
    medir('unlock_click', { has_credit: 'nao' });
    const comprou = await abrirLoja({ origem: 'generate', motivo: 'Escolha um pacote para gerar a história completa de vocês.' });
    if (!comprou) return;
  } else if (daAmostra && !(await confirmarCredito())) {
    return; // crédito que já tinha: pergunta antes de gastar
  }
  const medidas = { ...escolhasMedidas(), paid: 'sim' }, comecou = performance.now();
  medir('generate_start', medidas);
  const soltar = ocupar(bt, 'Escrevendo o roteiro…');
  avisarPrevia('');
  document.querySelector('.palco').classList.add('com-previa');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  mostrarEstado('Escrevendo o roteiro de vocês… uns 20 segundos', true);
  try {
    const r = await pedirRoteiro({ ...corpoBase(), modo: 'video', fixas: estado.fixas || [], chave: chaveGeracao() });
    soltarChaveGeracao();
    estado.modo = 'video';
    estado.novoVideo = false;
    estado.salvo = false;
    estado.roteiro = idsDoPeriodo(r.cenas, estado.amostra.mapa);
    estado.videoId = r.video_id;
    estado.video = null;
    atualizarConta(r);
    mostrarPrevia();
    medir('generate_success', { ...medidas, seconds: Math.round((performance.now() - comecou) / 1000) });
    medir('credit_used', { balance_after: estado.conta.saldo });
    etiqueta('etapa', 'video');
    guardarAtual();
  } catch (err) {
    medir('generate_error', { code: ['sem_credito', 'limite', 'falha'].includes(err.codigo) ? err.codigo : err.codigo ? 'falha' : 'rede' });
    if (err.conta) atualizarConta(err.conta); else registrarErro(err, 'gerar');
    // A chave do pedido só sai quando o vídeo chega: se o servidor gerou e a resposta se perdeu
    // (conexão caiu), o próximo toque manda a mesma chave e não cobra de novo.
    const msg = err.codigo ? (err.message || 'Algo deu errado. Tente de novo.')
      : 'Não deu para receber o vídeo (a conexão pode ter caído). Toque de novo: seu crédito não é cobrado outra vez.';
    // Na prévia grátis, o aviso fica embaixo e a amostra continua tocando.
    if (daAmostra) { $('estado').hidden = true; avisarPrevia(msg); } else mostrarEstado(msg, false);
    if (err.codigo === 'sem_credito') abrirLoja({ origem: 'no_credit', motivo: msg });
  } finally {
    soltar();
    atualizarBotoes();
  }
}

// ---------- passo 3: prévia ----------

const canvas = $('canvas');
const ctx = canvas.getContext('2d');

function mostrarEstado(texto, carregando) {
  const el = $('estado');
  el.hidden = false;
  el.classList.toggle('carregando', carregando);
  $('estado-texto').textContent = texto;
}

function dadosRender() {
  const lado = {};
  estado.pessoas.forEach((p, i) => { lado[p.autor] = i === 0 ? 0 : 1; });
  return { stats: estado.stats, mensagens: estado.periodo, nomes: estado.pessoas.map(p => estado.nomes[p.autor]), lado, nomeDe: a => estado.nomes[a] || a };
}

function resumoCena(c) {
  if (c.tipo === 'conversa') {
    const m = estado.periodo[+String(c.mensagens[0]).slice(1)];
    return c.texto || (m ? `“${m.texto}”` : 'Trecho da conversa');
  }
  if (['numero', 'ranking', 'emojis'].includes(c.tipo)) return c.texto || estado.stats[c.stat]?.rotulo || '';
  return c.texto;
}

function desenharLista() {
  const ol = $('lista-cenas');
  ol.replaceChildren();
  estado.roteiro.forEach((c, i) => {
    const li = document.createElement('li');
    li.dataset.i = i;
    const num = document.createElement('span'); num.className = 'num'; num.textContent = i + 1;
    const desc = document.createElement('span'); desc.className = 'desc';
    const tipo = document.createElement('span'); tipo.className = 'tipo'; tipo.textContent = ROTULO_TIPO[c.tipo] || c.tipo;
    desc.append(tipo, document.createTextNode(resumoCena(c)));
    li.addEventListener('click', () => irParaCena(i));
    li.append(num, desc);
    const v = estado.conta.video;
    if (estado.modo === 'video' && v && v.trocas_usadas < v.trocas_limite) {
      const bt = document.createElement('button'); bt.type = 'button'; bt.textContent = 'Trocar';
      bt.addEventListener('click', ev => { ev.stopPropagation(); trocarCena(i, bt); });
      li.append(bt);
    }
    ol.append(li);
  });
  const v = estado.conta.video;
  const extras = estado.modo === 'video' && v ? Math.max(0, (v.extras_limite || 0) - (v.extras_usadas || 0)) : 0;
  const add = $('adicionar-cena');
  add.hidden = !extras;
  add.textContent = `+ Adicionar uma cena (${extras === 1 ? 'resta 1' : `restam ${extras}`})`;
  desenharRegras();
}

// Cena extra: a IA escreve uma cena nova, que entra antes do encerramento.
async function adicionarCena() {
  const bt = $('adicionar-cena');
  const soltarAdd = ocupar(bt, 'Escrevendo a cena nova…');
  avisarPrevia('');
  const pos = estado.roteiro.length - 1;
  try {
    const r = await pedirRoteiro({ ...corpoBase(), modo: 'extra', indice: pos, roteiro: idsDaAmostra(estado.roteiro, estado.amostra.mapa), video_id: estado.videoId });
    estado.roteiro.splice(pos, 0, idsDoPeriodo(r.cenas, estado.amostra.mapa)[0]);
    atualizarConta(r);
    soltarAdd();
    desenharLista();
    irParaCena(pos);
    medir('scene_add', { scene_type: r.cenas[0].tipo, add_number: estado.conta.video?.extras_usadas ?? 0 });
    guardarAtual();
  } catch (err) {
    soltarAdd();
    if (err.conta) { atualizarConta(err.conta); desenharLista(); }
    avisarPrevia(err.message || 'Não conseguimos adicionar a cena. Tente de novo.');
  }
}
$('adicionar-cena').addEventListener('click', adicionarCena);

async function trocarCena(i, bt) {
  const soltarTroca = ocupar(bt, 'Trocando a cena…');
  avisarPrevia('');
  try {
    // Mesma amostra da prévia: assim a troca lê o cache (centavos) em vez de gravar outro.
    const r = await pedirRoteiro({ ...corpoBase(), modo: 'cena', indice: i, roteiro: idsDaAmostra(estado.roteiro, estado.amostra.mapa), video_id: estado.videoId });
    estado.roteiro[i] = idsDoPeriodo(r.cenas, estado.amostra.mapa)[0];
    atualizarConta(r);
    desenharLista();
    irParaCena(i);
    medir('scene_swap', { scene_type: r.cenas[0].tipo, swap_number: estado.conta.video?.trocas_usadas ?? 0, paid: simNao(estado.conta.video?.pago) });
    guardarAtual();
  } catch (err) {
    if (err.codigo === 'trocas') medir('scene_swap_blocked', { paid: simNao(estado.conta.video?.pago) });
    soltarTroca('Tentar de novo');
    if (err.conta) { atualizarConta(err.conta); desenharLista(); }
    avisarPrevia(err.message || 'Não conseguimos trocar essa cena. Tente de novo.');
  }
}

// Cada card dura o mesmo que na duração escolhida (20 s / 6 ou 30 s / 8): cena extra deixa o vídeo mais longo.
function duracaoTotal() { return estado.roteiro.length * estado.escolhas.duracao / (CARDS[estado.escolhas.duracao] || 6); }
function duracaoCena() { return duracaoTotal() / estado.roteiro.length; }
function irParaCena(i) { estado.t0 = performance.now() - i * duracaoCena() * 1000; estado.pausaEm = i * duracaoCena(); if (!estado.tocando) quadro(); }

function mostrarPrevia() {
  estado.escolhas.formato = 'story'; // prévia guardada antes da mudança podia ser feed
  const [W, H] = FORMATOS[estado.escolhas.formato];
  canvas.width = W; canvas.height = H;
  $('celular').classList.toggle('feed', estado.escolhas.formato === 'feed');
  $('estado').hidden = true;
  $('play').hidden = false;
  $('passo-escolhas').hidden = true;
  $('passo-previa').hidden = false;
  const amostra = estado.modo === 'amostra';
  $('titulo-previa').textContent = amostra ? 'Sua prévia grátis' : 'Seu vídeo';
  $('lead-previa').textContent = amostra
    ? 'Uma amostra com os números de vocês. Eles entram no vídeo completo, junto com as falas que a IA escolhe e o roteiro que ela escreve.'
    : 'Toque numa cena para ver. Não curtiu? Troque só ela.';
  desenharLista();
  estado.t0 = performance.now();
  estado.tocando = true;
  if (!estado.loop) estado.loop = requestAnimationFrame(quadro);
}

let ultimaCena = -1;
function quadro() {
  estado.loop = null;
  if (!estado.roteiro) return;
  const dur = duracaoTotal();
  const t = estado.tocando ? ((performance.now() - estado.t0) / 1000) % dur : estado.pausaEm;
  const [W, H] = FORMATOS[estado.escolhas.formato];
  const i = desenharQuadro(ctx, { W, H, roteiro: estado.roteiro, dados: dadosRender(), tema: estado.escolhas.tema, duracao: dur, t, previa: true });
  if (i !== ultimaCena) {
    ultimaCena = i;
    document.querySelectorAll('#lista-cenas li').forEach(li => li.classList.toggle('atual', +li.dataset.i === i));
  }
  if (estado.tocando) estado.loop = requestAnimationFrame(quadro);
}

$('play').addEventListener('click', () => {
  if (estado.tocando) {
    estado.pausaEm = ((performance.now() - estado.t0) / 1000) % duracaoTotal();
    estado.tocando = false; $('play').textContent = '▶'; $('play').setAttribute('aria-label', 'Tocar');
  } else {
    estado.t0 = performance.now() - estado.pausaEm * 1000;
    estado.tocando = true; $('play').textContent = '❚❚'; $('play').setAttribute('aria-label', 'Pausar');
    quadro();
  }
});

$('voltar-escolhas').addEventListener('click', () => {
  medir('preview_back');
  $('passo-previa').hidden = true;
  // Prévia que voltou do aparelho depois de recarregar: a conversa inteira não está mais na memória, então ajustar pede o arquivo.
  $(estado.todas.length ? 'passo-escolhas' : 'passo-arquivo').hidden = false;
});

// Outro vídeo sem gastar crédito na hora: volta às escolhas (mesma conversa; "Voltar" troca o arquivo)
// e passa pela prévia grátis. O vídeo atual só vive neste aparelho: se ainda não foi salvo, pede um segundo toque.
$('novo-video').addEventListener('click', () => {
  const bt = $('novo-video');
  if (estado.conta.video?.pago && !estado.salvo && !bt.dataset.confirmar) {
    bt.dataset.confirmar = '1';
    bt.textContent = 'Este vídeo sai da tela. Já salvou? Toque de novo';
    return;
  }
  medir('new_video_click', { saved: simNao(estado.salvo) });
  estado.novoVideo = true;
  atualizarBotoes();
  $('passo-previa').hidden = true;
  $(estado.todas.length ? 'passo-escolhas' : 'passo-arquivo').hidden = false;
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

// Aviso dentro do passo da prévia (troca de cena, crédito, vídeo), no lugar de janelas do navegador.
function avisarPrevia(texto) {
  const el = $('erro-previa');
  el.textContent = texto;
  el.hidden = !texto;
  if (texto) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

// ---------- prévia guardada no aparelho ----------
// Fica só no aparelho (IndexedDB), por 7 dias: o roteiro, as escolhas, os números e o trecho da conversa
// que foi para a IA (o roteiro e as trocas de cena só usam mensagens desse trecho).
function guardarAtual() {
  if (!estado.roteiro || !estado.amostra) return;
  const mensagens = {};
  for (const i of estado.amostra.ids) {
    const m = estado.periodo[i];
    if (m) mensagens[i] = { autor: m.autor, texto: m.texto, data: m.data, tipo: m.tipo };
  }
  guardarVideo({
    roteiro: estado.roteiro, escolhas: { ...estado.escolhas }, videoId: estado.videoId, stats: estado.stats,
    modo: estado.modo, fixas: estado.fixas || null,
    amostra: estado.amostra.texto, mapa: estado.amostra.mapa || null, mensagens, pessoas: estado.pessoas, nomes: estado.nomes,
    direcionamento: $('direcionamento').value,
  });
}

async function restaurarVideo() {
  const v = await lerVideo();
  // A prévia grátis também volta (sem número de vídeo): quem saiu para pagar o Pix retoma de onde parou.
  const amostra = v?.modo === 'amostra';
  if (!v || !Array.isArray(v.roteiro) || !v.roteiro.length || (!v.videoId && !amostra) || !v.stats || !v.mensagens) return false;
  Object.assign(estado.escolhas, v.escolhas);
  estado.pessoas = v.pessoas || [];
  estado.nomes = v.nomes || {};
  estado.stats = v.stats;
  estado.periodo = [];
  for (const [i, m] of Object.entries(v.mensagens)) estado.periodo[+i] = m;
  estado.amostra = { texto: v.amostra || '', ids: new Set(Object.keys(v.mensagens).map(Number)), mapa: v.mapa || null };
  estado.roteiro = v.roteiro;
  estado.videoId = v.videoId || null;
  estado.modo = amostra ? 'amostra' : 'video';
  estado.fixas = v.fixas || null;
  $('direcionamento').value = v.direcionamento || '';
  document.querySelectorAll('.chips').forEach(g => g.querySelectorAll('button').forEach(b =>
    b.setAttribute('aria-pressed', String(b.dataset.v === String(estado.escolhas[g.dataset.campo])))));
  $('passo-arquivo').hidden = true;
  document.querySelector('.palco').classList.add('com-previa');
  mostrarPrevia();
  return true;
}

// Fontes do vídeo precisam estar carregadas antes do primeiro quadro.
document.fonts?.load('800 40px "Baloo 2"');
document.fonts?.load('700 20px Nunito');

// ---------- créditos ----------
// Regras (o servidor é quem decide; aqui só mostramos): a prévia grátis é só números, montada aqui;
// cada vídeo com IA gasta 1 crédito e vem com 5 trocas, até 2 cenas extras e o download.
estado.conta = { saldo: 0 };

function atualizarConta(j) {
  definirChaveRobo(j.robo);
  estado.conta = { saldo: j.saldo, email: j.email, video: j.video || estado.conta.video };
  const chip = $('conta-chip');
  // Com saldo (comprado ou de convite) o chip mostra os créditos; sem e-mail e sem saldo, é a entrada de quem já comprou.
  const temSaldo = !!j.email || j.saldo > 0;
  chip.textContent = temSaldo ? `${j.saldo} ${j.saldo === 1 ? 'crédito' : 'créditos'}` : 'Já comprei';
  chip.classList.toggle('com-saldo', temSaldo);
  atualizarBotoes();
  // Compras pagas e ainda não medidas (inclusive as confirmadas com a aba fechada): um purchase por pedido.
  medirCompras(j.a_medir);
}

async function chamarConta(corpo) {
  const r = await fetch('api/conta.php', { method: 'POST', headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': '1' }, body: JSON.stringify({ dispositivo: DISPOSITIVO, ...corpo }) });
  const j = await r.json().catch(() => ({}));
  if ('saldo' in j) atualizarConta(j);
  if (!r.ok) throw new Error(j.mensagem || 'Algo deu errado. Tente de novo.');
  return j;
}
iniciarLoja({
  dispositivo: DISPOSITIVO, aoAtualizar: atualizarConta,
  // Pagamento confirmado depois de recarregar a aba (a pessoa voltou do app do banco).
  aoPagar: j => { avisoTopo(`Pagamento confirmado! Você tem ${j.saldo} ${j.saldo === 1 ? 'crédito' : 'créditos'}.`); if (estado.roteiro) desenharLista(); },
});
aoFaltarChaveRobo(() => chamarConta({}));
$('conta-chip').addEventListener('click', () => abrirLoja({ origem: 'chip', tela: estado.conta.email ? 'pacotes' : 'entrar' }));
// Primeiro a prévia guardada no aparelho (se houver), depois o saldo e as regras desse vídeo no servidor.
// A medição só liga depois que entrarPeloLink() tirou o token da URL.
// Conversa compartilhada pelo app instalado vem antes: ela substitui a prévia guardada.
receberCompartilhado().catch(() => false).then(veio => veio || restaurarVideo().catch(() => false)).then(() => entrarPeloLink()).then(msg => {
  iniciarMedicao();
  if (msg) avisoTopo(msg);
  return chamarConta({ video_id: estado.videoId });
}).then(() => { if (estado.roteiro) desenharLista(); }).catch(() => {});

// Quem aceita a medição depois de comprar: busca o estado de novo para medir a compra que ficou esperando.
aoConsentir(() => chamarConta({ video_id: estado.videoId }).catch(() => {}));

// ---------- app instalado (PWA, Android) ----------
// O bemvii pode ser instalado; aí aparece no menu de compartilhar do WhatsApp ao exportar a conversa.
// O arquivo compartilhado é recebido pelo service worker (sw.js), no aparelho, e lido aqui.
async function receberCompartilhado() {
  // (dentro da função: ela roda antes desta parte do arquivo ser avaliada)
  const COMPARTILHADO = { vazio: 'empty', erro: 'error', 'sem-app': 'no_worker' };
  const sinal = new URLSearchParams(location.search).get('compartilhado');
  if (!sinal) return false;
  history.replaceState(null, '', location.pathname);
  let arquivo = null;
  if (sinal === '1' && 'caches' in window) {
    const caixa = await caches.open('bemvii-compartilhado');
    const r = await caixa.match('/_compartilhado');
    await caixa.delete('/_compartilhado'); // não fica nada guardado depois de lido
    if (r) arquivo = new File([await r.blob()], decodeURIComponent(r.headers.get('X-Nome') || 'conversa'), { type: r.headers.get('Content-Type') || '' });
  }
  if (!arquivo) {
    medir('share_error', { reason: COMPARTILHADO[sinal] || 'lost' });
    const erro = $('erro-arquivo');
    erro.textContent = 'Não deu para receber a conversa pelo app. Toque em “Escolher a conversa exportada” e escolha o arquivo.';
    erro.hidden = false;
    return false;
  }
  await receberArquivo(arquivo, 'share');
  return true;
}

const ehAndroid = /Android/i.test(navigator.userAgent);
const instalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
function marcarApp() { $('como').classList.add('com-app'); $('instalar').hidden = true; }
if (instalado()) { marcarApp(); medir('app_open'); }
// No Android o convite aparece sempre: o Chrome só libera o botão de instalar depois de a pessoa
// mexer na página por um tempo, e outros navegadores (Samsung, Firefox) nunca liberam. Sem ele, o
// botão mostra o caminho pelo menu do navegador.
else if (ehAndroid) $('instalar').hidden = false;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(e => registrarErro(e, 'sw'));
let pedidoInstalar = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); // o convite aparece no nosso cartão, junto do passo a passo
  pedidoInstalar = e;
  if (ehAndroid && !instalado()) { $('instalar').hidden = false; medir('pwa_install_shown'); }
});
$('instalar-app').addEventListener('click', async () => {
  if (!pedidoInstalar) {
    // Nenhum site consegue abrir o menu do navegador: um balão aponta para o ⋮.
    // O Chrome deixa a barra em cima ou embaixo (e o site não tem como saber qual), então aponta para os dois cantos.
    $('instalar-manual').hidden = false;
    apontarMenu();
    medir('pwa_install_manual');
    return;
  }
  const p = pedidoInstalar; pedidoInstalar = null;
  p.prompt();
  const { outcome } = await p.userChoice.catch(() => ({ outcome: 'dismissed' }));
  medir('pwa_install_choice', { outcome: outcome === 'accepted' ? 'accepted' : 'dismissed' });
  if (outcome !== 'accepted') $('instalar').hidden = true;
});
function apontarMenu() {
  document.querySelector('.seta-menu')?.remove();
  const el = document.createElement('div');
  el.className = 'seta-menu';
  el.setAttribute('role', 'status');
  el.innerHTML = '<span class="seta-menu-seta" aria-hidden="true">⬆</span><p>Toque nos <b>três pontinhos ⋮</b> do navegador, no canto de cima ou de baixo da tela, e depois em <b>Instalar app</b>.</p><button type="button">Entendi</button><span class="seta-menu-seta baixo" aria-hidden="true">⬇</span>';
  el.addEventListener('click', () => el.remove());
  document.body.append(el);
  setTimeout(() => el.remove(), 12000);
}
window.addEventListener('appinstalled', () => { marcarApp(); medir('pwa_installed'); avisoTopo('Pronto! Agora o bemvii aparece quando você exportar a conversa no WhatsApp.'); });

function avisoTopo(texto) {
  const el = document.createElement('p');
  el.className = 'aviso-topo'; el.setAttribute('role', 'status'); el.textContent = texto;
  document.body.append(el);
  setTimeout(() => el.remove(), 6000);
}

// Preço do menor pacote, mostrado no botão.
const PRECO_1 = 'R$ ' + PACOTES[0].valor.toFixed(2).replace('.', ',');

// Rótulos que dependem do saldo: o botão do formulário e, com a prévia aberta, os de baixo dela.
function atualizarBotoes() {
  const gerar = $('gerar');
  if (!gerar.classList.contains('ocupado')) gerar.textContent = estado.conta.saldo > 0 && !estado.novoVideo ? 'Gerar vídeo · 1 crédito' : 'Ver prévia grátis';
  if (estado.roteiro) desenharRegras();
}

function desenharRegras() {
  const selo = $('selo-trocas');
  $('aviso-ia').hidden = estado.modo !== 'amostra';
  const novo = $('novo-video');
  novo.hidden = estado.modo === 'amostra';
  delete novo.dataset.confirmar;
  novo.textContent = 'Gerar novo vídeo';
  if (estado.modo === 'amostra') {
    selo.hidden = true;
    $('trocas-restantes').hidden = true;
    if (!botaoBaixar.classList.contains('ocupado')) {
      botaoBaixar.textContent = `Gerar vídeo · ${estado.conta.saldo > 0 ? "1 crédito" : PRECO_1}`;
    }
    $('sub-baixar').textContent = 'O vídeo completo, com as falas de vocês: 5 trocas de cena, até 2 cenas extras e download sem marca d’água.';
    botaoBaixar.disabled = botaoBaixar.classList.contains('ocupado');
    botaoBaixar.title = '';
    return;
  }
  const v = estado.conta.video || { pago: false, trocas_usadas: 0, trocas_limite: 0 };
  const resta = Math.max(0, v.trocas_limite - v.trocas_usadas);
  selo.hidden = !resta;
  selo.textContent = `${resta} ${resta === 1 ? 'troca' : 'trocas'}`;
  $('trocas-restantes').textContent = v.pago
    ? (resta ? '' : 'As trocas deste vídeo acabaram.')
    : 'Libere o vídeo para trocar cenas e baixar.';
  $('trocas-restantes').hidden = !$('trocas-restantes').textContent;
  // Durante liberar/gerar, o botão mostra a etapa: não volta para o rótulo parado no meio.
  if ((!estado.video || estado.video.chave !== chaveVideo()) && !botaoBaixar.classList.contains('ocupado')) {
    botaoBaixar.textContent = v.pago ? 'Baixar vídeo'
      : estado.conta.saldo > 0 ? `Liberar · 1 crédito` : `Liberar · ${PRECO_1}`;
  }
  $('sub-baixar').textContent = v.pago ? 'Sem marca d’água, pronto para o Instagram.' : 'Sem marca d’água + 5 trocas de cena';
  botaoBaixar.disabled = !suportaExportacao();
  botaoBaixar.title = suportaExportacao() ? '' : 'Este navegador não gera vídeo. Tente no Chrome ou no Safari atualizado.';
}

// ---------- baixar ----------
const botaoBaixar = $('baixar');
const chaveVideo = () => JSON.stringify([estado.roteiro, estado.escolhas]);
const nomeArquivo = () => `bemvii-${estado.escolhas.tema}-${estado.escolhas.formato}.mp4`;

// Para a medição: o perfil do H.264 em palavras (o código cru tem números demais) e como o vídeo foi salvo.
const PERFIL_H264 = { 64: 'h264_high', '4d': 'h264_main', 42: 'h264_baseline' };
const medirSalvo = r => {
  if (r === 'cancelado') return;
  estado.salvo = true;
  medir('video_saved', { method: r === 'compartilhado' ? 'share' : 'download' });
};

// Pergunta na própria tela antes de gastar crédito que a pessoa já tinha. Resolve true se ela confirmar.
function confirmarCredito() {
  const caixa = $('confirmar-credito');
  $('confirmar-credito-texto').textContent = `${estado.conta.saldo === 1 ? 'Usar seu crédito' : `Usar 1 dos seus ${estado.conta.saldo} créditos`} neste vídeo? Libera o download, 5 trocas e até 2 cenas extras.`;
  caixa.hidden = false;
  caixa.scrollIntoView({ behavior: 'smooth', block: 'center' });
  $('confirmar-credito-sim').focus();
  return new Promise(resolver => {
    const fim = sim => { caixa.hidden = true; $('confirmar-credito-sim').onclick = $('confirmar-credito-nao').onclick = null; resolver(sim); };
    $('confirmar-credito-sim').onclick = () => fim(true);
    $('confirmar-credito-nao').onclick = () => fim(false);
  });
}

// Sem saldo, abre a loja; com saldo (ou depois da compra), gasta 1 crédito neste vídeo.
async function abrirCompra() {
  if (estado.conta.saldo < 1) {
    const comprou = await abrirLoja({ origem: 'unlock', motivo: 'Para baixar este vídeo sem marca d’água, escolha um pacote.' });
    if (!comprou) return false;
  } else if (!(await confirmarCredito())) {
    return false;
  }
  botaoBaixar.textContent = 'Liberando o vídeo…';
  await chamarConta({ acao: 'usar', video_id: estado.videoId });
  medir('credit_used', { balance_after: estado.conta.saldo });
  desenharLista();
  return true;
}

botaoBaixar.addEventListener('click', async () => {
  if (estado.modo === 'amostra') { gerarVideo(botaoBaixar); return; }
  // O vídeo já está pronto: este toque é o gesto que o celular exige para abrir "Salvar vídeo".
  if (estado.video && estado.video.chave === chaveVideo()) {
    const r = await entregarArquivo(estado.video.blob, nomeArquivo());
    if (r !== 'cancelado') botaoBaixar.textContent = 'Salvar de novo';
    medirSalvo(r);
    return;
  }
  botaoBaixar.disabled = true;
  botaoBaixar.classList.add('ocupado');
  avisarPrevia('');
  let exportando = false;
  try {
    if (!estado.conta.video?.pago) {
      medir('unlock_click', { has_credit: simNao(estado.conta.saldo > 0) });
      if (!(await abrirCompra())) return;
    }
    exportando = true;
    botaoBaixar.textContent = 'Preparando o vídeo…';
    medir('export_start', { format: estado.escolhas.formato, duration: Math.round(duracaoTotal()) });
    const r = await exportarMP4({
      roteiro: estado.roteiro, dados: dadosRender(), tema: estado.escolhas.tema,
      formato: estado.escolhas.formato, duracao: duracaoTotal(), previa: false,
      aoProgredir: p => { botaoBaixar.textContent = `Gerando vídeo… ${Math.round(p * 100)}%`; },
    });
    estado.video = { ...r, chave: chaveVideo() };
    medir('export_success', { seconds: Math.round(r.ms / 1000), codec: PERFIL_H264[r.codec.slice(5, 7)] || 'h264', mb: Math.round(r.blob.size / 1e6) });
    botaoBaixar.textContent = 'Salvar vídeo no celular';
    if (!/Android|iPhone|iPad/i.test(navigator.userAgent)) medirSalvo(await entregarArquivo(r.blob, nomeArquivo()));
  } catch (e) {
    if (exportando) medir('export_error', { reason: e.motivo === 'unsupported' ? 'unsupported' : (typeof DOMException !== 'undefined' && e instanceof DOMException) ? 'encoder' : 'other' });
    console.error(e);
    botaoBaixar.textContent = 'Tentar de novo';
    avisarPrevia(e.message || 'Não conseguimos gerar o vídeo.');
  } finally {
    botaoBaixar.disabled = false;
    botaoBaixar.classList.remove('ocupado');
  }
});
