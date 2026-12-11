<?php
declare(strict_types=1);

require __DIR__ . '/../../src/bootstrap.php';
require __DIR__ . '/../../src/Roteiro.php';
require __DIR__ . '/../../src/Conta.php';
require __DIR__ . '/../../src/Robo.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') responderJson(['erro' => 'método'], 405);

$p = json_decode(file_get_contents('php://input') ?: '', true);
if (!is_array($p)) responderJson(['erro' => 'pedido inválido'], 400);

// video: roteiro novo (gasta 1 crédito). cena: troca a cena "indice". extra: cena nova na posição "indice".
$p['modo'] = in_array($p['modo'] ?? '', ['cena', 'extra'], true) ? $p['modo'] : 'video';
$p['duracao'] = (int) ($p['duracao'] ?? 20) === 30 ? 30 : 20;
$p['numCenas'] = $p['duracao'] === 30 ? 8 : 6;
$p['amostra'] = (string) ($p['amostra'] ?? '');
$p['stats'] = mb_substr((string) ($p['stats'] ?? ''), 0, 3000);
// Só valores conhecidos: o que vem do navegador não vai cru para o prompt nem para o banco.
$p['tema'] = in_array($p['tema'] ?? '', ['amor', 'retrospectiva', 'memes', 'amizade'], true) ? $p['tema'] : 'retrospectiva';
$p['tom'] = in_array($p['tom'] ?? '', array_keys(Roteiro::TONS), true) ? $p['tom'] : 'emocionante';
$p['direcionamento'] = mb_substr((string) ($p['direcionamento'] ?? ''), 0, 600);
$p['indice'] = (int) ($p['indice'] ?? -1);
$sessao = substr(preg_replace('/[^a-z0-9]/i', '', (string) ($p['sessao'] ?? '')), 0, 32);
$dispositivo = substr(preg_replace('/[^a-z0-9]/i', '', (string) ($p['dispositivo'] ?? '')), 0, 32);
$videoId = (int) ($p['video_id'] ?? 0);
// Chave do pedido de vídeo, criada no aparelho: se a resposta se perder (conexão caiu), o mesmo pedido
// repetido refaz o vídeo sem cobrar outro crédito.
$chave = substr(preg_replace('/[^a-z0-9]/i', '', (string) ($p['chave'] ?? '')), 0, 32);

// Cards de números que a pessoa já viu na prévia grátis: entram iguais no vídeo pago.
// Só tipo e número conhecidos, e sobra lugar para abertura, encerramento e 2 conversas.
$fixas = [];
if ($p['modo'] === 'video' && is_array($p['fixas'] ?? null)) {
    foreach (array_slice(array_values($p['fixas']), 0, 3) as $f) {
        $tipo = is_array($f) ? (string) ($f['tipo'] ?? '') : '';
        $stat = is_array($f) ? (string) ($f['stat'] ?? '') : '';
        $ok = ($tipo === 'ranking' && $stat === 'quem_mais_falou') || ($tipo === 'emojis' && $stat === 'emojis_top')
            || ($tipo === 'numero' && in_array($stat, Roteiro::STATS, true) && !in_array($stat, ['', 'quem_mais_falou', 'emojis_top'], true));
        if ($ok) $fixas[] = ['tipo' => $tipo, 'texto' => '', 'mensagens' => [], 'stat' => $stat];
    }
}
$p['fixas'] = array_slice($fixas, 0, $p['numCenas'] - 4);

// O teto da amostra também é o teto de custo.
if (mb_strlen($p['amostra']) > 50000 || mb_strlen($p['amostra']) < 200) responderJson(['erro' => 'amostra fora do tamanho'], 400);
if (strlen($dispositivo) < 16) responderJson(['erro' => 'dispositivo'], 400);
if ($p['modo'] !== 'video') {
    // O roteiro atual volta do navegador: refaz cena por cena só com os campos e tamanhos conhecidos.
    // Com as cenas extras, ele pode ter até CENAS_EXTRAS cenas a mais que o número da duração.
    $bruto = is_array($p['roteiro'] ?? null) ? array_values($p['roteiro']) : [];
    $n = count($bruto);
    $indiceOk = $p['modo'] === 'cena' ? isset($bruto[$p['indice']]) : $p['indice'] >= 1 && $p['indice'] <= $n - 1;
    if ($n < $p['numCenas'] || $n > $p['numCenas'] + Conta::cenasExtras() || !$indiceOk) responderJson(['erro' => 'cena inválida'], 400);
    $p['roteiro'] = [];
    foreach ($bruto as $c) {
        if (!is_array($c) || !in_array($c['tipo'] ?? '', Roteiro::TIPOS, true)) responderJson(['erro' => 'cena inválida'], 400);
        $ms = array_values(array_filter(array_map('strval', array_filter((array) ($c['mensagens'] ?? []), 'is_scalar')), fn($m) => preg_match('/^m?\d{1,7}$/', $m) === 1));
        $p['roteiro'][] = [
            'tipo' => $c['tipo'],
            'texto' => mb_substr(is_string($c['texto'] ?? null) ? $c['texto'] : '', 0, 120),
            'mensagens' => array_slice($ms, 0, 4),
            'stat' => in_array($c['stat'] ?? '', Roteiro::STATS, true) ? $c['stat'] : '',
        ];
    }
}

