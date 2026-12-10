<?php
declare(strict_types=1);

// Experimento: compara modelos na geração do roteiro usando a classe Roteiro sem alterá-la.
// Uso: php tests/comparar-modelos/comparar.php [--modelos=a,b] [--fixtures=casal-android] [--combos=amor:emocionante] [--teto=8]
// Cada execução vira um JSON em resultados/; execuções já salvas são puladas (dá para retomar).

require __DIR__ . '/../../src/bootstrap.php';
require __DIR__ . '/../../src/Roteiro.php';

use Http\Discovery\Psr18ClientDiscovery;
use Psr\Http\Client\ClientInterface;
use Psr\Http\Message\RequestInterface;
use Psr\Http\Message\ResponseInterface;

// Transporte que anota o uso de cada resposta: Roteiro::gerar lança exceção quando a validação
// falha duas vezes e o uso se perderia; assim o custo das falhas também entra na conta.
final class TransporteMedido implements ClientInterface
{
    public array $usos = [];
    public function __construct(private ClientInterface $interno) {}
    public function sendRequest(RequestInterface $req): ResponseInterface
    {
        $resp = $this->interno->sendRequest($req);
        $corpo = (string) $resp->getBody();
        $resp->getBody()->rewind();
        $j = json_decode($corpo, true);
        if (isset($j['usage'])) $this->usos[] = $j['usage'];
        return $resp;
    }
}

$args = [];
foreach (array_slice($argv, 1) as $a) if (preg_match('/^--(\w+)=(.*)$/', $a, $m)) $args[$m[1]] = $m[2];
$modelos = explode(',', $args['modelos'] ?? 'claude-haiku-5-5,claude-sonnet-5-5,claude-opus-5-5');
$combos = array_map(fn($c) => explode(':', $c), explode(',', $args['combos'] ?? 'amor:emocionante,retrospectiva:nostalgico,memes:engracado,amizade:epico'));
$teto = (float) ($args['teto'] ?? 8);
$esforco = $args['esforco'] ?? 'medium';
$limite = (int) ($args['limite'] ?? 45000); // teto da amostra em caracteres; 45000 é o do produto
$sufixo = $limite === 45000 ? '' : "-am{$limite}";

$dirFix = __DIR__ . '/../fixtures';
$fixtures = isset($args['fixtures']) ? explode(',', $args['fixtures']) : [];
if (!$fixtures) {
    foreach (glob($dirFix . '/*.txt') as $f) $fixtures[] = basename($f, '.txt');
    foreach (glob($dirFix . '/reais/*.txt') ?: [] as $f) $fixtures[] = 'reais/' . basename($f, '.txt');
}

$dirRes = __DIR__ . '/resultados';
$dirPay = __DIR__ . '/payloads';
@mkdir($dirRes, 0775, true);
@mkdir($dirPay, 0775, true);

function custoDe(string $modelo, array $usos): array
{
    [$pIn, $pOut, $pCache] = precoModelo($modelo);
    $t = ['in' => 0, 'out' => 0, 'cache' => 0, 'criacao' => 0];
    foreach ($usos as $u) {
        $t['in'] += $u['input_tokens'] ?? 0;
        $t['out'] += $u['output_tokens'] ?? 0;
        $t['cache'] += $u['cache_read_input_tokens'] ?? 0;
        $t['criacao'] += $u['cache_creation_input_tokens'] ?? 0;
    }
    // Mesma fórmula de public/api/roteiro.php.
    $t['usd'] = ($t['in'] * $pIn + $t['criacao'] * $pIn * 1.25 + $t['cache'] * $pCache + $t['out'] * $pOut) / 1e6;
    return $t;
}

function gastoAteAgora(string $dir): float
{
    $s = 0.0;
    foreach (array_merge(glob($dir . '/*.json'), glob($dir . '/../descartados/*.json')) as $f) $s += json_decode(file_get_contents($f), true)['custo']['usd'] ?? 0;
    return $s;
}

