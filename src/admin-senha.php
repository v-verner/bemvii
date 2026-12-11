<?php
declare(strict_types=1);

// Gera o hash da senha do painel (/admin/). Rode no seu computador, na pasta do projeto:
//   php src/admin-senha.php
// Digite a senha duas vezes; sai uma linha ADMIN_SENHA_HASH=... para colar no .env (local ou do servidor).
// A senha em si não fica guardada em lugar nenhum, e o hash não serve para entrar: pode gerar quantas vezes quiser.
if (PHP_SAPI !== 'cli') exit;

$windows = PHP_OS_FAMILY === 'Windows';

function lerSenha(string $pergunta, bool $windows): string
{
    echo $pergunta;
    if (!$windows) system('stty -echo 2>/dev/null');
    $s = trim((string) fgets(STDIN));
    if (!$windows) system('stty echo 2>/dev/null');
    echo "\n";
    return $s;
}

if ($windows) echo "Aviso: no Windows a senha aparece enquanto você digita. Confira se ninguém está olhando e limpe a tela depois (cls).\n\n";

$senha = lerSenha('Senha do painel (mínimo 12 caracteres): ', $windows);
if (mb_strlen($senha) < 12) { fwrite(STDERR, "Muito curta. Use 12 caracteres ou mais.\n"); exit(1); }
if (lerSenha('Repita a senha: ', $windows) !== $senha) { fwrite(STDERR, "As duas não batem. Rode de novo.\n"); exit(1); }

echo "\nCopie a linha abaixo inteira (começa em ADMIN_SENHA_HASH e não tem espaços) e cole no .env,\n"
    . "substituindo a linha ADMIN_SENHA_HASH que já existir:\n\n"
    . 'ADMIN_SENHA_HASH=' . password_hash($senha, PASSWORD_DEFAULT) . "\n\n"
    . "Depois entre em /admin/ com a senha que você digitou (não com o hash).\n";
