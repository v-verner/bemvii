<?php
declare(strict_types=1);

require __DIR__ . '/../vendor/autoload.php';

// Erro inesperado nunca vaza caminho de arquivo nem quebra o JSON: vai para o log e a pessoa recebe uma frase.
ini_set('display_errors', '0');
set_exception_handler(function (Throwable $e): void {
    error_log('benvii erro: ' . get_class($e) . ': ' . $e->getMessage() . ' em ' . basename($e->getFile()) . ':' . $e->getLine());
    if (!headers_sent()) {
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
    }
    echo json_encode(['erro' => 'interno', 'mensagem' => 'Algo deu errado do nosso lado. Tente de novo em instantes.'], JSON_UNESCAPED_UNICODE);
});

// .env simples: CHAVE=valor
foreach (@file(__DIR__ . '/../.env', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $linha) {
    if ($linha[0] === '#' || !str_contains($linha, '=')) continue;
    [$k, $v] = explode('=', $linha, 2);
    $k = trim($k);
    $v = trim(trim($v), "\"'");
    // O .env do projeto manda: evita herdar variáveis do ambiente da máquina.
    putenv($k . '=' . $v);
}

function cfg(string $k, string $padrao = ''): string
{
    $v = getenv($k);
    return $v === false || $v === '' ? $padrao : $v;
}

require __DIR__ . '/checagem.php';
require __DIR__ . '/ip.php';
checarConfiguracao();

function db(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    $dir = __DIR__ . '/../data';
    if (!is_dir($dir)) mkdir($dir, 0775, true);
    $pdo = new PDO('sqlite:' . $dir . '/benvii.sqlite');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    // Vários pedidos ao mesmo tempo (consulta do Pix, webhook, geração): espera a vez em vez de falhar com "database is locked".
    $pdo->exec('PRAGMA busy_timeout = 5000');
    $pdo->exec('PRAGMA journal_mode = WAL');
    // Nada da conversa é guardado: só métricas de custo e uso.
    $pdo->exec('CREATE TABLE IF NOT EXISTS geracoes (
        id INTEGER PRIMARY KEY, ts TEXT, sessao TEXT, ip_hash TEXT, modo TEXT, modelo TEXT,
        tema TEXT, tom TEXT, cenas INTEGER, chars_amostra INTEGER,
        tokens_in INTEGER, tokens_out INTEGER, tokens_cache INTEGER, custo_usd REAL,
        ms INTEGER, tentativas INTEGER, ok INTEGER, erro TEXT)');
    // Colunas novas em bancos já criados.
    $cols = array_column($pdo->query('PRAGMA table_info(geracoes)')->fetchAll(PDO::FETCH_ASSOC), 'name');
    foreach (['dispositivo' => 'TEXT', 'video_id' => 'INTEGER', 'gratis' => 'INTEGER', 'chave' => 'TEXT'] as $c => $tipo) {
        if (!in_array($c, $cols, true)) $pdo->exec("ALTER TABLE geracoes ADD COLUMN {$c} {$tipo}");
    }
    // A tabela compras deixou de ser usada (os pedidos ficam em pedidos): sai dos bancos antigos, se estiver vazia.
    if ($pdo->query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'compras'")->fetchColumn()
        && !$pdo->query('SELECT 1 FROM compras LIMIT 1')->fetchColumn()) {
        $pdo->exec('DROP TABLE compras');
    }
    return $pdo;
}

// US$ por milhão de tokens (entrada, saída, leitura de cache).
function precoModelo(string $modelo): array
{
    return match ($modelo) {
        'claude-opus-5-5' => [4.0, 20.0, 0.20],
        'claude-sonnet-5-5' => [2.0, 10.0, 0.10],
        'claude-haiku-5-5' => [0.10, 0.50, 0.01],
        default => [4.0, 20.0, 0.20],
    };
}

function responderJson(array $dados, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($dados, JSON_UNESCAPED_UNICODE);
    exit;
}

function ipHash(): string
{
    return substr(hash('sha256', ipCliente() . cfg('SAL_IP', 'benvii')), 0, 16);
}
