<?php
declare(strict_types=1);

use PHPMailer\PHPMailer\PHPMailer;

/**
 * E-mail pelo SMTP da Hostinger. Sem SMTP configurado (ambiente local), grava em data/emails/ para conferência.
 */
final class Email
{
    /**
     * Monta e envia um e-mail com o visual da marca: faixa rosa, cartão branco de borda preta, botão rosa.
     * $c: preheader (linha que aparece na caixa de entrada), titulo, destaque (opcional, ex. "3 créditos"),
     *     paragrafos (lista), botao [texto, link] (opcional), nota (opcional, letra pequena), ignorar (bool).
     * Tabelas e estilos em linha: é o que Gmail, Outlook e o app do iPhone mostram igual.
     */
    public static function enviar(string $para, string $assunto, array $c): bool
    {
        [$html, $texto] = self::montar($c);

        if (!cfg('SMTP_HOST')) {
            // Local: grava texto e HTML para conferência (o HTML abre no navegador).
            $dir = __DIR__ . '/../data/emails';
            if (!is_dir($dir)) mkdir($dir, 0775, true);
            $base = $dir . '/' . date('Ymd-His') . '-' . bin2hex(random_bytes(3));
            file_put_contents($base . '.txt', "Para: {$para}\nAssunto: {$assunto}\n\n{$texto}\n");
            file_put_contents($base . '.html', $html);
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
            $m->setFrom(cfg('EMAIL_DE', 'ola@bemvii.com.br'), 'bemvii');
            $m->addAddress($para);
            $m->Subject = $assunto;
            $m->isHTML(true);
            $m->Body = $html;
            $m->AltBody = $texto;
            $m->send();
            return true;
        } catch (Throwable $e) {
            error_log('benvii e-mail: ' . $e->getMessage());
            return false;
        }
    }

