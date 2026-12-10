<?php
declare(strict_types=1);

// Resume resultados/ por modelo e esforço. Uso: php tests/comparar-modelos/analisar.php
require __DIR__ . '/../../src/bootstrap.php';

const SISTEMA_TOKENS = 1550; // prompt de sistema: em produção fica quente no cache, entre usuários

// Custo de um vídeo "a frio" (a conversa da pessoa ainda não está no cache), mesmo que a execução
// tenha aproveitado cache de uma rodada anterior com a mesma amostra. Para várias chamadas
// (2ª tentativa), a 1ª é a frio e as seguintes leem o cache.
function custoFrio(array $r): float
{
    [$pIn, $pOut, $pCache] = precoModelo($r['modelo']);
    $c = $r['custo'];
    $total = $c['in'] + $c['cache'] + $c['criacao'];
    $n = max(1, $r['chamadas']);
    $porChamada = $total / $n; // aproximação: a 2ª chamada também tem a resposta anterior, ignorado
    $primeira = ($porChamada - SISTEMA_TOKENS) * $pIn * 1.25 + SISTEMA_TOKENS * $pCache;
    $resto = ($total - $porChamada) * $pCache;
    return ($primeira + $resto + $c['out'] * $pOut) / 1e6;
}

$g = [];
foreach (glob(__DIR__ . '/resultados/*.json') as $f) {
    $r = json_decode(file_get_contents($f), true);
    $k = "{$r['modelo']} / {$r['esforco']}" . (($r['limite'] ?? 45000) === 45000 ? '' : " / amostra {$r['limite']}");
    $g[$k][$r['modo']][] = $r;
}
ksort($g);

$usd = fn($x) => 'US$ ' . number_format($x, 4, ',', '.');
$med = fn($a) => $a ? array_sum($a) / count($a) : 0;
echo "| modelo / esforço | vídeos | custo vídeo a frio | custo vídeo medido | custo troca | tokens saída vídeo | tempo vídeo | tempo troca | 2ª tentativa | falhas |\n";
echo "|---|---|---|---|---|---|---|---|---|---|\n";
foreach ($g as $k => $m) {
    $v = $m['video'] ?? [];
    $c = $m['cena'] ?? [];
    $todos = array_merge($v, $c);
    printf("| %s | %d | %s | %s | %s | %d | %.1f s | %.1f s | %d de %d | %d de %d |\n", $k, count($v),
        $usd($med(array_map('custoFrio', $v))),
        $usd($med(array_map(fn($r) => $r['custo']['usd'], $v))),
        $usd($med(array_map(fn($r) => $r['custo']['usd'], $c))),
        $med(array_map(fn($r) => $r['custo']['out'], $v)),
        $med(array_map(fn($r) => $r['ms'], $v)) / 1000,
        $med(array_map(fn($r) => $r['ms'], $c)) / 1000,
        count(array_filter($todos, fn($r) => ($r['tentativas'] ?? 1) > 1)), count($todos),
        count(array_filter($todos, fn($r) => !$r['ok'])), count($todos));
    $frio = $med(array_map('custoFrio', $v));
    $troca = $med(array_map(fn($r) => $r['custo']['usd'], $c));
    $porPrevia = $frio + 3 * $troca;
    fprintf(STDERR, "%s: prévia (1 vídeo + 3 trocas) %s, por venda (10 prévias) %s\n", $k, $usd($porPrevia), $usd($porPrevia * 10));
}
$gasto = 0;
foreach (array_merge(glob(__DIR__ . '/resultados/*.json'), glob(__DIR__ . '/descartados/*.json')) as $f) $gasto += json_decode(file_get_contents($f), true)['custo']['usd'];
fprintf(STDERR, "Gasto registrado no experimento: %s\n", $usd($gasto));
