<?php
declare(strict_types=1);

// Gera o hash da senha do painel (/admin/). Uso, no terminal: php src/admin-senha.php
// Copie a linha que sair para o .env. A senha em si não fica guardada em lugar nenhum.
if (PHP_SAPI !== 'cli') exit;
echo 'Senha do painel (mínimo 12 caracteres): ';
system('stty -echo 2>/dev/null');
$senha = trim((string) fgets(STDIN));
system('stty echo 2>/dev/null');
echo "\n";
if (strlen($senha) < 12) { fwrite(STDERR, "Muito curta. Use 12 caracteres ou mais.\n"); exit(1); }
echo 'ADMIN_SENHA_HASH=' . password_hash($senha, PASSWORD_DEFAULT) . "\n";
