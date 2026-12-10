// Testes da revisão: regras de crédito com pedidos simultâneos e vínculo de conta só depois do pagamento.
// Uso: node tests/revisao.mjs  (servidor em localhost:8091, MODO_TESTE=1, Asaas sandbox). Gasta alguns centavos de IA.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const B = process.env.BASE || 'http://localhost:8091';
const base = JSON.parse(readFileSync(new URL('../data/payload.json', import.meta.url)));
const id = () => 'rev' + Math.random().toString(36).slice(2) + Date.now().toString(36) + 'xxxxxxxx';
const post = async (arq, corpo) => { const r = await fetch(`${B}/api/${arq}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
const robo = 'XXXX.DUMMY.TOKEN.XXXX';
let falhas = 0;
const ok = (cond, nome, extra = '') => { console.log((cond ? 'ok   ' : 'FALHA') + ' ' + nome + (extra ? '  ' + extra : '')); if (!cond) falhas++; };
const conta = arr => arr.reduce((m, r) => (m[r.s] = (m[r.s] || 0) + 1, m), {});

// 1. três prévias ao mesmo tempo no mesmo aparelho: só uma é grátis
const A = id();
const video = d => post('roteiro.php', { ...base, dispositivo: d, modo: 'video', robo });
let rs = await Promise.all([video(A), video(A), video(A)]);
ok(conta(rs)[200] === 1 && conta(rs)[402] === 2, '3 prévias simultâneas: 1 passa, 2 pedem crédito', JSON.stringify(conta(rs)));
const v = rs.find(r => r.s === 200).j;
ok(v.video && v.video.pago === false && v.video.trocas_limite === 1, 'prévia grátis: 1 troca');

// 2. três trocas ao mesmo tempo na prévia grátis: só uma passa
const troca = (d, vid, rot) => post('roteiro.php', { ...base, dispositivo: d, modo: 'cena', indice: 2, roteiro: rot, video_id: vid });
rs = await Promise.all([troca(A, v.video_id, v.cenas), troca(A, v.video_id, v.cenas), troca(A, v.video_id, v.cenas)]);
ok(conta(rs)[200] === 1 && conta(rs)[402] === 2, '3 trocas simultâneas: 1 passa', JSON.stringify(conta(rs)));

// 3. roteiro adulterado na troca é recusado sem gastar IA
let r = await post('roteiro.php', { ...base, dispositivo: A, modo: 'cena', indice: 2, roteiro: [...v.cenas, ...v.cenas], video_id: v.video_id });
ok(r.s === 400, 'roteiro com cenas a mais: 400', String(r.s));
r = await post('roteiro.php', { ...base, dispositivo: A, modo: 'cena', indice: 1, roteiro: v.cenas.map(c => ({ ...c, tipo: 'hack' })), video_id: v.video_id });
ok(r.s === 400, 'tipo de cena desconhecido: 400', String(r.s));

// 4. e-mail de outra pessoa no checkout não dá acesso antes de pagar
const email = `rev${Date.now()}@example.com`;
const compra = d => post('compra.php', { acao: 'criar', dispositivo: d, pacote: 1, metodo: 'pix', nome: 'Marina Teste', email, cpf: '529.982.247-25', robo });
const dono = id(), intruso = id();
let c = await compra(dono);
const pedidoDono = c.j.pedido;
ok(c.s === 200 && c.j.email == null && c.j.saldo === 0, 'Pix criado: aparelho ainda sem conta', `${c.s} ${c.j.mensagem || ''}`);
r = await post('compra.php', { acao: 'simular', dispositivo: dono, pedido: c.j.pedido });
ok(r.j.status === 'pago' && r.j.saldo === 1 && !!r.j.email, 'pagou: 1 crédito e conta ligada', JSON.stringify([r.j.status, r.j.saldo]));
c = await compra(intruso);
r = await post('conta.php', { dispositivo: intruso });
ok(r.j.saldo === 0 && r.j.email == null, 'intruso com o mesmo e-mail e Pix sem pagar: saldo 0, sem conta', JSON.stringify([r.j.saldo, r.j.email]));
r = await post('compra.php', { acao: 'status', dispositivo: intruso, pedido: c.j.pedido });
const r2 = await post('compra.php', { acao: 'status', dispositivo: intruso, pedido: c.j.pedido });
ok(r.j.status === 'pendente' && r2.j.status === 'pendente', 'consultas seguidas do Pix pendente respondem');

// 5. dois vídeos novos ao mesmo tempo com 1 crédito: só um sai
rs = await Promise.all([video(dono), video(dono)]); // a 1ª prévia do dono é grátis: uma das duas gasta o crédito
r = await post('conta.php', { dispositivo: dono });
ok(conta(rs)[200] === 2 && r.j.saldo === 0, 'grátis + pago simultâneos: 2 vídeos, saldo 0', JSON.stringify([conta(rs), r.j.saldo]));
rs = await Promise.all([video(dono), video(dono)]);
ok(conta(rs)[402] === 2, 'sem saldo: os dois pedem crédito', JSON.stringify(conta(rs)));

// 6. estorno pelo webhook: tira os créditos uma vez só, avisa por e-mail e segura vídeo novo
const env = Object.fromEntries(readFileSync(new URL('../.env', import.meta.url), 'utf8').split(/\r?\n/).filter(l => l.includes('=') && !l.startsWith('#')).map(l => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')]; }));
const { DatabaseSync } = await import('node:sqlite');
const banco = new DatabaseSync(fileURLToPath(new URL('../data/benvii.sqlite', import.meta.url)), { readOnly: true });
const asaasId = banco.prepare('SELECT asaas_id FROM pedidos WHERE uuid = ?').get(pedidoDono)?.asaas_id;
const aviso = (token, evento, status) => fetch(`${B}/api/asaas.php`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'asaas-access-token': token }, body: JSON.stringify({ event: evento, payment: { id: asaasId, status, externalReference: 'pedido-' + pedidoDono } }) }).then(x => x.status);
const emailsEstorno = () => readdirSync(new URL('../data/emails/', import.meta.url)).filter(f => { const t = readFileSync(new URL('../data/emails/' + f, import.meta.url), 'utf8'); return t.includes(email) && t.includes('estornado'); }).length;
if (!env.ASAAS_WEBHOOK_TOKEN || !asaasId) ok(false, 'estorno: falta ASAAS_WEBHOOK_TOKEN no .env ou o pedido não tem cobrança');
else {
  ok(await aviso('token-errado', 'PAYMENT_REFUNDED', 'REFUNDED') === 401, 'webhook com token errado: 401');
  r = await post('conta.php', { dispositivo: dono });
  ok(r.j.saldo === 0, 'token errado não mexe no saldo', String(r.j.saldo));
  ok(await aviso(env.ASAAS_WEBHOOK_TOKEN, 'PAYMENT_RECEIVED', 'RECEIVED') === 200, 'webhook de pagamento repetido: 200');
  r = await post('conta.php', { dispositivo: dono });
  ok(r.j.saldo === 0, 'pagamento repetido não credita de novo', String(r.j.saldo));
  ok(await aviso(env.ASAAS_WEBHOOK_TOKEN, 'PAYMENT_REFUNDED', 'REFUNDED') === 200, 'webhook de estorno: 200');
  r = await post('conta.php', { dispositivo: dono });
  ok(r.j.saldo === -1, 'estorno tira o crédito da compra (já usado: saldo -1)', String(r.j.saldo));
  ok(banco.prepare('SELECT status FROM pedidos WHERE uuid = ?').get(pedidoDono).status === 'estornado', 'pedido fica estornado');
  if (!env.SMTP_HOST) ok(emailsEstorno() === 1, 'e-mail de estorno enviado uma vez', String(emailsEstorno()));
  await aviso(env.ASAAS_WEBHOOK_TOKEN, 'PAYMENT_REFUNDED', 'REFUNDED');
  r = await post('conta.php', { dispositivo: dono });
  ok(r.j.saldo === -1, 'estorno repetido não tira em dobro', String(r.j.saldo));
  if (!env.SMTP_HOST) ok(emailsEstorno() === 1, 'estorno repetido não manda outro e-mail', String(emailsEstorno()));
  r = await video(dono);
  ok(r.s === 402, 'saldo negativo: vídeo novo pede crédito', String(r.s));
}
banco.close();

console.log(falhas ? `\n${falhas} falha(s)` : '\ntudo certo');
process.exit(falhas ? 1 : 0);
