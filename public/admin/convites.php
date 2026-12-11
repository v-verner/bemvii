<?php
declare(strict_types=1);

// Convites de clientes de teste: cada um é um link de uso único que dá créditos de presente.
// O WhatsApp ou e-mail digitado aqui só monta o botão de envio nesta tela: não fica gravado no servidor.
// Quem envia é o dono, do próprio WhatsApp ou e-mail. Usa o mesmo login do painel (index.php).
require __DIR__ . '/../../src/bootstrap.php';
require __DIR__ . '/../../src/Conta.php';
require __DIR__ . '/../../src/Email.php'; // urlBase()

header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');
header('Content-Type: text/html; charset=utf-8');

$https = ($_SERVER['HTTPS'] ?? '') === 'on' || str_starts_with(cfg('URL_BASE'), 'https://');
session_name('bemvii_admin');
session_set_cookie_params(['lifetime' => 0, 'path' => '/admin/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Strict']);
session_start();
if (!isset($_SESSION['admin']) || time() - (int) $_SESSION['admin'] >= 8 * 3600) {
    header('Location: ./');
    exit;
}
$_SESSION['csrf'] ??= bin2hex(random_bytes(16));

$db = db();
Conta::prepararBanco($db);
$e = fn($t): string => htmlspecialchars((string) $t, ENT_QUOTES, 'UTF-8');
$quando = fn(?string $ts): string => $ts ? (new DateTime($ts, new DateTimeZone('UTC')))->setTimezone(new DateTimeZone('America/Sao_Paulo'))->format('d/m H:i') : ''; // banco em UTC, tela em Brasília

const MENSAGEM_PADRAO = "Oi, {nome}! Tô lançando o bemvii: ele transforma a conversa de vocês no WhatsApp num vídeo curtinho pro Story. Separei {creditos} vídeos de presente pra você testar e me contar o que achou 💛\n\nAbre este link no celular onde você usa o WhatsApp: {link}";

$criados = [];
$aviso = '';
$post = $_SERVER['REQUEST_METHOD'] === 'POST';
if ($post && !hash_equals($_SESSION['csrf'], (string) ($_POST['csrf'] ?? ''))) {
    $aviso = 'A página expirou. Tente de novo.';
} elseif ($post && ($_POST['acao'] ?? '') === 'cancelar') {
    $db->prepare('UPDATE convites SET cancelado = 1 WHERE id = ? AND usado_em IS NULL')->execute([(int) ($_POST['id'] ?? 0)]);
    $aviso = 'Convite cancelado: o link deixou de valer.';
} elseif ($post && ($_POST['acao'] ?? '') === 'criar') {
    $creditos = max(1, min(10, (int) ($_POST['creditos'] ?? 2)));
    $dias = max(1, min(90, (int) ($_POST['dias'] ?? 30)));
    $modelo = trim((string) ($_POST['mensagem'] ?? '')) ?: MENSAGEM_PADRAO;
    $linhas = array_filter(array_map('trim', preg_split('/\R/', (string) ($_POST['lista'] ?? ''))));
    foreach (array_slice($linhas, 0, 100) as $linha) {
        // "Nome, contato" ou "Nome contato" ou só o contato.
        $contato = '';
        if (preg_match('/[\w.+-]+@[\w-]+\.[\w.-]+/u', $linha, $m)) $contato = $m[0];
        elseif (preg_match('/\+?\d[\d\s().-]{7,}\d/', $linha, $m)) $contato = $m[0];
        $nome = trim(str_replace($contato, '', $linha), " \t,;:-–");
        $nome = mb_substr($nome !== '' ? $nome : ($contato !== '' ? 'Convidado' : $linha), 0, 60);
        $token = bin2hex(random_bytes(16));
        $db->prepare("INSERT INTO convites (ts, token_hash, nome, creditos, expira) VALUES (datetime('now'), ?, ?, ?, datetime('now', ?))")
            ->execute([hash('sha256', $token), $nome, $creditos, "+{$dias} days"]);
        $link = urlBase() . '/?convite=' . $token;
        $primeiro = explode(' ', $nome)[0];
        $texto = strtr($modelo, ['{nome}' => $primeiro, '{link}' => $link, '{creditos}' => (string) $creditos]);
        $envio = '';
        if (str_contains($contato, '@')) {
            $envio = 'mailto:' . rawurlencode($contato) . '?subject=' . rawurlencode('Um presente do bemvii') . '&body=' . rawurlencode($texto);
        } elseif ($contato !== '') {
            $num = preg_replace('/\D/', '', $contato);
            if (strlen($num) <= 11) $num = '55' . $num; // número brasileiro sem o código do país
            $envio = 'https://wa.me/' . $num . '?text=' . rawurlencode($texto);
        }
        $criados[] = ['nome' => $nome, 'link' => $link, 'texto' => $texto, 'envio' => $envio, 'email' => str_contains($contato, '@')];
    }
    $aviso = $criados ? count($criados) . ' ' . (count($criados) === 1 ? 'convite criado' : 'convites criados') . '. Os links só aparecem agora: envie antes de sair desta tela.' : 'Escreva pelo menos um nome.';
}

