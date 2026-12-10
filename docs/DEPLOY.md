# Publicação na Hostinger

> **Nome da marca (10/12/2026):** a marca passou a ser **bemvii** (domínio bemvii.com.br). Os nomes técnicos continuam `benvii` de propósito, porque a pessoa não os vê e trocá-los quebraria o que já está gravado: chaves do navegador (`benvii-dispositivo`, `benvii-pedido`, `benvii-medicao`, `benvii-medicao-teste` e o IndexedDB `benvii`), o padrão de `SAL_IP`, o banco `benvii.sqlite` e as cópias `benvii-AAAAMMDD.sqlite`, a chave de deploy `benvii_deploy`, logs, a função `__benviiTurnstile` e o User-Agent `benvii/1.0` do Asaas. Onde este documento diz "benvii" como nome do produto, leia bemvii.

O workflow `.github/workflows/deploy.yml` publica a cada push na `main` (ou pelo botão "Run workflow" na aba Actions):

1. Roda `tests/nucleo.test.mjs` e confere a sintaxe de todo PHP em `src/` e `public/`.
2. Monta `vendor/` com `composer install --no-dev` (PHP 8.3).
3. Envia tudo por `rsync` via SSH para a pasta do site. Nunca envia nem apaga no servidor: `.env`, `data/`, `tests/`, `design/`, `docs/`, `BACKLOG.md`.
4. Cria `data/`, `data/backup/` e `data/emails/` vazias no servidor, com o `.htaccess` que bloqueia a web. Avisa se o `.env` ainda não estiver lá.
5. Se a variável `SITE_URL` existir, confere no ar: a página abre (200), e `/.env`, `/data/benvii.sqlite`, `/src/`, `/vendor/` e `/composer.json` respondem 403 ou 404. Avisa se faltar o cabeçalho `Content-Security-Policy` (`mod_headers`).

O `.htaccess` da raiz manda tudo para `public/`, então o projeto inteiro vai para a pasta do domínio (`public_html`).

## Configurar uma vez

### Na Hostinger (hPanel)

1. **Avançado > Acesso SSH**: ativar e anotar IP, porta (costuma ser 65002) e usuário (`u123456789`).
2. **Avançado > Configuração do PHP**: versão 8.3 (a mesma do workflow), com `pdo_sqlite`, `curl` e `mbstring`.
3. Gerar uma chave só para o deploy, no seu computador:

   ```powershell
   ssh-keygen -t ed25519 -C "deploy-benvii" -f "$HOME\.ssh\benvii_deploy" -N '""'
   ```

   Colar o conteúdo de `benvii_deploy.pub` em **Acesso SSH > Chaves SSH**.
4. Descobrir a pasta do site (entrando por SSH, `pwd` dentro de `domains/bemvii.com.br/public_html`).
5. Criar o `.env` de produção direto no servidor (pelo Gerenciador de Arquivos ou SSH), na pasta do site, com a lista do `BACKLOG.md` ("Antes de ir para produção"). Ele nunca passa pelo GitHub.
6. **Avançado > Cron Jobs**, diário: `php /home/u123456789/domains/bemvii.com.br/public_html/src/limpeza.php` (ajustar o caminho; se `php` não for 8.3 no cron, usar `/usr/bin/php8.3`).

### No GitHub (Settings > Secrets and variables > Actions)

Secrets:

| Nome | Valor |
| --- | --- |
| `HOSTINGER_HOST` | IP do SSH |
| `HOSTINGER_PORT` | porta do SSH |
| `HOSTINGER_USER` | usuário do SSH |
| `HOSTINGER_SSH_KEY` | conteúdo inteiro de `benvii_deploy` (a chave **privada**) |
| `HOSTINGER_PATH` | pasta do site, ex.: `/home/u123456789/domains/bemvii.com.br/public_html` |

Variable: `SITE_URL` = `https://bemvii.com.br` (deixar sem até o domínio apontar para a Hostinger).

Em **Settings > Environments**, o ambiente `producao` é criado no primeiro envio. Se quiser aprovar cada publicação, ligar ali "Required reviewers".

## Cuidados

- Arquivo novo que não deve ir para o ar entra nos `--exclude` do passo "Enviar arquivos".
- O `--delete` apaga no servidor o que saiu do repositório. Arquivo criado à mão no servidor fora de `data/` e `.env` some no próximo envio.
- Depois do primeiro envio, conferir os itens da Hostinger em `docs/REVISAO.md` (IP real em `REMOTE_ADDR`, `mod_headers`, escrita em `data/`, WAL).
