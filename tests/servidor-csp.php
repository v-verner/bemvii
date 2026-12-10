<?php
declare(strict_types=1);

// Servidor local que imita o Apache: serve public/ com os mesmos cabeçalhos de segurança do .htaccess
// (o `php -S ... -t public` comum ignora o .htaccess, então a Content-Security-Policy não é testada nele).
// Uso: php -S localhost:8092 tests/servidor-csp.php
$raiz = realpath(__DIR__ . '/../public');
preg_match_all('/^\s*Header always set (\S+) "([^"]+)"/m', (string) file_get_contents(__DIR__ . '/../.htaccess'), $cabecalhos, PREG_SET_ORDER);
foreach ($cabecalhos as $c) header("{$c[1]}: {$c[2]}");

$caminho = urldecode((string) parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH));
if (str_ends_with($caminho, '/')) $caminho .= 'index.html';
$arquivo = realpath($raiz . $caminho);
if (!$arquivo || !str_starts_with($arquivo, $raiz . DIRECTORY_SEPARATOR) || !is_file($arquivo)) {
    http_response_code(404);
    exit;
}
if (str_ends_with($arquivo, '.php')) {
    require $arquivo;
    exit;
}
$tipos = ['html' => 'text/html; charset=utf-8', 'js' => 'text/javascript', 'css' => 'text/css', 'woff2' => 'font/woff2', 'png' => 'image/png',
    'svg' => 'image/svg+xml', 'ico' => 'image/x-icon', 'txt' => 'text/plain; charset=utf-8', 'xml' => 'application/xml', 'json' => 'application/json'];
header('Content-Type: ' . ($tipos[strtolower(pathinfo($arquivo, PATHINFO_EXTENSION))] ?? 'application/octet-stream'));
readfile($arquivo);