function payload(string $fix, string $tema, string $tom, string $dirFix, string $dirPay, int $limite, string $sufixo): array
{
    $arq = $dirPay . '/' . str_replace('/', '_', $fix) . "-{$tema}-{$tom}{$sufixo}.json";
    if (!is_file($arq)) {
        $cmd = 'node ' . escapeshellarg(__DIR__ . '/payload-limite.mjs') . ' ' . escapeshellarg("{$dirFix}/{$fix}.txt") . ' ' . escapeshellarg($tema) . ' ' . escapeshellarg($tom) . ' 20 ' . $limite;
        $out = shell_exec($cmd);
        if (!$out || !json_decode($out, true)) throw new RuntimeException("payload falhou: {$fix}");
        file_put_contents($arq, $out);
    }
    $p = json_decode(file_get_contents($arq), true);
    $p['duracao'] = 20;
    $p['numCenas'] = 6;
    return $p;
}

function executar(string $modelo, string $esforco, array $p): array
{
    $t = new TransporteMedido(Psr18ClientDiscovery::find());
    // baseUrl explícito: o shell desta máquina aponta ANTHROPIC_BASE_URL para um proxy.
    $cliente = new Anthropic\Client(apiKey: cfg('ANTHROPIC_API_KEY'), baseUrl: 'https://api.anthropic.com', requestOptions: ['transporter' => $t]);
    $ini = microtime(true);
    $r = ['ok' => false, 'erro' => null, 'cenas' => null, 'tentativas' => null];
    try {
        $g = (new Roteiro($cliente, $modelo, $esforco))->gerar($p);
        $r = ['ok' => true, 'erro' => null, 'cenas' => $g['cenas'], 'tentativas' => $g['tentativas']];
    } catch (Throwable $e) {
        $r['erro'] = mb_substr(get_class($e) . ': ' . $e->getMessage(), 0, 500);
        $r['tentativas'] = count($t->usos);
    }
    $r['ms'] = (int) ((microtime(true) - $ini) * 1000);
    $r['custo'] = custoDe($modelo, $t->usos);
    $r['chamadas'] = count($t->usos);
    return $r;
}

foreach ($fixtures as $fix) {
    foreach ($combos as [$tema, $tom]) {
        $p = payload($fix, $tema, $tom, $dirFix, $dirPay, $limite, $sufixo);
        foreach ($modelos as $modelo) {
            $base = str_replace('/', '_', $fix) . "-{$tema}-{$tom}-{$modelo}-{$esforco}{$sufixo}";
            $arqV = "{$dirRes}/{$base}-video.json";
            $arqC = "{$dirRes}/{$base}-cena.json";

            if (!is_file($arqV)) {
                if (($g = gastoAteAgora($dirRes)) > $teto - 0.4) { fwrite(STDERR, sprintf("PARANDO: gasto US$ %.3f perto do teto\n", $g)); exit(2); }
                $r = executar($modelo, $esforco, array_merge($p, ['modo' => 'video']));
                $r += ['fixture' => $fix, 'tema' => $tema, 'tom' => $tom, 'modelo' => $modelo, 'esforco' => $esforco, 'modo' => 'video', 'limite' => $limite];
                file_put_contents($arqV, json_encode($r, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
                printf("%-14s %-28s %-18s video ok=%d tent=%s %6.1fs US$ %.4f %s\n", $fix, "{$tema}+{$tom}", $modelo, $r['ok'], $r['tentativas'], $r['ms'] / 1000, $r['custo']['usd'], $r['erro'] ?? '');
            }
            $v = json_decode(file_get_contents($arqV), true);
            if (!is_file($arqC) && $v['ok']) {
                // Troca a cena de índice 2 (miolo do roteiro), como a pessoa faria na prévia.
                $r = executar($modelo, $esforco, array_merge($p, ['modo' => 'cena', 'roteiro' => $v['cenas'], 'indice' => 2]));
                $r += ['fixture' => $fix, 'tema' => $tema, 'tom' => $tom, 'modelo' => $modelo, 'esforco' => $esforco, 'modo' => 'cena', 'limite' => $limite, 'indice' => 2, 'cena_antiga' => $v['cenas'][2]];
                file_put_contents($arqC, json_encode($r, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
                printf("%-14s %-28s %-18s cena  ok=%d tent=%s %6.1fs US$ %.4f %s\n", $fix, "{$tema}+{$tom}", $modelo, $r['ok'], $r['tentativas'], $r['ms'] / 1000, $r['custo']['usd'], $r['erro'] ?? '');
            }
        }
    }
}
printf("Gasto total registrado: US$ %.4f\n", gastoAteAgora($dirRes));