$db = db();
Conta::prepararBanco($db);
$conta = new Conta($db, $dispositivo);
$ip = ipHash();
$pagarComCredito = false;
$refazer = 0; // vídeo pago anterior do mesmo pedido, que não chegou ao aparelho
set_time_limit(150); // a IA pode levar mais que os 30 s padrão da hospedagem

// Sem anti-robô aqui: todo vídeo com IA gasta crédito pago (a compra é que passa pelo anti-robô),
// e trocas e cenas extras exigem um vídeo pago do mesmo aparelho.

// Daqui até a reserva, um pedido por vez: conferir a regra e reservar a vaga acontecem juntos.
Conta::vez($db);
$sair = function (array $dados, int $status) use ($db): never {
    Conta::soltar($db, false);
    responderJson($dados, $status);
};

// Freios de custo. Contam todas as tentativas, inclusive as que falharam (elas também gastam IA).
$conta1 = fn(string $sql, array $v): int => (int) (function () use ($db, $sql, $v) { $q = $db->prepare($sql); $q->execute($v); return $q->fetchColumn(); })();
if ($conta1("SELECT COUNT(*) FROM geracoes WHERE ts >= datetime('now', '-1 day')", []) >= (int) cfg('LIMITE_GERACOES_DIA', '2000')) {
    error_log('benvii: LIMITE_GERACOES_DIA atingido');
    $sair(['erro' => 'limite', 'mensagem' => 'Muita gente fazendo vídeo agora. Tente de novo mais tarde.'], 503);
}
// Um vídeo pago usa até 8 pedidos (o roteiro, 5 trocas e 2 cenas extras): o teto deixa fazer alguns por hora.
if ($conta1("SELECT COUNT(*) FROM geracoes WHERE dispositivo = ? AND ts >= datetime('now', '-1 hour')", [$dispositivo]) >= (int) cfg('TENTATIVAS_HORA', '40')
    || $conta1("SELECT COUNT(*) FROM geracoes WHERE ip_hash = ? AND ts >= datetime('now', '-1 hour')", [$ip]) >= (int) cfg('TENTATIVAS_HORA', '40') * 4) {
    $sair(['erro' => 'limite', 'mensagem' => 'Muitas tentativas em pouco tempo. Espere alguns minutos.'], 429);
}

if ($p['modo'] === 'video') {
    $conta->devolverPresos();
    if (strlen($chave) >= 16) {
        $q = $db->prepare("SELECT id, ok, ts >= datetime('now', '-3 minutes') AS recente FROM geracoes
            WHERE modo = 'video' AND dispositivo = ? AND chave = ? AND ts >= datetime('now', '-1 day') ORDER BY id");
        $q->execute([$dispositivo, $chave]);
        $prontos = [];
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $g) {
            if ($g['ok'] === null && $g['recente']) {
                $sair(['erro' => 'andamento', 'mensagem' => 'Seu vídeo ainda está sendo escrito. Espere um instante e toque de novo.'], 409);
            }
            if ((int) $g['ok'] === 1) $prontos[] = (int) $g['id'];
        }
        // Só uma vez por pedido: o vídeo já pago é refeito e o crédito passa para o novo.
        if (count($prontos) === 1 && $conta->videoPago($prontos[0])) $refazer = $prontos[0];
    }
}
if ($p['modo'] === 'video' && !$refazer) {
    if ($conta->saldo() < 1) {
        $sair(['erro' => 'sem_credito', 'mensagem' => 'Cada vídeo usa 1 crédito, com ' . Conta::trocasPorVideo() . ' trocas de cena e até ' . Conta::cenasExtras() . ' cenas extras.'] + $conta->estado(), 402);
    }
    $pagarComCredito = true;
} elseif ($p['modo'] !== 'video') {
    if (!$conta->videoEhMeu($videoId)) $sair(['erro' => 'video', 'mensagem' => 'Não encontramos esse vídeo.'], 404);
    if (!$conta->videoPago($videoId)) {
        $sair(['erro' => 'trocas', 'mensagem' => 'Libere o vídeo com 1 crédito para trocar e adicionar cenas.'] + $conta->estado($videoId), 402);
    }
    if ($p['modo'] === 'cena' && $conta->trocasUsadas($videoId) >= $conta->limiteTrocas($videoId)) {
        $sair(['erro' => 'trocas', 'mensagem' => 'Você já usou as ' . Conta::trocasPorVideo() . ' trocas deste vídeo.'] + $conta->estado($videoId), 402);
    }
    if ($p['modo'] === 'extra' && $conta->extrasUsadas($videoId) >= $conta->limiteExtras($videoId)) {
        $sair(['erro' => 'extras', 'mensagem' => 'Você já adicionou as ' . Conta::cenasExtras() . ' cenas extras deste vídeo.'] + $conta->estado($videoId), 402);
    }
}

