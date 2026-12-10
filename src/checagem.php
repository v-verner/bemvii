<?php
declare(strict_types=1);

// Configuração de produção que falha fechada: com o endereço de produção no .env, o site não atende
// enquanto estiver em modo de teste ou sem as chaves que protegem pagamento, anti-robô e e-mail.
// O log recebe só o nome do que falta, nunca o valor.

/** Nomes do que está errado na configuração de produção. Vazio = tudo certo (ou não é produção). */
function problemasDeConfiguracao(): array
{
    if (!str_starts_with(cfg('URL_BASE'), 'https://bemvii.com.br')) return [];
    $problemas = [];
    if (cfg('MODO_TESTE') === '1') $problemas[] = 'MODO_TESTE ligado';
    foreach (['TURNSTILE_SECRET', 'ASAAS_WEBHOOK_TOKEN', 'SAL_IP', 'SMTP_HOST'] as $chave) {
        if (cfg($chave) === '') $problemas[] = "falta {$chave}";
    }
    return $problemas;
}

function checarConfiguracao(): void
{
    $problemas = problemasDeConfiguracao();
    if (!$problemas) return;
    error_log('benvii configuração de produção incompleta: ' . implode(', ', $problemas));
    if (PHP_SAPI === 'cli') {
        fwrite(STDERR, 'Configuração de produção incompleta: ' . implode(', ', $problemas) . "\n");
        exit(1);
    }
    http_response_code(503);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('Retry-After: 300');
    echo json_encode(['erro' => 'configuracao', 'mensagem' => 'O benvii está em manutenção. Volte em alguns minutos.'], JSON_UNESCAPED_UNICODE);
    exit;
}
