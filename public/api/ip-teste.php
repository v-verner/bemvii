<?php
declare(strict_types=1);

// TEMPORÁRIO (11/12/2026): mostra qual IP o servidor enxerga atrás da Cloudflare e da CDN da Hostinger.
// Não grava nada. Apagar logo depois da checagem.
require __DIR__ . '/../../src/bootstrap.php';

$remoto = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
$naCloudflare = false;
foreach (FAIXAS_CLOUDFLARE as $f) if (ipNaFaixa($remoto, $f)) { $naCloudflare = true; break; }

responderJson([
    'remote_addr' => $remoto,
    'remote_addr_e_cloudflare' => $naCloudflare,
    'cf_connecting_ip' => (string) ($_SERVER['HTTP_CF_CONNECTING_IP'] ?? ''),
    'x_forwarded_for' => (string) ($_SERVER['HTTP_X_FORWARDED_FOR'] ?? ''),
    'x_real_ip' => (string) ($_SERVER['HTTP_X_REAL_IP'] ?? ''),
    'ip_que_o_site_usa' => ipCliente(),
]);
