<?php
declare(strict_types=1);

/**
 * Cloudflare Turnstile: o navegador ganha um token, o servidor confere no siteverify antes de gastar IA ou falar com o Asaas.
 *
 * .env:
 * - TURNSTILE_SITE_KEY / TURNSTILE_SECRET: do widget criado na Cloudflare.
 * - TURNSTILE_HOSTNAMES: domínios do site separados por vírgula (em produção, só bemvii.com.br, sem localhost).
 * Sem chave e com MODO_TESTE=1, usa as chaves de teste públicas da Cloudflare (sempre passam).
 * Sem chave fora do modo de teste, bloqueia tudo: melhor falhar fechado do que abrir a porta.
 */
final class Robo
{
    private const TESTE_SITE = '1x00000000000000000000AA';
    private const TESTE_SECRET = '1x0000000000000000000000000000000AA';

    public static function chaveSite(): string
    {
        return (string) (cfg('TURNSTILE_SITE_KEY') ?: (cfg('MODO_TESTE') === '1' ? self::TESTE_SITE : ''));
    }

    public static function verificar(string $token, string $acao): bool
    {
        $segredo = (string) (cfg('TURNSTILE_SECRET') ?: (cfg('MODO_TESTE') === '1' ? self::TESTE_SECRET : ''));
        if ($segredo === '' || $token === '' || strlen($token) > 2048) return false;

        $ch = curl_init('https://challenges.cloudflare.com/turnstile/v0/siteverify');
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_POSTFIELDS => http_build_query(['secret' => $segredo, 'response' => $token, 'remoteip' => ipCliente()]),
        ]);
        $resp = curl_exec($ch);
        $cod = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        if ($resp === false || $cod !== 200) return false; // sem resposta: falha fechado
        $r = json_decode((string) $resp, true);
        if (!is_array($r) || ($r['success'] ?? false) !== true) return false;

        // Chave de teste: a Cloudflare não devolve ação e responde "example.com". Só aqui as duas checagens são puladas.
        if (!empty($r['metadata']['result_with_testing_key'])) return true;

        $hosts = array_filter(array_map('trim', explode(',', (string) cfg('TURNSTILE_HOSTNAMES'))));
        return ($r['action'] ?? '') === $acao && in_array($r['hostname'] ?? '', $hosts, true);
    }

    /** Responde 403 e encerra quando o token não passa. */
    public static function exigir(array $pedido, string $acao): void
    {
        if (!self::verificar((string) ($pedido['robo'] ?? ''), $acao)) {
            responderJson(['erro' => 'robo', 'mensagem' => 'Não conseguimos confirmar que você não é um robô. Tente de novo.'], 403);
        }
    }
}
