<?php
declare(strict_types=1);

// Painel da bemvii: vendas, uso e custo da IA (tudo pago desde 11/12/2026), só leitura.
// Senha única: o hash fica em ADMIN_SENHA_HASH no .env (gerar com `php src/admin-senha.php`). Sem ele, o painel fica fechado.
require __DIR__ . '/../../src/bootstrap.php';
require __DIR__ . '/../../src/Conta.php';

header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');
header('Content-Type: text/html; charset=utf-8');

$https = ($_SERVER['HTTPS'] ?? '') === 'on' || str_starts_with(cfg('URL_BASE'), 'https://');
session_name('bemvii_admin');
session_set_cookie_params(['lifetime' => 0, 'path' => '/admin/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Strict']);
session_start();

$db = db();
Conta::prepararBanco($db);
$db->exec('CREATE TABLE IF NOT EXISTS admin_tentativas (ip_hash TEXT, ts TEXT)');
$db->exec('CREATE TABLE IF NOT EXISTS erros (id INTEGER PRIMARY KEY, ts TEXT, ip_hash TEXT, onde TEXT, msg TEXT, pilha TEXT, ua TEXT)');
$e = fn($t): string => htmlspecialchars((string) $t, ENT_QUOTES, 'UTF-8');
$hash = cfg('ADMIN_SENHA_HASH');
$erro = '';

// Sair
if (($_POST['acao'] ?? '') === 'sair' && hash_equals($_SESSION['csrf'] ?? '', (string) ($_POST['csrf'] ?? ''))) {
    $_SESSION = [];
    session_destroy();
    header('Location: ./');
    exit;
}

// Entrar
$_SESSION['csrf'] ??= bin2hex(random_bytes(16));
if (($_POST['acao'] ?? '') === 'entrar') {
    $ip = ipHash();
    $q = $db->prepare("SELECT COUNT(*) FROM admin_tentativas WHERE ip_hash = ? AND ts >= datetime('now', '-15 minutes')");
    $q->execute([$ip]);
    if ((int) $q->fetchColumn() >= 5) {
        $erro = 'Muitas tentativas. Espere 15 minutos.';
    } elseif (!hash_equals($_SESSION['csrf'], (string) ($_POST['csrf'] ?? ''))) {
        $erro = 'A página expirou. Tente de novo.';
    } elseif ($hash !== '' && password_verify((string) ($_POST['senha'] ?? ''), $hash)) {
        session_regenerate_id(true);
        $_SESSION['admin'] = time();
        $_SESSION['csrf'] = bin2hex(random_bytes(16));
        header('Location: ./');
        exit;
    } else {
        $db->prepare("INSERT INTO admin_tentativas (ip_hash, ts) VALUES (?, datetime('now'))")->execute([$ip]);
        error_log('bemvii admin: senha errada');
        $erro = 'Senha incorreta.';
    }
}
$logado = isset($_SESSION['admin']) && time() - (int) $_SESSION['admin'] < 8 * 3600;

