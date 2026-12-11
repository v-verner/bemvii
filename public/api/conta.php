<?php
declare(strict_types=1);

// Saldo, uso de créditos e entrada por e-mail.
//   acao=estado    { dispositivo, video_id? }
//   acao=usar      { dispositivo, video_id }  gasta 1 crédito no vídeo
//   acao=recuperar { dispositivo, email }     manda o link de entrada (resposta igual exista ou não a conta)
//   acao=entrar    { dispositivo, token }     liga este aparelho à conta do link
//   acao=convite   { dispositivo, token }     resgata um convite de cliente de teste (créditos de presente)
//   acao=medido    { dispositivo, pedidos: [código, ...] }  o navegador mediu essas compras (docs/MEDICAO.md, seção 4)
//   acao=teste     só com MODO_TESTE=1: 3 créditos sem pagar
require __DIR__ . '/../../src/bootstrap.php';
require __DIR__ . '/../../src/Conta.php';
require __DIR__ . '/../../src/Email.php';
require __DIR__ . '/../../src/Robo.php';

// Só POST com JSON: nada de ação (nem token de entrada) pela URL, onde ficaria em log.
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') responderJson(['erro' => 'método'], 405);
$p = json_decode(file_get_contents('php://input') ?: '', true);
if (!is_array($p)) responderJson(['erro' => 'pedido inválido'], 400);
$dispositivo = substr(preg_replace('/[^a-z0-9]/i', '', (string) ($p['dispositivo'] ?? '')), 0, 32);
if (strlen($dispositivo) < 16) responderJson(['erro' => 'dispositivo'], 400);

$db = db();
Conta::prepararBanco($db);
$conta = new Conta($db, $dispositivo);
$videoId = (int) ($p['video_id'] ?? 0) ?: null;
$acao = (string) ($p['acao'] ?? 'estado');

if ($acao === 'usar') {
    if (!$videoId || !$conta->videoEhMeu($videoId)) responderJson(['erro' => 'video', 'mensagem' => 'Não encontramos esse vídeo.'], 404);
    if (!$conta->gastarNoVideo($videoId)) responderJson(['erro' => 'sem_credito', 'mensagem' => 'Você não tem créditos. Escolha um pacote para liberar o vídeo.'] + $conta->estado($videoId), 402);
} elseif ($acao === 'recuperar') {
    $email = strtolower(trim((string) ($p['email'] ?? '')));
    if (!Conta::emailValido($email)) responderJson(['erro' => 'email', 'mensagem' => 'Confira o e-mail.'], 400);
    Robo::exigir($p, 'link');
    $ip = ipHash();
    $q = $db->prepare("SELECT COUNT(*) FROM entradas WHERE ip_hash = ? AND ts >= datetime('now', '-1 hour')");
    $q->execute([$ip]);
    if ((int) $q->fetchColumn() >= 5) responderJson(['erro' => 'limite', 'mensagem' => 'Muitos pedidos de link. Espere alguns minutos.'], 429);
    $id = Conta::contaPorEmail($db, $email, false);
    if ($id) {
        Email::enviar($email, 'Seu link para entrar no bemvii', [
            'preheader' => 'Toque para usar seus créditos neste celular.',
            'titulo' => 'Seu link de entrada',
            'paragrafos' => ['Abra este e-mail no celular onde você quer usar seus créditos e toque no botão.'],
            'botao' => ['Entrar e usar meus créditos', linkEntrada($db, $id, $ip)],
            'nota' => 'O link vale por 30 minutos e funciona uma vez só.',
        ]);
    } else {
        // Registra a tentativa mesmo sem conta, para o limite valer igual.
        $db->prepare("INSERT INTO entradas (token_hash, conta_id, expira, usado, ip_hash, ts) VALUES (?, NULL, datetime('now'), 1, ?, datetime('now'))")
            ->execute([hash('sha256', random_bytes(16)), $ip]);
    }
    responderJson(['ok' => true, 'mensagem' => 'Se esse e-mail tiver compras, o link chega em instantes. Confira também o spam.'] + $conta->estado());
} elseif ($acao === 'entrar') {
    $hash = hash('sha256', (string) ($p['token'] ?? ''));
    $db->beginTransaction();
    $u = $db->prepare("UPDATE entradas SET usado = 1 WHERE token_hash = ? AND usado = 0 AND conta_id IS NOT NULL AND expira >= datetime('now')");
    $u->execute([$hash]);
    if ($u->rowCount() !== 1) {
        $db->rollBack();
        responderJson(['erro' => 'link', 'mensagem' => 'Esse link expirou ou já foi usado. Peça um novo em "Já comprei".'] + $conta->estado(), 400);
    }
    $q = $db->prepare('SELECT conta_id FROM entradas WHERE token_hash = ?');
    $q->execute([$hash]);
    $conta->vincular((int) $q->fetchColumn());
    $db->commit();
} elseif ($acao === 'convite') {
    $r = $conta->resgatarConvite((string) ($p['token'] ?? ''));
    if (is_string($r)) responderJson(['erro' => 'convite', 'mensagem' => $r] + $conta->estado(), 400);
    responderJson(['ok' => true, 'ganhou' => $r] + $conta->estado() + ['robo' => Robo::chaveSite()]);
} elseif ($acao === 'medido') {
    $conta->marcarMedidos((array) ($p['pedidos'] ?? []));
} elseif ($acao === 'teste') {
    if (cfg('MODO_TESTE') !== '1') responderJson(['erro' => 'proibido'], 403);
    $conta->adicionar(3, 'teste');
}

// A chave pública do anti-robô vai junto com o estado: trocar a chave é só mexer no .env.
responderJson($conta->estado($videoId) + ['robo' => Robo::chaveSite()]);