$modelo = cfg('CLAUDE_MODEL', 'claude-opus-5-5');

// Reserva: a linha nasce com ok vazio e já conta para os limites; o crédito do vídeo novo sai agora e volta se a geração falhar.
$db->prepare("INSERT INTO geracoes (ts, sessao, ip_hash, modo, modelo, tema, tom, cenas, chars_amostra, dispositivo, video_id, gratis, chave)
    VALUES (datetime('now'), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    ->execute([$sessao, $ip, $p['modo'], $modelo, $p['tema'], $p['tom'], $p['numCenas'], mb_strlen($p['amostra']), $dispositivo,
        $p['modo'] === 'video' ? null : $videoId, $p['modo'] === 'video' ? 0 : null, $p['modo'] === 'video' && $chave !== '' ? $chave : null]);
$id = (int) $db->lastInsertId();
if ($p['modo'] === 'video') {
    $db->prepare('UPDATE geracoes SET video_id = id WHERE id = ?')->execute([$id]);
    if ($refazer) $conta->moverCredito($refazer, $id);
    elseif ($pagarComCredito) $conta->gastarNoVideo($id);
}
Conta::soltar($db, true);

$inicio = microtime(true);
$registro = ['ok' => 0, 'erro' => null, 'uso' => ['in' => 0, 'out' => 0, 'cache' => 0, 'criacao' => 0], 'tentativas' => 0];

try {
    $roteiro = new Roteiro(new Anthropic\Client(apiKey: cfg('ANTHROPIC_API_KEY'), baseUrl: 'https://api.anthropic.com'), $modelo, cfg('CLAUDE_EFFORT', 'low'));
    $r = $roteiro->gerar($p);
    $registro = ['ok' => 1, 'erro' => null, 'uso' => $r['uso'], 'tentativas' => $r['tentativas']];
} catch (RoteiroFalhou $e) {
    // Falhou depois de gastar IA: o custo entra na linha do mesmo jeito.
    $registro = ['ok' => 0, 'erro' => mb_substr($e->getMessage(), 0, 300), 'uso' => $e->uso, 'tentativas' => $e->tentativas];
} catch (Throwable $e) {
    $registro['erro'] = mb_substr($e->getMessage(), 0, 300);
}

[$pIn, $pOut, $pCache] = precoModelo($modelo);
$u = $registro['uso'];
// inputTokens já vem sem o cache; gravar no cache custa 1,25x a entrada.
$custo = ($u['in'] * $pIn + $u['criacao'] * $pIn * 1.25 + $u['cache'] * $pCache + $u['out'] * $pOut) / 1e6;
$ms = (int) ((microtime(true) - $inicio) * 1000);

$db->prepare('UPDATE geracoes SET tokens_in = ?, tokens_out = ?, tokens_cache = ?, custo_usd = ?, ms = ?, tentativas = ?, ok = ?, erro = ? WHERE id = ?')
    ->execute([$u['in'] + $u['criacao'] + $u['cache'], $u['out'], $u['cache'], $custo, $ms, $registro['tentativas'], $registro['ok'], $registro['erro'], $id]);

if (!$registro['ok']) {
    if ($refazer) $conta->moverCredito($id, $refazer); // o crédito volta para o vídeo anterior: dá para tentar de novo
    elseif ($pagarComCredito) $conta->devolverDoVideo($id);
    responderJson(['erro' => 'falha', 'mensagem' => 'Não conseguimos montar o roteiro agora. Tente de novo.'], 502);
}

if ($p['modo'] === 'video') responderJson(['cenas' => $r['cenas'], 'video_id' => $id, 'ms' => $ms] + $conta->estado($id));
responderJson(['cenas' => $r['cenas'], 'ms' => $ms] + $conta->estado($videoId));
