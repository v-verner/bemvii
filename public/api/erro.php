<?php
declare(strict_types=1);

// Erros do navegador da pessoa: só mensagem técnica e navegador, nunca texto da conversa.
require __DIR__ . '/../../src/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') responderJson(['erro' => 'método'], 405);
$p = json_decode(substr(file_get_contents('php://input') ?: '', 0, 4000), true);
if (!is_array($p)) responderJson(['ok' => false], 400);

$db = db();
$db->exec('CREATE TABLE IF NOT EXISTS erros (id INTEGER PRIMARY KEY, ts TEXT, ip_hash TEXT, onde TEXT, msg TEXT, pilha TEXT, ua TEXT)');
$q = $db->prepare("SELECT COUNT(*) FROM erros WHERE ip_hash = ? AND ts >= datetime('now', '-1 hour')");
$q->execute([ipHash()]);
if ((int) $q->fetchColumn() < 50) {
    $db->prepare("INSERT INTO erros (ts, ip_hash, onde, msg, pilha, ua) VALUES (datetime('now'), ?, ?, ?, ?, ?)")
        ->execute([ipHash(), mb_substr((string) ($p['onde'] ?? ''), 0, 30), mb_substr((string) ($p['msg'] ?? ''), 0, 300),
            mb_substr((string) ($p['pilha'] ?? ''), 0, 800), mb_substr((string) ($p['ua'] ?? ''), 0, 300)]);
}
responderJson(['ok' => true]);
