<?php
declare(strict_types=1);

// Rotina diária: apaga o que venceu e faz a cópia de segurança do banco.
// Roda só pela linha de comando (cron da Hostinger), nunca pela web:
//   php /caminho/do/site/src/limpeza.php
// Prazos (os mesmos entram na política de privacidade):
//   - links de entrada: 30 dias depois de vencidos;
//   - registros de erro do navegador: 90 dias;
//   - pedidos que nem chegaram ao Asaas (criando/falhou, sem cobrança): 30 dias;
//   - cópias de segurança: as 7 mais recentes.
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require __DIR__ . '/bootstrap.php';
require __DIR__ . '/Conta.php';

$db = db();
Conta::prepararBanco($db);
$existe = fn(string $tabela): bool => (bool) $db->query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = " . $db->quote($tabela))->fetchColumn();

$apagados = [];
$apagados['entradas'] = $db->exec("DELETE FROM entradas WHERE expira < datetime('now', '-30 days')");
// Convites: o apelido de quem foi convidado sai 6 meses depois de usado, vencido ou cancelado.
$apagados['convites'] = $existe('convites') ? $db->exec("DELETE FROM convites WHERE COALESCE(usado_em, expira) < datetime('now', '-6 months') OR (cancelado = 1 AND ts < datetime('now', '-6 months'))") : 0;
$apagados['erros'] = $existe('erros') ? $db->exec("DELETE FROM erros WHERE ts < datetime('now', '-90 days')") : 0;
$apagados['pedidos sem cobrança'] = $db->exec("DELETE FROM pedidos WHERE status IN ('criando', 'falhou') AND COALESCE(asaas_id, '') = '' AND ts < datetime('now', '-30 days')");

// Cópia de segurança: o banco guarda os créditos pagos. VACUUM INTO gera um arquivo íntegro mesmo com o site em uso.
$dir = __DIR__ . '/../data/backup';
if (!is_dir($dir)) mkdir($dir, 0775, true);
$arquivo = $dir . '/benvii-' . date('Ymd') . '.sqlite';
if (is_file($arquivo)) unlink($arquivo);
$db->exec('VACUUM INTO ' . $db->quote($arquivo));
$copias = glob($dir . '/benvii-*.sqlite') ?: [];
sort($copias);
foreach (array_slice($copias, 0, -7) as $velha) unlink($velha);

$resumo = implode(', ', array_map(fn($k, $v) => "{$k}: {$v}", array_keys($apagados), $apagados));
echo date('Y-m-d H:i') . " limpeza feita ({$resumo}); cópia em data/backup/" . basename($arquivo) . "\n";