$css = <<<CSS
*{box-sizing:border-box}body{margin:0;background:#fff7fb;color:#1a0f1c;font:15px/1.45 Nunito,system-ui,sans-serif}
.topo{background:#ff3d8b;border-bottom:2px solid #1a0f1c;padding:14px 18px;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.marca{font:800 26px 'Baloo 2',system-ui,sans-serif;color:#fff}.marca span{color:#ffd23f}
.topo nav{display:flex;gap:6px;flex-wrap:wrap;margin-left:auto}
.topo a,.topo button{font:inherit;font-weight:800;color:#1a0f1c;background:#fff;border:2px solid #1a0f1c;border-radius:999px;padding:5px 12px;text-decoration:none;cursor:pointer}
.topo a[aria-current]{background:#ffd23f}
main{max-width:1100px;margin:0 auto;padding:18px}
h2{font:800 22px 'Baloo 2',system-ui,sans-serif;margin:26px 0 10px}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px}
.card{background:#fff;border:2px solid #1a0f1c;border-radius:16px;padding:12px 14px}
.card b{display:block;font:800 26px 'Baloo 2',system-ui,sans-serif;line-height:1.1}
.card span{color:#5d4a5e;font-size:13px;font-weight:700}
.card.forte{background:#ffd23f}
.tabela{overflow-x:auto;background:#fff;border:2px solid #1a0f1c;border-radius:16px}
table{border-collapse:collapse;width:100%;font-size:14px}th,td{padding:8px 10px;text-align:right;white-space:nowrap;border-bottom:1px solid #f1d9e5}
th:first-child,td:first-child{text-align:left}th{background:#fff0f6;font-weight:800}tr:last-child td{border-bottom:0}
.st{font-weight:800;border-radius:999px;padding:1px 8px;font-size:12px;border:1.5px solid #1a0f1c}
.st-pago{background:#3ddc97}.st-pendente,.st-criando,.st-incerto{background:#ffd23f}.st-falhou,.st-cancelado{background:#eee}.st-estornado{background:#ff9ec7}
.entrar{max-width:340px;margin:12vh auto;background:#fff;border:2px solid #1a0f1c;border-radius:20px;padding:24px}
.entrar input{width:100%;font:inherit;padding:10px 12px;border:2px solid #1a0f1c;border-radius:12px;margin:8px 0 12px}
.entrar button{width:100%;font:inherit;font-weight:800;background:#ff3d8b;color:#fff;border:2px solid #1a0f1c;border-radius:999px;padding:11px}
.erro{color:#b00045;font-weight:800}.nota{color:#5d4a5e;font-size:13px}
CSS;

function pagina(string $titulo, string $css, string $corpo): never
{
    echo '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<meta name="robots" content="noindex,nofollow"><title>' . htmlspecialchars($titulo) . '</title>'
        . '<link rel="stylesheet" href="/assets/css/fontes.css?v=dev"><style>' . $css . '</style></head><body>' . $corpo . '</body></html>';
    exit;
}

if (!$logado) {
    $corpo = '<form class="entrar" method="post"><div class="marca" style="color:#ff3d8b">bem<span style="color:#1a0f1c">vii</span> · painel</div>'
        . ($hash === '' ? '<p class="erro">Painel fechado: falta ADMIN_SENHA_HASH no .env.</p>' : '')
        . '<label>Senha<input type="password" name="senha" autocomplete="current-password" required autofocus></label>'
        . '<input type="hidden" name="acao" value="entrar"><input type="hidden" name="csrf" value="' . $e($_SESSION['csrf']) . '">'
        . ($erro ? '<p class="erro">' . $e($erro) . '</p>' : '')
        . '<button>Entrar</button></form>';
    pagina('Painel bemvii', $css, $corpo);
}

// ---------- dados ----------
// O banco guarda em UTC; o painel mostra no horário de Brasília.
$periodos = ['hoje' => 'Hoje', '7' => '7 dias', '30' => '30 dias', 'tudo' => 'Tudo'];
$per = array_key_exists($_GET['p'] ?? '', $periodos) ? $_GET['p'] : '7';
$desde = match ($per) {
    'hoje' => "datetime(date('now', '-3 hours'), '+3 hours')",
    '7' => "datetime('now', '-7 days')",
    '30' => "datetime('now', '-30 days')",
    default => "'2000-01-01'",
};
$um = function (string $sql) use ($db) { return $db->query($sql)->fetchColumn(); };
$todos = fn(string $sql): array => $db->query($sql)->fetchAll(PDO::FETCH_ASSOC);
$reais = fn($v): string => 'R$ ' . number_format((float) $v, 2, ',', '.');
$num = fn($v): string => number_format((float) $v, 0, ',', '.');

$fat = (float) $um("SELECT COALESCE(SUM(valor),0) FROM pedidos WHERE status = 'pago' AND pago_em >= {$desde}");
$pagos = (int) $um("SELECT COUNT(*) FROM pedidos WHERE status = 'pago' AND pago_em >= {$desde}");
$credVend = (int) $um("SELECT COALESCE(SUM(creditos),0) FROM pedidos WHERE status = 'pago' AND pago_em >= {$desde}");
$credUsados = (int) $um("SELECT COUNT(*) FROM creditos WHERE motivo = 'video' AND delta < 0 AND ts >= {$desde}");

// Modelo atual (desde 11/12/2026): a prévia grátis é montada no aparelho, sem IA e sem passar pelo servidor.
// Toda geração com IA é paga: 'video' (gratis = 0) gasta 1 crédito; 'cena' (trocas) e 'extra' (cenas extras) vêm com o vídeo pago.
// Linhas 'video' com gratis = 1 (prévia grátis com IA) ou gratis nulo (antes dos créditos) são só histórico e ficam fora das métricas.
$PAGA = "(modo IN ('cena','extra') OR (modo = 'video' AND gratis = 0))";
$HIST = "(modo = 'video' AND COALESCE(gratis, 1) = 1)";
$videosPagos = (int) $um("SELECT COUNT(*) FROM geracoes WHERE modo = 'video' AND gratis = 0 AND ok = 1 AND ts >= {$desde}");
$trocas = (int) $um("SELECT COUNT(*) FROM geracoes WHERE modo = 'cena' AND ok = 1 AND ts >= {$desde}");
$extras = (int) $um("SELECT COUNT(*) FROM geracoes WHERE modo = 'extra' AND ok = 1 AND ts >= {$desde}");
$falhas = (int) $um("SELECT COUNT(*) FROM geracoes WHERE {$PAGA} AND ok = 0 AND ts >= {$desde}");
$tentativas = (int) $um("SELECT COUNT(*) FROM geracoes WHERE {$PAGA} AND ok IS NOT NULL AND ts >= {$desde}");
$custo = (float) $um("SELECT COALESCE(SUM(custo_usd),0) FROM geracoes WHERE {$PAGA} AND ts >= {$desde}");
$hist = $db->query("SELECT COUNT(*) n, COALESCE(SUM(custo_usd),0) c FROM geracoes WHERE {$HIST} AND ts >= {$desde}")->fetch(PDO::FETCH_ASSOC);
$pendentes = (int) $um("SELECT COUNT(*) FROM pedidos WHERE status IN ('pendente','criando','incerto') AND ts >= {$desde}");
$criados = (int) $um("SELECT COUNT(*) FROM pedidos WHERE asaas_id IS NOT NULL AND ts >= {$desde}");
$errosNav = (int) $um("SELECT COUNT(*) FROM erros WHERE ts >= {$desde}");
$pct = fn(int $a, int $b): string => $b ? number_format(100 * $a / $b, 1, ',', '.') . '%' : '—';
$usd = fn($v): string => 'US$ ' . number_format((float) $v, 2, ',', '.');

$cards = [
    ['Faturamento', $reais($fat), true], ['Pedidos pagos', $num($pagos), true],
    ['Ticket médio', $pagos ? $reais($fat / $pagos) : '—', false], ['Pix/cartão → pago', $pct($pagos, $criados), false],
    ['Esperando pagamento', $num($pendentes), false],
    ['Vídeos pagos gerados', $num($videosPagos), true], ['Trocas de cena', $num($trocas), false],
    ['Cenas extras', $num($extras), false], ['Falhas da IA', $num($falhas) . ($tentativas ? ' (' . $pct($falhas, $tentativas) . ')' : ''), false],
    ['Créditos vendidos', $num($credVend), false], ['Créditos usados', $num($credUsados), false],
    ['Usados / vendidos', $pct($credUsados, $credVend), false],
    ['Custo da IA', $usd($custo), false], ['Custo IA por vídeo pago', $videosPagos ? $usd($custo / $videosPagos) : '—', true],
    ['Erros no navegador', $num($errosNav), false],
];

$dias = $todos("WITH d(dia) AS (SELECT date('now','-3 hours') UNION ALL SELECT date(dia,'-1 day') FROM d LIMIT 14)
    SELECT d.dia,
      (SELECT COUNT(*) FROM geracoes WHERE modo='video' AND gratis=0 AND ok=1 AND date(ts,'-3 hours')=d.dia) videos,
      (SELECT COUNT(*) FROM geracoes WHERE modo='cena' AND ok=1 AND date(ts,'-3 hours')=d.dia) trocas,
      (SELECT COUNT(*) FROM geracoes WHERE modo='extra' AND ok=1 AND date(ts,'-3 hours')=d.dia) extras,
      (SELECT COUNT(*) FROM geracoes WHERE {$PAGA} AND ok=0 AND date(ts,'-3 hours')=d.dia) falhas,
      (SELECT COUNT(*) FROM pedidos WHERE status='pago' AND date(pago_em,'-3 hours')=d.dia) pagos,
      (SELECT COALESCE(SUM(valor),0) FROM pedidos WHERE status='pago' AND date(pago_em,'-3 hours')=d.dia) fat,
      (SELECT COALESCE(SUM(creditos),0) FROM pedidos WHERE status='pago' AND date(pago_em,'-3 hours')=d.dia) cvend,
      (SELECT COUNT(*) FROM creditos WHERE motivo='video' AND delta<0 AND date(ts,'-3 hours')=d.dia) cusad,
      (SELECT COALESCE(SUM(custo_usd),0) FROM geracoes WHERE {$PAGA} AND date(ts,'-3 hours')=d.dia) custo
    FROM d");
$pacotes = $todos("SELECT creditos, metodo, COUNT(*) n, SUM(valor) total FROM pedidos WHERE status = 'pago' AND pago_em >= {$desde} GROUP BY creditos, metodo ORDER BY creditos, metodo");
$temas = $todos("SELECT tema, tom, COUNT(*) n FROM geracoes WHERE modo = 'video' AND gratis = 0 AND ok = 1 AND ts >= {$desde} GROUP BY tema, tom ORDER BY n DESC LIMIT 12");
$ultimos = $todos("SELECT datetime(p.ts,'-3 hours') ts, c.email, p.creditos, p.metodo, p.status, p.valor FROM pedidos p LEFT JOIN contas c ON c.id = p.conta_id ORDER BY p.id DESC LIMIT 20");

// ---------- página ----------
$tab = function (array $cab, array $linhas): string {
    $h = '<div class="tabela"><table><tr>' . implode('', array_map(fn($c) => '<th>' . htmlspecialchars($c) . '</th>', $cab)) . '</tr>';
    foreach ($linhas as $l) $h .= '<tr>' . implode('', array_map(fn($c) => '<td>' . $c . '</td>', $l)) . '</tr>';
    return $h . ($linhas ? '' : '<tr><td colspan="' . count($cab) . '">Nada ainda.</td></tr>') . '</table></div>';
};
$nav = '';
foreach ($periodos as $k => $rot) $nav .= '<a href="?p=' . $k . '"' . ($k === $per ? ' aria-current="page"' : '') . '>' . $rot . '</a>';
if (is_file(__DIR__ . '/convites.php')) $nav .= '<a href="convites.php">Convites</a>';
$corpo = '<header class="topo"><div class="marca">bem<span>vii</span> · painel</div><nav>' . $nav
    . '<form method="post" style="margin:0"><input type="hidden" name="acao" value="sair"><input type="hidden" name="csrf" value="' . $e($_SESSION['csrf']) . '"><button>Sair</button></form></nav></header><main>';
$corpo .= '<h2>' . $e($periodos[$per]) . '</h2><div class="cards">';
foreach ($cards as [$r, $v, $forte]) $corpo .= '<div class="card' . ($forte ? ' forte' : '') . '"><b>' . $e($v) . '</b><span>' . $e($r) . '</span></div>';
$corpo .= '</div><p class="nota">Desde 11/12/2026 a prévia grátis é montada no aparelho, sem IA, e não passa pelo servidor: '
    . 'a conversão prévia → compra só aparece no GA4 (evento <code>teaser_view</code> até a compra). '
    . 'Custo da IA soma vídeos pagos, trocas, cenas extras e falhas; o custo por vídeo pago divide esse total pelos vídeos pagos gerados.'
    . ((int) $hist['n'] ? ' Fora das contas: ' . $num($hist['n']) . ' geração(ões) do modelo antigo (prévia grátis com IA), ' . $usd($hist['c']) . '.' : '')
    . '</p>';

$corpo .= '<h2>Últimos 14 dias</h2>' . $tab(['Dia', 'Vídeos pagos', 'Trocas', 'Extras', 'Falhas IA', 'Pedidos pagos', 'Faturamento', 'Créditos vend. / usados', 'Custo IA', 'IA por vídeo'],
    array_map(fn($d) => [date('d/m', strtotime($d['dia'])) . ' ' . ['dom','seg','ter','qua','qui','sex','sáb'][(int) date('w', strtotime($d['dia']))],
        $num($d['videos']), $num($d['trocas']), $num($d['extras']), $num($d['falhas']), $num($d['pagos']), $reais($d['fat']),
        $num($d['cvend']) . ' / ' . $num($d['cusad']), $usd($d['custo']), $d['videos'] ? $usd($d['custo'] / $d['videos']) : '—'], $dias));
$corpo .= '<h2>Pacotes vendidos</h2>' . $tab(['Pacote', 'Método', 'Vendas', 'Total'],
    array_map(fn($p) => [$e($p['creditos'] . ($p['creditos'] == 1 ? ' vídeo' : ' vídeos')), $e($p['metodo'] === 'cartao' ? 'Cartão' : 'Pix'), $num($p['n']), $reais($p['total'])], $pacotes));
$corpo .= '<h2>Temas e tons mais usados</h2>' . $tab(['Tema', 'Tom', 'Vídeos'], array_map(fn($t) => [$e($t['tema']), $e($t['tom']), $num($t['n'])], $temas));
$corpo .= '<h2>Últimos pedidos</h2>' . $tab(['Quando', 'E-mail', 'Pacote', 'Método', 'Situação', 'Valor'],
    array_map(fn($p) => [$e(date('d/m H:i', strtotime($p['ts']))), $e(Conta::mascarar($p['email']) ?? '—'), $e($p['creditos']), $e($p['metodo'] === 'cartao' ? 'Cartão' : 'Pix'),
        '<span class="st st-' . $e($p['status']) . '">' . $e($p['status']) . '</span>', $reais($p['valor'])], $ultimos));
$corpo .= '<p class="nota">Horários de Brasília. E-mails aparecem mascarados de propósito.</p></main>';
pagina('Painel bemvii', $css, $corpo);