    /** @return array{0:string,1:string} HTML e versão só texto */
    public static function montar(array $c): array
    {
        $e = fn(string $t): string => htmlspecialchars($t, ENT_QUOTES, 'UTF-8');
        $fonte = "font-family:'Trebuchet MS',Arial,Helvetica,sans-serif";
        $pars = '';
        foreach ($c['paragrafos'] ?? [] as $p) {
            $pars .= '<p style="margin:0 0 14px;' . $fonte . ';font-size:16px;line-height:1.5;color:#1a0f1c">' . $e($p) . '</p>';
        }
        $destaque = !empty($c['destaque'])
            ? '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 18px"><tr><td style="background:#ffd23f;border:2px solid #1a0f1c;border-radius:14px;padding:10px 18px;' . $fonte . ';font-size:22px;font-weight:bold;color:#1a0f1c">' . $e($c['destaque']) . '</td></tr></table>'
            : '';
        $botao = '';
        if (!empty($c['botao'][1])) {
            [$bt, $bl] = $c['botao'];
            $botao = '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 18px"><tr><td style="background:#ff3d8b;border:2px solid #1a0f1c;border-radius:999px">'
                . '<a href="' . $e($bl) . '" style="display:inline-block;padding:14px 28px;' . $fonte . ';font-size:17px;font-weight:bold;color:#ffffff;text-decoration:none">' . $e($bt) . '</a></td></tr></table>'
                . '<p style="margin:0 0 14px;' . $fonte . ';font-size:12px;line-height:1.4;color:#5d4a5e">Se o botão não abrir, copie este endereço no navegador:<br><span style="word-break:break-all;color:#5d4a5e">' . $e($bl) . '</span></p>';
        }
        $nota = !empty($c['nota']) ? '<p style="margin:6px 0 0;' . $fonte . ';font-size:13px;line-height:1.4;color:#5d4a5e">' . $e($c['nota']) . '</p>' : '';
        $ignorar = ($c['ignorar'] ?? true) ? 'Se não foi você, pode ignorar este e-mail. ' : '';

        $html = '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            . '<meta name="color-scheme" content="light"><title>' . $e($c['titulo'] ?? 'bemvii') . '</title></head>'
            . '<body style="margin:0;padding:0;background:#fff7fb">'
            . '<div style="display:none;max-height:0;overflow:hidden;opacity:0">' . $e($c['preheader'] ?? '') . '</div>'
            . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff7fb"><tr><td align="center" style="padding:24px 12px">'
            . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">'
            // faixa da marca
            . '<tr><td style="background:#ff3d8b;border:2px solid #1a0f1c;border-bottom:0;border-radius:20px 20px 0 0;padding:18px 24px">'
            . '<span style="' . $fonte . ';font-size:28px;font-weight:bold;letter-spacing:-0.5px;color:#ffffff">bem<span style="color:#ffd23f">vii</span></span></td></tr>'
            // cartão
            . '<tr><td style="background:#ffffff;border:2px solid #1a0f1c;border-radius:0 0 20px 20px;padding:26px 24px 22px">'
            . '<h1 style="margin:0 0 14px;' . $fonte . ';font-size:24px;line-height:1.25;color:#1a0f1c">' . $e($c['titulo'] ?? '') . '</h1>'
            . $destaque . $pars . $botao . $nota
            . '</td></tr>'
            . '<tr><td style="padding:16px 8px 0;' . $fonte . ';font-size:12px;line-height:1.5;color:#5d4a5e;text-align:center">'
            . $ignorar . 'Dúvidas? É só responder este e-mail.<br>bemvii · sua conversa vira vídeo · <a href="https://bemvii.com.br" style="color:#c4126a">bemvii.com.br</a></td></tr>'
            . '</table></td></tr></table></body></html>';

        $texto = ($c['titulo'] ?? '') . "\n\n" . (!empty($c['destaque']) ? $c['destaque'] . "\n\n" : '')
            . implode("\n\n", $c['paragrafos'] ?? [])
            . (!empty($c['botao'][1]) ? "\n\n{$c['botao'][0]}: {$c['botao'][1]}" : '')
            . (!empty($c['nota']) ? "\n\n{$c['nota']}" : '')
            . "\n\n--\n{$ignorar}Dúvidas? É só responder este e-mail.\nbemvii · bemvii.com.br";
        return [$html, $texto];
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
    $cred = $n === 1 ? '1 crédito' : "{$n} créditos";
    Email::enviar($r['email'], "Compra confirmada: {$cred} na sua conta", [
        'preheader' => "Pagamento de R$ {$valor} recebido. Bora fazer o vídeo?",
        'titulo' => 'Compra confirmada! 🎉',
        'destaque' => $cred,
        'paragrafos' => [
            "Recebemos seu pagamento de R$ {$valor}. " . ($n === 1 ? 'O crédito já está' : 'Os créditos já estão') . ' na conta deste e-mail.',
            "Cada crédito gera um vídeo com IA, com 5 trocas de cena, até 2 cenas extras e download sem marca d'água.",
            'Vai usar em outro celular? Toque no botão nele.',
        ],
        'botao' => ['Usar meus créditos', $link],
        'nota' => 'O botão vale por 7 dias. Depois, é só pedir um link novo em "Já comprei" no site.',
        'ignorar' => false,
    ]);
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
    Email::enviar($r['email'], 'Pagamento estornado no bemvii', [
        'preheader' => "O pagamento de R$ {$valor} foi estornado.",
        'titulo' => 'Pagamento estornado',
        'paragrafos' => [
            "O pagamento de R$ {$valor} foi estornado. Por isso, " . ($n === 1 ? 'o crédito dessa compra saiu' : "os {$n} créditos dessa compra saíram") . ' da sua conta.',
            'Se algum deles já tinha sido usado, o saldo fica negativo até uma nova compra.',
            'Não reconhece esse estorno? Responda este e-mail.',
        ],
        'ignorar' => false,
    ]);
}
