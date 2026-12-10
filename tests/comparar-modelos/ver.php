<?php
declare(strict_types=1);

// Mostra os roteiros salvos em resultados/ com as falas reais resolvidas a partir dos ids.
// Uso: php tests/comparar-modelos/ver.php [filtro-no-nome-do-arquivo] > roteiros.md

$filtro = $argv[1] ?? '';
$dir = __DIR__;

function falas(string $amostra): array
{
    $m = [];
    foreach (preg_split('/\R/', $amostra) as $l) if (preg_match('/^(m\d+) (.*)$/u', $l, $x)) $m[$x[1]] = $x[2];
    return $m;
}

function cenaMd(array $c, array $falas): string
{
    $s = "- **{$c['tipo']}**" . ($c['stat'] !== '' ? " `{$c['stat']}`" : '') . ($c['texto'] !== '' ? ": {$c['texto']}" : '') . "\n";
    foreach ($c['mensagens'] as $id) $s .= "    - {$id} " . ($falas[$id] ?? '(id inexistente)') . "\n";
    return $s;
}

foreach (glob($dir . '/resultados/*-video.json') as $f) {
    if ($filtro !== '' && !str_contains(basename($f), $filtro)) continue;
    $v = json_decode(file_get_contents($f), true);
    $pay = $dir . '/payloads/' . str_replace('/', '_', $v['fixture']) . "-{$v['tema']}-{$v['tom']}" . (($v['limite'] ?? 45000) === 45000 ? '' : "-am{$v['limite']}") . '.json';
    $falas = falas(json_decode(file_get_contents($pay), true)['amostra']);
    echo "### {$v['fixture']} · {$v['tema']}+{$v['tom']} · {$v['modelo']}\n";
    printf("ok=%d tentativas=%s %.1fs US$ %.4f %s\n\n", $v['ok'], $v['tentativas'], $v['ms'] / 1000, $v['custo']['usd'], $v['erro'] ?? '');
    foreach ($v['cenas'] ?? [] as $c) echo cenaMd($c, $falas);
    $fc = str_replace('-video.json', '-cena.json', $f);
    if (is_file($fc)) {
        $c = json_decode(file_get_contents($fc), true);
        printf("\nTroca da cena 3 (ok=%d, %.1fs, US$ %.4f %s):\n", $c['ok'], $c['ms'] / 1000, $c['custo']['usd'], $c['erro'] ?? '');
        foreach ($c['cenas'] ?? [] as $x) echo cenaMd($x, $falas);
    }
    echo "\n";
}
