<?php
declare(strict_types=1);

// Webhook do Asaas. Configurar no painel: URL https://bemvii.com.br/api/asaas.php, token = ASAAS_WEBHOOK_TOKEN,
// eventos de cobrança (PAYMENT_*). Responde 200 sempre que o token confere, para o Asaas não pausar a fila.
require __DIR__ . '/../../src/bootstrap.php';
require __DIR__ . '/../../src/Conta.php';
require __DIR__ . '/../../src/Email.php';

$esperado = (string) cfg('ASAAS_WEBHOOK_TOKEN');
$recebido = (string) ($_SERVER['HTTP_ASAAS_ACCESS_TOKEN'] ?? '');
if ($esperado === '' || !hash_equals($esperado, $recebido)) responderJson(['received' => false], 401);

$e = json_decode(file_get_contents('php://input') ?: '', true) ?: [];
$pag = (array) ($e['payment'] ?? []);
$ref = (string) ($pag['externalReference'] ?? '');
if (!str_starts_with($ref, 'pedido-')) responderJson(['received' => true]);

$db = db();
Conta::prepararBanco($db);
$q = $db->prepare('SELECT id, asaas_id FROM pedidos WHERE uuid = ?');
$q->execute([substr($ref, 7)]);
$pedido = $q->fetch(PDO::FETCH_ASSOC);
if (!$pedido || ($pedido['asaas_id'] && $pedido['asaas_id'] !== ($pag['id'] ?? ''))) responderJson(['received' => true]);

require __DIR__ . '/../../src/Asaas.php';
$st = Asaas::normalizar((string) ($pag['status'] ?? ''), !empty($pag['deleted']) || ($e['event'] ?? '') === 'PAYMENT_DELETED');
if ($st === 'pago') {
    if (Conta::confirmarPedido($db, (int) $pedido['id'])) avisarPagamento($db, (int) $pedido['id']);
} elseif (in_array($st, ['estornado', 'cancelado'], true)) {
    // Estorno: tira os créditos que ainda não foram usados (o saldo pode ficar negativo; aí novos vídeos param).
    // Só o aviso que encontra o pedido como pago tira os créditos: aviso repetido (ou dois ao mesmo tempo) não tira em dobro.
    $db->exec('BEGIN IMMEDIATE');
    try {
        $u = $db->prepare("UPDATE pedidos SET status = ? WHERE id = ? AND status = 'pago'");
        $u->execute([$st, $pedido['id']]);
        $eraPago = $u->rowCount() === 1;
        if ($eraPago) {
            $q = $db->prepare('SELECT conta_id, dispositivo, creditos, asaas_id FROM pedidos WHERE id = ?');
            $q->execute([$pedido['id']]);
            $p = $q->fetch(PDO::FETCH_ASSOC);
            $db->prepare("INSERT INTO creditos (ts, dispositivo, conta_id, delta, motivo, asaas_id) VALUES (datetime('now'), ?, ?, ?, 'estorno', ?)")
                ->execute([$p['dispositivo'], $p['conta_id'], -(int) $p['creditos'], $p['asaas_id']]);
        } else {
            $db->prepare('UPDATE pedidos SET status = ? WHERE id = ?')->execute([$st, $pedido['id']]);
        }
        $db->exec('COMMIT');
    } catch (Throwable $e) {
        $db->exec('ROLLBACK');
        throw $e;
    }
    if ($eraPago) avisarEstorno($db, (int) $pedido['id']);
}
responderJson(['received' => true]);
