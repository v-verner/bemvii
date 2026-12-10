<?php
declare(strict_types=1);

// Compra de pacotes de créditos pelo Asaas (Pix ou cartão à vista).
//   acao=criar   { dispositivo, pacote, nome, email, cpf, metodo: pix|cartao, cartao?: {numero, validade, cvv, nome} }
//   acao=status  { dispositivo, pedido }   consulta o Asaas (o webhook pode demorar) e credita se pagou
//   acao=simular { dispositivo, pedido }   só no sandbox: finge que o Pix foi pago
// O preço vem sempre daqui; o navegador só mostra.
require __DIR__ . '/../../src/bootstrap.php';
require __DIR__ . '/../../src/Conta.php';
require __DIR__ . '/../../src/Asaas.php';
require __DIR__ . '/../../src/Email.php';
require __DIR__ . '/../../src/Robo.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') responderJson(['erro' => 'método'], 405);
$p = json_decode(file_get_contents('php://input') ?: '', true);
if (!is_array($p)) responderJson(['erro' => 'pedido inválido'], 400);

$dispositivo = substr(preg_replace('/[^a-z0-9]/i', '', (string) ($p['dispositivo'] ?? '')), 0, 32);
if (strlen($dispositivo) < 16) responderJson(['erro' => 'dispositivo'], 400);

$db = db();
Conta::prepararBanco($db);
$asaas = new Asaas((string) cfg('ASAAS_API_KEY'));
$acao = (string) ($p['acao'] ?? '');

function falha(string $msg, int $cod = 400, string $campo = ''): never
{
    responderJson(['erro' => 'compra', 'mensagem' => $msg, 'campo' => $campo], $cod);
}

function respostaPedido(PDO $db, array $pedido, string $dispositivo, array $extra = []): never
{
    $conta = new Conta($db, $dispositivo);
    responderJson(['pedido' => $pedido['uuid'], 'status' => $pedido['status'], 'creditos' => (int) $pedido['creditos']] + $extra + $conta->estado());
}

function pedidoDoAparelho(PDO $db, string $uuid, string $dispositivo): array
{
    $q = $db->prepare('SELECT * FROM pedidos WHERE uuid = ? AND dispositivo = ?');
    $q->execute([$uuid, $dispositivo]);
    return $q->fetch(PDO::FETCH_ASSOC) ?: falha('Pedido não encontrado.', 404);
}

if ($acao === 'status' || $acao === 'simular') {
    $pedido = pedidoDoAparelho($db, (string) ($p['pedido'] ?? ''), $dispositivo);
    // A tela pergunta a cada 4 s, mas quem avisa do pagamento é o webhook: ao Asaas só perguntamos de 15 em 15 s por pedido,
    // para não estourar a cota da API com várias pessoas esperando o Pix ao mesmo tempo.
    $consultar = $acao === 'simular' || time() - (int) $pedido['consultado_em'] >= 15;
    if ($pedido['status'] !== 'pago' && (string) $pedido['asaas_id'] !== '' && $consultar) {
        $db->prepare('UPDATE pedidos SET consultado_em = ? WHERE id = ?')->execute([time(), $pedido['id']]);
        try {
            if ($acao === 'simular') {
                if (!$asaas->sandbox()) falha('Só no sandbox.', 403);
                $asaas->simularPagamento($pedido['asaas_id']);
            }
            $st = $asaas->status($pedido['asaas_id']);
        } catch (AsaasErro $e) {
            $st = 'desconhecido';
        }
        if ($st === 'pago' && Conta::confirmarPedido($db, (int) $pedido['id'])) avisarPagamento($db, (int) $pedido['id']);
        elseif (in_array($st, ['cancelado', 'estornado'], true)) $db->prepare('UPDATE pedidos SET status = ? WHERE id = ?')->execute([$st, $pedido['id']]);
        $pedido = pedidoDoAparelho($db, $pedido['uuid'], $dispositivo);
    }
    respostaPedido($db, $pedido, $dispositivo);
}

if ($acao !== 'criar') falha('Ação desconhecida.');

// ---- criar ----
$pacote = Conta::PACOTES[(int) ($p['pacote'] ?? 0)] ?? falha('Escolha um pacote.', 400, 'pacote');
$nome = trim(preg_replace('/\s+/', ' ', strip_tags((string) ($p['nome'] ?? ''))));
$email = strtolower(trim((string) ($p['email'] ?? '')));
$cpf = preg_replace('/\D/', '', (string) ($p['cpf'] ?? ''));
$metodo = ($p['metodo'] ?? '') === 'cartao' ? 'cartao' : 'pix';

if (mb_strlen($nome) < 3 || !str_contains($nome, ' ')) falha('Escreva seu nome completo.', 400, 'nome');
if (!Conta::emailValido($email)) falha('Confira o e-mail: é para ele que vão os créditos.', 400, 'email');
if (!Conta::cpfValido($cpf)) falha('Confira o CPF.', 400, 'cpf');