// Lista: o que cada convidado fez com o presente (vídeos gerados pelo aparelho que resgatou).
$lista = $db->query("SELECT c.*,
    (SELECT COUNT(*) FROM geracoes g WHERE g.dispositivo = c.dispositivo AND g.modo = 'video' AND g.ok = 1 AND g.ts >= c.usado_em) videos,
    (SELECT COUNT(*) FROM pedidos p WHERE p.dispositivo = c.dispositivo AND p.status = 'pago') compras
    FROM convites c ORDER BY c.id DESC LIMIT 300")->fetchAll(PDO::FETCH_ASSOC);
$tot = ['criados' => 0, 'usados' => 0, 'geraram' => 0, 'compraram' => 0];
foreach ($lista as $c) {
    if ($c['cancelado']) continue;
    $tot['criados']++;
    if ($c['usado_em']) $tot['usados']++;
    if ($c['videos'] > 0) $tot['geraram']++;
    if ($c['compras'] > 0) $tot['compraram']++;
}
?><!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Convites · Painel bemvii</title>
<link rel="stylesheet" href="/assets/css/fontes.css?v=dev">
<style>
*{box-sizing:border-box}body{margin:0;background:#fff7fb;color:#1a0f1c;font:15px/1.45 Nunito,system-ui,sans-serif}
.topo{background:#ff3d8b;border-bottom:2px solid #1a0f1c;padding:14px 18px;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.marca{font:800 26px 'Baloo 2',system-ui,sans-serif;color:#fff}.marca span{color:#ffd23f}
.topo nav{display:flex;gap:6px;flex-wrap:wrap;margin-left:auto}
.topo a{font-weight:800;color:#1a0f1c;background:#fff;border:2px solid #1a0f1c;border-radius:999px;padding:5px 12px;text-decoration:none}
main{max-width:1100px;margin:0 auto;padding:18px}
h2{font:800 22px 'Baloo 2',system-ui,sans-serif;margin:26px 0 10px}
.caixa{background:#fff;border:2px solid #1a0f1c;border-radius:16px;padding:14px 16px}
textarea,input{font:inherit;width:100%;padding:10px 12px;border:2px solid #1a0f1c;border-radius:12px}
textarea{min-height:120px}label{display:block;font-weight:800;margin:10px 0 4px}
.linha{display:flex;gap:12px;flex-wrap:wrap}.linha>div{flex:1;min-width:140px}
.bt{display:inline-block;font:inherit;font-weight:800;background:#ff3d8b;color:#fff;border:2px solid #1a0f1c;border-radius:999px;padding:9px 16px;text-decoration:none;cursor:pointer}
.bt.claro{background:#fff;color:#1a0f1c}.bt.zap{background:#25d366;color:#1a0f1c}.bt.mini{padding:4px 10px;font-size:13px}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.card{background:#fff;border:2px solid #1a0f1c;border-radius:16px;padding:12px 14px}
.card b{display:block;font:800 26px 'Baloo 2',system-ui,sans-serif;line-height:1.1}.card span{color:#5d4a5e;font-size:13px;font-weight:700}
.tabela{overflow-x:auto;background:#fff;border:2px solid #1a0f1c;border-radius:16px}
table{border-collapse:collapse;width:100%;font-size:14px}th,td{padding:8px 10px;text-align:left;white-space:nowrap;border-bottom:1px solid #f1d9e5;vertical-align:middle}
th{background:#fff0f6;font-weight:800}tr:last-child td{border-bottom:0}
.st{font-weight:800;border-radius:999px;padding:1px 8px;font-size:12px;border:1.5px solid #1a0f1c}
.st-usado{background:#3ddc97}.st-pendente{background:#ffd23f}.st-off{background:#eee}
.aviso{background:#ffd23f;border:2px solid #1a0f1c;border-radius:12px;padding:10px 14px;font-weight:800}
.nota{color:#5d4a5e;font-size:13px}.link{font-size:13px;min-width:260px}
</style></head><body>
<header class="topo"><div class="marca">bem<span>vii</span> · convites</div><nav><a href="./">Painel</a></nav></header>
<main>
<?php if ($aviso): ?><p class="aviso"><?= $e($aviso) ?></p><?php endif; ?>

<?php if ($criados): ?>
<h2>Prontos para enviar</h2>
<div class="tabela"><table><tr><th>Quem</th><th>Enviar</th><th>Link</th></tr>
<?php foreach ($criados as $c): ?>
<tr><td><?= $e($c['nome']) ?></td>
<td><?php if ($c['envio']): ?><a class="bt mini <?= $c['email'] ? 'claro' : 'zap' ?>" href="<?= $e($c['envio']) ?>" target="_blank" rel="noopener"><?= $c['email'] ? 'Abrir e-mail' : 'Abrir no WhatsApp' ?></a>
<?php endif; ?> <button type="button" class="bt mini claro" data-copiar="<?= $e($c['texto']) ?>">Copiar mensagem</button></td>
<td><input class="link" readonly value="<?= $e($c['link']) ?>"></td></tr>
<?php endforeach; ?>
</table></div>
<?php endif; ?>

<h2>Novos convites</h2>
<form class="caixa" method="post">
<label for="lista">Um convidado por linha: nome e WhatsApp (ou e-mail)</label>
<textarea id="lista" name="lista" placeholder="Ana Souza, 11 98765-4321&#10;Bruno, bruno@exemplo.com&#10;Carla" required></textarea>
<p class="nota">O WhatsApp e o e-mail só servem para montar o botão de envio nesta tela: não ficam gravados. Fica gravado só o nome, para você acompanhar quem usou.</p>
<div class="linha">
<div><label for="creditos">Vídeos de presente</label><input id="creditos" name="creditos" type="number" min="1" max="10" value="2"></div>
<div><label for="dias">Link vale por (dias)</label><input id="dias" name="dias" type="number" min="1" max="90" value="30"></div>
</div>
<label for="mensagem">Mensagem ({nome}, {creditos} e {link} são trocados)</label>
<textarea id="mensagem" name="mensagem"><?= $e(MENSAGEM_PADRAO) ?></textarea>
<input type="hidden" name="acao" value="criar"><input type="hidden" name="csrf" value="<?= $e($_SESSION['csrf']) ?>">
<p><button class="bt">Criar convites</button></p>
</form>

<h2>Acompanhamento</h2>
<div class="cards">
<div class="card"><b><?= $tot['criados'] ?></b><span>Convites ativos</span></div>
<div class="card"><b><?= $tot['usados'] ?></b><span>Abriram o link</span></div>
<div class="card"><b><?= $tot['geraram'] ?></b><span>Geraram vídeo</span></div>
<div class="card"><b><?= $tot['compraram'] ?></b><span>Compraram depois</span></div>
</div>
<p class="nota">"Geraram vídeo" e "Compraram" contam o celular onde o convite foi aberto.</p>
<div class="tabela"><table><tr><th>Quem</th><th>Criado</th><th>Situação</th><th>Vídeos gerados</th><th>Comprou</th><th></th></tr>
<?php foreach ($lista as $c):
    $vencido = !$c['usado_em'] && strtotime($c['expira'] . ' UTC') < time();
    [$classe, $rotulo] = $c['cancelado'] ? ['off', 'Cancelado'] : ($c['usado_em'] ? ['usado', 'Usado ' . $quando($c['usado_em'])] : ($vencido ? ['off', 'Expirou'] : ['pendente', 'Não abriu']));
?>
<tr><td><?= $e($c['nome']) ?></td><td><?= $quando($c['ts']) ?></td><td><span class="st st-<?= $classe ?>"><?= $e($rotulo) ?></span></td>
<td><?= $c['usado_em'] ? (int) $c['videos'] : '' ?></td><td><?= $c['compras'] > 0 ? 'Sim' : '' ?></td>
<td><?php if (!$c['usado_em'] && !$c['cancelado'] && !$vencido): ?><form method="post"><input type="hidden" name="acao" value="cancelar"><input type="hidden" name="id" value="<?= (int) $c['id'] ?>"><input type="hidden" name="csrf" value="<?= $e($_SESSION['csrf']) ?>"><button class="bt mini claro">Cancelar</button></form><?php endif; ?></td></tr>
<?php endforeach; ?>
<?php if (!$lista): ?><tr><td colspan="6" class="nota">Nenhum convite ainda.</td></tr><?php endif; ?>
</table></div>
</main>
<script src="convites.js"></script>
</body></html>
