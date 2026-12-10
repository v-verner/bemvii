<?php
declare(strict_types=1);

// IP de quem acessa. O site fica atrás da Cloudflare: o REMOTE_ADDR é o da Cloudflare e o IP da pessoa vem
// no cabeçalho CF-Connecting-IP. O cabeçalho só vale quando o pedido chegou mesmo de uma faixa da Cloudflare;
// vindo de qualquer outro lugar ele pode ser inventado, e aí fica o REMOTE_ADDR.
// Faixas publicadas em https://www.cloudflare.com/ips/ (conferidas em 10/12/2026; mudam raramente).
const FAIXAS_CLOUDFLARE = [
    '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18',
    '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13',
    '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
    '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32',
];

function ipNaFaixa(string $ip, string $faixa): bool
{
    [$rede, $bits] = explode('/', $faixa);
    $a = @inet_pton($ip);
    $b = @inet_pton($rede);
    if ($a === false || $b === false || strlen($a) !== strlen($b)) return false;
    $bits = (int) $bits;
    $inteiros = intdiv($bits, 8);
    if (substr($a, 0, $inteiros) !== substr($b, 0, $inteiros)) return false;
    $resto = $bits % 8;
    if ($resto === 0) return true;
    $mascara = 0xFF << (8 - $resto) & 0xFF;
    return (ord($a[$inteiros]) & $mascara) === (ord($b[$inteiros]) & $mascara);
}

function ipCliente(): string
{
    $direto = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
    $informado = trim((string) ($_SERVER['HTTP_CF_CONNECTING_IP'] ?? ''));
    if ($informado === '' || filter_var($informado, FILTER_VALIDATE_IP) === false) return $direto;
    // Faixas extras de proxy confiável (por exemplo, o proxy interno da hospedagem), separadas por vírgula.
    $extras = array_filter(array_map('trim', explode(',', cfg('PROXIES_CONFIAVEIS'))));
    foreach ([...FAIXAS_CLOUDFLARE, ...$extras] as $faixa) {
        if (str_contains($faixa, '/') && ipNaFaixa($direto, $faixa)) return $informado;
    }
    return $direto;
}
