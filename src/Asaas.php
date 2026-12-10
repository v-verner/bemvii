<?php
declare(strict_types=1);

/**
 * Cobrança por Pix ou cartão à vista na API v3 do Asaas, sem SDK (mesmo modelo da VVerner).
 * A chave de sandbox começa com "$aact_hmlg_" e vai para api-sandbox.
 * CPF e dados do cartão só passam por aqui na requisição: não vão para banco nem log.
 * O endereço do titular do cartão é fixo (CEP e número), como na VVerner: menos campos no checkout.
 */
final class Asaas
{
    private const PROD = 'https://api.asaas.com/v3';
    private const SANDBOX = 'https://api-sandbox.asaas.com/v3';
    private const CEP = '95680722';
    private const NUMERO = '862';
    private const PAGO = ['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH'];
    private const ESTORNO = ['REFUNDED', 'REFUND_REQUESTED', 'REFUND_IN_PROGRESS', 'CHARGEBACK_REQUESTED', 'CHARGEBACK_DISPUTE', 'AWAITING_CHARGEBACK_REVERSAL'];

    public function __construct(private string $chave) {}

    public function sandbox(): bool { return str_starts_with($this->chave, '$aact_hmlg_'); }

    public function criarCliente(string $nome, string $email, string $cpf, string $ref): string
    {
        $r = $this->req('POST', '/customers', [
            'name' => $nome, 'email' => $email, 'cpfCnpj' => preg_replace('/\D/', '', $cpf),
            'externalReference' => $ref,
            'notificationDisabled' => true, // quem fala com a pessoa é o bemvii
        ]);
        return (string) ($r['id'] ?? throw new AsaasErro('O Asaas não devolveu o cliente.'));
    }

    /** @return array{id:string,status:string,qr_imagem?:string,qr_texto?:string} */
    public function cobrar(string $cliente, float $valor, string $descricao, string $ref, string $metodo, ?array $cartao = null, array $titular = [], string $ip = ''): array
    {
        $corpo = [
            'customer' => $cliente,
            'billingType' => $metodo === 'cartao' ? 'CREDIT_CARD' : 'PIX',
            'value' => round($valor, 2),
            'dueDate' => date('Y-m-d', time() + ($metodo === 'cartao' ? 0 : 86400)),
            'description' => mb_substr($descricao, 0, 500),
            'externalReference' => $ref,
        ];
        if ($metodo === 'cartao') {
            $corpo['creditCard'] = ['holderName' => $cartao['nome'], 'number' => $cartao['numero'], 'expiryMonth' => $cartao['mes'], 'expiryYear' => $cartao['ano'], 'ccv' => $cartao['cvv']];
            $corpo['creditCardHolderInfo'] = [
                'name' => $cartao['nome'], 'email' => $titular['email'], 'cpfCnpj' => preg_replace('/\D/', '', $titular['cpf']),
                'postalCode' => self::CEP, 'addressNumber' => self::NUMERO,
                // Como CEP e número, o telefone do titular é o da empresa (ASAAS_TELEFONE): menos campos no checkout.
                'phone' => preg_replace('/\D/', '', (string) cfg('ASAAS_TELEFONE')),
            ];
            $corpo['remoteIp'] = $ip;
        }
        try {
            $p = $this->req('POST', '/payments', $corpo, $metodo === 'cartao' ? 60 : 20);
        } finally {
            unset($corpo, $cartao); // dados do cartão não ficam na memória além da requisição
        }
        $id = (string) ($p['id'] ?? throw new AsaasErro('O Asaas não devolveu a cobrança.'));
        $saida = ['id' => $id, 'status' => self::normalizar((string) ($p['status'] ?? ''))];
        if ($metodo === 'pix') {
            $qr = $this->req('GET', '/payments/' . rawurlencode($id) . '/pixQrCode');
            $saida['qr_imagem'] = !empty($qr['encodedImage']) ? 'data:image/png;base64,' . $qr['encodedImage'] : '';
            $saida['qr_texto'] = (string) ($qr['payload'] ?? '');
        }
        return $saida;
    }

    public function status(string $id): string
    {
        $p = $this->req('GET', '/payments/' . rawurlencode($id));
        return self::normalizar((string) ($p['status'] ?? ''), !empty($p['deleted']));
    }

    /** Só no sandbox: simula o pagamento. */
    public function simularPagamento(string $id): void
    {
        if (!$this->sandbox()) throw new AsaasErro('só no sandbox');
        $this->req('POST', '/sandbox/payment/' . rawurlencode($id) . '/confirm');
    }

    public static function normalizar(string $s, bool $apagado = false): string
    {
        if (in_array($s, self::PAGO, true)) return 'pago';
        if (in_array($s, self::ESTORNO, true)) return 'estornado';
        if ($apagado) return 'cancelado';
        return $s === '' ? 'desconhecido' : 'pendente';
    }

    private function req(string $metodo, string $caminho, ?array $corpo = null, int $timeout = 20): array
    {
        $ch = curl_init(($this->sandbox() ? self::SANDBOX : self::PROD) . $caminho);
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => $metodo,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_HTTPHEADER => ['access_token: ' . $this->chave, 'Content-Type: application/json', 'Accept: application/json', 'User-Agent: benvii/1.0'],
        ]);
        if ($corpo !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($corpo, JSON_UNESCAPED_UNICODE));
        $resp = curl_exec($ch);
        $cod = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $erroRede = curl_error($ch);
        if ($resp === false) throw new AsaasErro('Sem resposta do Asaas: ' . $erroRede, 0);
        $j = json_decode((string) $resp, true) ?: [];
        if ($cod < 200 || $cod >= 300) throw new AsaasErro((string) ($j['errors'][0]['description'] ?? "HTTP {$cod}"), $cod);
        return $j;
    }
}

final class AsaasErro extends RuntimeException {}