$cartao = null;
if ($metodo === 'cartao') {
    $c = (array) ($p['cartao'] ?? []);
    $num = preg_replace('/\D/', '', (string) ($c['numero'] ?? ''));
    $val = preg_replace('/\D/', '', (string) ($c['validade'] ?? ''));
    $cvv = preg_replace('/\D/', '', (string) ($c['cvv'] ?? ''));
    $tit = trim(preg_replace('/\s+/', ' ', strip_tags((string) ($c['nome'] ?? ''))));
    if (!luhn($num)) falha('Confira o número do cartão.', 400, 'cartao-numero');
    $mes = substr($val, 0, 2);
    $ano = substr($val, 2);
    $ano = strlen($ano) === 2 ? '20' . $ano : $ano;
    if (!in_array(strlen($val), [4, 6], true) || (int) $mes < 1 || (int) $mes > 12 || (int) ($ano . $mes) < (int) date('Ym')) falha('Confira a validade (MM/AA).', 400, 'cartao-validade');
    if (!in_array(strlen($cvv), [3, 4], true)) falha('Confira o CVV: 3 ou 4 números no verso.', 400, 'cartao-cvv');
    if (mb_strlen($tit) < 3) falha('Escreva o nome como está no cartão.', 400, 'cartao-nome');
    $cartao = ['numero' => $num, 'mes' => $mes, 'ano' => $ano, 'cvv' => $cvv, 'nome' => mb_substr($tit, 0, 100)];
}

// Anti-robô antes de falar com o Asaas: barra teste de cartão roubado em série.
Robo::exigir($p, 'compra');

// Freio: no máximo 8 pedidos por rede por hora (Pix gerado e abandonado não custa, mas cartão testado em série sim).
$ip = ipHash();
$q = $db->prepare("SELECT COUNT(*) FROM pedidos WHERE ip_hash = ? AND ts >= datetime('now', '-1 hour')");
$q->execute([$ip]);
if ((int) $q->fetchColumn() >= 8) falha('Muitas tentativas de compra. Espere alguns minutos.', 429);

// Os créditos vão para a conta do e-mail. O aparelho só passa a usar essa conta quando o pagamento confirma
// (Conta::confirmarPedido): assim, digitar o e-mail de outra pessoa aqui não dá acesso aos créditos dela.
$contaId = Conta::contaPorEmail($db, $email, true);

$uuid = bin2hex(random_bytes(12));
$db->prepare("INSERT INTO pedidos (ts, uuid, conta_id, dispositivo, pacote, creditos, valor, metodo, status, ip_hash)
    VALUES (datetime('now'), ?, ?, ?, ?, ?, ?, ?, 'criando', ?)")
    ->execute([$uuid, $contaId, $dispositivo, (int) $p['pacote'], $pacote['creditos'], $pacote['valor'], $metodo, $ip]);
$pedidoId = (int) $db->lastInsertId();

try {
    $q = $db->prepare('SELECT asaas_cliente FROM contas WHERE id = ?');
    $q->execute([$contaId]);
    $cliente = (string) $q->fetchColumn();
    if ($cliente === '') {
        $cliente = $asaas->criarCliente($nome, $email, $cpf, 'conta-' . $contaId);
        $db->prepare('UPDATE contas SET asaas_cliente = ? WHERE id = ?')->execute([$cliente, $contaId]);
    }
    $cob = $asaas->cobrar($cliente, $pacote['valor'], "benvii · {$pacote['nome']}", 'pedido-' . $uuid, $metodo, $cartao, ['email' => $email, 'cpf' => $cpf], ipCliente());
} catch (AsaasErro $e) {
    unset($cartao);
    // Sem resposta no cartão: a cobrança pode ter passado. Fica como incerto e o webhook resolve.
    $db->prepare('UPDATE pedidos SET status = ? WHERE id = ?')->execute([$metodo === 'cartao' && $e->getCode() === 0 ? 'incerto' : 'falhou', $pedidoId]);
    $msg = $e->getMessage();
    if (stripos($msg, 'cpf') !== false) falha('O Asaas não aceitou esse CPF. Confira os números.', 400, 'cpf');
    if ($metodo === 'cartao' && $e->getCode() === 400) falha('O cartão não foi aprovado. Confira os dados ou pague com Pix.', 400, 'cartao-numero');
    if ($metodo === 'cartao' && $e->getCode() === 0) falha('Não tivemos resposta do banco. Antes de tentar de novo, confira seu e-mail: se o pagamento passou, o aviso chega em alguns minutos.', 502);
    error_log('benvii asaas: ' . $msg);
    falha('Não conseguimos falar com o pagamento agora. Tente de novo em instantes.', 502);
}
unset($cartao);

$db->prepare("UPDATE pedidos SET asaas_id = ?, status = 'pendente' WHERE id = ?")->execute([$cob['id'], $pedidoId]);
if ($cob['status'] === 'pago' && Conta::confirmarPedido($db, $pedidoId)) avisarPagamento($db, $pedidoId);

$pedido = pedidoDoAparelho($db, $uuid, $dispositivo);
respostaPedido($db, $pedido, $dispositivo, $metodo === 'pix' ? [
    'qr_imagem' => $cob['qr_imagem'], 'qr_texto' => $cob['qr_texto'], 'valor' => $pacote['valor'], 'sandbox' => $asaas->sandbox(),
] : ['valor' => $pacote['valor']]);

function luhn(string $n): bool
{
    $l = strlen($n);
    if ($l < 13 || $l > 19) return false;
    $s = 0;
    for ($i = 0; $i < $l; $i++) {
        $d = (int) $n[$l - 1 - $i];
        if ($i % 2) { $d *= 2; if ($d > 9) $d -= 9; }
        $s += $d;
    }
    return $s % 10 === 0;
}
