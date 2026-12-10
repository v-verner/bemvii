<?php
declare(strict_types=1);

use PHPMailer\PHPMailer\PHPMailer;

/**
 * E-mail pelo SMTP da Hostinger. Sem SMTP configurado (ambiente local), grava em data/emails/ para conferência.
 */
final class Email
{
    public static function enviar(string $para, string $assunto, string $texto, string $botaoTexto = '', string $botaoLink = '', bool $rodapeIgnore = true): bool
    {
        $html = '<div style="font:16px/1.5 Arial,sans-serif;color:#2a1030;max-width:480px">'
            . '<p style="font-size:24px;font-weight:bold;color:#ff3d8b;margin:0 0 16px">benvii</p>'
            . nl2br(htmlspecialchars($texto))
            . ($botaoLink ? '<p style="margin:24px 0"><a href="' . htmlspecialchars($botaoLink) . '" style="background:#ff3d8b;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold">' . htmlspecialchars($botaoTexto) . '</a></p>' : '')
            . ($rodapeIgnore ? '<p style="color:#7a6a80;font-size:13px">Se não foi você, pode ignorar este e-mail.</p>' : '') . '</div>';
        $alt = $texto . ($botaoLink ? "\n\n{$botaoTexto}: {$botaoLink}" : '');

        if (!cfg('SMTP_HOST')) {
            $dir = __DIR__ . '/../data/emails';
            if (!is_dir($dir)) mkdir($dir, 0775, true);
            file_put_contents($dir . '/' . date('Ymd-His') . '-' . bin2hex(random_bytes(3)) . '.txt', "Para: {$para}\nAssunto: {$assunto}\n\n{$alt}\n");
            return true;
        }

        $m = new PHPMailer(true);
        try {
            $m->isSMTP();
            $m->Host = cfg('SMTP_HOST');
            $m->Port = (int) cfg('SMTP_PORT', '465');
            $m->SMTPSecure = $m->Port === 465 ? PHPMailer::ENCRYPTION_SMTPS : PHPMailer::ENCRYPTION_STARTTLS;
            $m->SMTPAuth = true;
            $m->Username = cfg('SMTP_USER');
            $m->Password = cfg('SMTP_PASS');
            $m->CharSet = 'UTF-8';
            $m->setFrom(cfg('EMAIL_DE', 'ola@bemvii.com.br'), 'benvii');
            $m->addAddress($para);
            $m->Subject = $assunto;
            $m->isHTML(true);
            $m->Body = $html;
            $m->AltBody = $alt;
            $m->send();
            return true;
        } catch (Throwable $e) {
            error_log('benvii e-mail: ' . $e->getMessage());
            return false;
        }
    }
}

function urlBase(): string
{
    // Vem do .env. O Host do pedido pode ser forjado, então nunca entra em link de e-mail.
    $u = cfg('URL_BASE');
    if ($u) return rtrim($u, '/');
    // Só o ambiente de teste (máquina local) monta o endereço pelo pedido.
    if (cfg('MODO_TESTE') === '1') {
        $https = ($_SERVER['HTTPS'] ?? '') === 'on' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
        return ($https ? 'https' : 'http') . '://' . ($_SERVER['HTTP_HOST'] ?? 'localhost');
    }
    throw new RuntimeException('URL_BASE não configurada');
}

/** Link de uso único (30 min) que liga um aparelho à conta do e-mail. */
function linkEntrada(PDO $db, int $contaId, string $ipHash, string $validade = '+30 minutes'): string
{
    $token = bin2hex(random_bytes(24));
    $db->prepare("INSERT INTO entradas (token_hash, conta_id, expira, ip_hash, ts) VALUES (?, ?, datetime('now', ?), ?, datetime('now'))")
        ->execute([hash('sha256', $token), $contaId, $validade === '+30 minutes' ? '+30 minutes' : '+7 days', $ipHash]);
    return urlBase() . '/?entrar=' . $token;
}

function avisarPagamento(PDO $db, int $pedidoId): void
{
    $q = $db->prepare('SELECT p.creditos, p.valor, c.email, c.id conta FROM pedidos p JOIN contas c ON c.id = p.conta_id WHERE p.id = ?');
    $q->execute([$pedidoId]);
    $r = $q->fetch(PDO::FETCH_ASSOC);
    if (!$r) return;
    $n = (int) $r['creditos'];
    $valor = number_format((float) $r['valor'], 2, ',', '.');
    // O crédito já entrou: uma falha ao montar o e-mail (URL_BASE faltando, por exemplo) não pode derrubar a confirmação.
    try {
        $link = linkEntrada($db, (int) $r['conta'], '', '+7 days');
    } catch (Throwable $e) {
        error_log('benvii e-mail de pagamento sem link: ' . $e->getMessage());
        return;
    }
    Email::enviar($r['email'], "Pagamento confirmado: {$n} " . ($n === 1 ? 'crédito' : 'créditos'),
        "Recebemos seu pagamento de R$ {$valor}. Seus {$n} " . ($n === 1 ? 'crédito já está' : 'créditos já estão') . " na conta deste e-mail.\n\nCada crédito libera um vídeo: download sem marca d'água e até 3 trocas de cena.\n\nVai usar em outro celular? Use o botão abaixo nele (vale por 7 dias) ou peça um link novo em \"Já comprei\".",
        'Usar meus créditos', $link);
}

/** Aviso curto de estorno ou chargeback: os créditos daquela compra saíram da conta. */
function avisarEstorno(PDO $db, int $pedidoId): void
{
    $q = $db->prepare('SELECT p.creditos, p.valor, c.email FROM pedidos p JOIN contas c ON c.id = p.conta_id WHERE p.id = ?');
    $q->execute([$pedidoId]);
    $r = $q->fetch(PDO::FETCH_ASSOC);
    if (!$r) return;
    $n = (int) $r['creditos'];
    $valor = number_format((float) $r['valor'], 2, ',', '.');
    Email::enviar($r['email'], 'Pagamento estornado no benvii',
        "O pagamento de R$ {$valor} foi estornado. Por isso, " . ($n === 1 ? 'o crédito dessa compra saiu' : "os {$n} créditos dessa compra saíram") . " da sua conta.\n\nSe algum deles já tinha sido usado, o saldo fica negativo até uma nova compra.\n\nNão reconhece esse estorno? Responda este e-mail.",
        '', '', false);
}
