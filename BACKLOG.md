# Backlog

Coisas para pensar depois, fora da etapa atual.

## Upload no Android ainda é chato (10/12/2026)

Testado pelo Vini: o arquivo chega, mas achar e escolher o export do WhatsApp ainda dá trabalho.
Ideias a avaliar:

- Web Share Target (PWA): aparecer o benvii na lista "Compartilhar" do WhatsApp, sem precisar salvar o arquivo. Só Android/Chrome, e exige o site instalado como app.
- Vídeo curto de 10 s mostrando o caminho no Android e no iPhone, no lugar do texto.
- Detectar o aparelho e mostrar só as instruções dele.

## Nome técnico continua benvii (10/12/2026)

A marca virou **bemvii** em tudo que a pessoa vê (logo, títulos, páginas, og.png, marca d'água, nome do arquivo, e-mails, cobrança). Ficaram `benvii` de propósito, porque trocar quebraria o que já está gravado:

- chaves do navegador `benvii-dispositivo`, `benvii-pedido`, `benvii-geracao`, `benvii-medicao`, `benvii-medicao-teste` e o IndexedDB `benvii` (trocar zera a prévia grátis registrada, os pedidos esperando pagamento e a escolha de cookies);
- o valor padrão de `SAL_IP` (trocar muda todos os hashes de IP já guardados);
- o banco `benvii.sqlite`, as cópias `benvii-AAAAMMDD.sqlite` e a chave de deploy `benvii_deploy`;
- mensagens de log, a função `__benviiTurnstile` e o User-Agent `benvii/1.0` nas chamadas ao Asaas.

Se um dia valer a pena trocar, precisa de migração (ler a chave antiga e gravar a nova) e não só renomear.

## Regras comerciais

- Decidido em 10/12/2026: a troca grátis da prévia conta dentro das 3 trocas do vídeo pago (3 no total, não 1 + 3).
- Os créditos ficam presos ao e-mail da compra; o aparelho entra na conta pelo link do e-mail (Etapa 3, feita).

## Antes de ir para produção (pagamento)

Publicação automática pelo GitHub Actions: passos e segredos em `docs/DEPLOY.md`.

No `.env` da Hostinger:

- `ASAAS_API_KEY`: chave de produção da conta nova do benvii (hoje é a de sandbox da VVerner).
- `ASAAS_WEBHOOK_TOKEN`: gerar um novo e cadastrar no painel do Asaas, com a URL `https://bemvii.com.br/api/asaas.php` e os eventos de cobrança.
- `ASAAS_TELEFONE`: telefone real da empresa. O Asaas exige telefone do titular no cartão; usamos o da empresa, como o CEP e o número fixos.
- `URL_BASE=https://bemvii.com.br` (os links dos e-mails usam isso).
- `SMTP_HOST=smtp.hostinger.com`, `SMTP_USER`, `SMTP_PASS` e `EMAIL_DE` da caixa criada na Hostinger. Sem SMTP, os e-mails vão para `data/emails/`.
- Tirar `MODO_TESTE` (o limite de prévias por IP não existe mais: a prévia grátis não passa pelo servidor).
- `SAL_IP` com um valor aleatório próprio (o hash de IP usa isso) e `LIMITE_GERACOES_DIA` pelo orçamento (teto de gerações por dia, cada vídeo custa perto de US$ 0,13; no local está 500). `TENTATIVAS_HORA` é opcional (padrão 15 por aparelho).
- Não subir a pasta `data/` local: criar vazia no servidor.
- Com `URL_BASE=https://bemvii.com.br`, a API responde 503 enquanto `MODO_TESTE=1` estiver ligado ou faltar `TURNSTILE_SECRET`, `ASAAS_WEBHOOK_TOKEN`, `SAL_IP` ou `SMTP_HOST` (`src/checagem.php`). O log diz o que falta.
- Cron diário na Hostinger: `php /caminho/do/site/src/limpeza.php` (apaga o que venceu e copia o banco para `data/backup/`, guardando 7 cópias). Baixar uma cópia para fora do servidor de tempos em tempos.
- O `.htaccess` tem `Content-Security-Policy`: conferir no ar que a página abre sem erro no console (precisa de `mod_headers`). Serviço novo na página = domínio novo nessa linha.
- Turnstile: criar o widget na Cloudflare (modo managed, domínio bemvii.com.br) e pôr `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET` e `TURNSTILE_HOSTNAMES=bemvii.com.br`. Sem chave e sem `MODO_TESTE`, a prévia, a compra e o link por e-mail ficam bloqueados (de propósito). Depois de pôr a chave real, testar que um token reaproveitado é recusado: com a chave de teste isso não dá para provar.

## Revisão: segunda rodada aplicada (10/12/2026)

Feito (detalhes em `docs/REVISAO.md`): prévia guardada no aparelho e pedido pendente retomado depois da recarga (P0.1), checagem de configuração e `urlBase()` sem `Host` (P0.4), JSZip e fontes no próprio site com CSP (P1.2), custo das falhas da IA (P1.3), limpeza diária com cópia do banco e fim da tabela `compras` (P1.4), estorno atômico com e-mail e teste (P1.7), fim de `window.__ultimoVideo`, `alert` e `confirm` (P2).

Decidido pelo dono em 10/12/2026:

- P0.2 Download liberado só no navegador: lança assim, para validar logo. Endurecer (comprovante assinado pelo servidor) fica para depois, se virar problema.
- P1.6 Quem paga com o e-mail de outra pessoa entra na conta dela: aceito como está.
- P0.1: fica guardado no aparelho o trecho inteiro que foi para a IA, para as trocas de cena funcionarem depois da recarga.
- Política x código (apagar em 6 meses aparelho, hash de IP e métricas da IA): ignorar por ora. A promessa continua no texto da política e o código ainda não cumpre; voltar a isso antes de a primeira leva de dados completar 6 meses.
- `LIMITE_GERACOES_DIA`: começar pequeno e validar. Falta escolher o número no `.env` de produção (cada vídeo custa perto de US$ 0,13; 100 por dia dá no máximo uns US$ 13).
- P0.3: o site fica atrás da Cloudflare. Feito: `src/ip.php` lê `CF-Connecting-IP` só quando o pedido chega de uma faixa da Cloudflare.

Ainda abertos:

- P0.3, conferência no ar: dois aparelhos em redes diferentes precisam gerar `ip_hash` diferentes. Se a Hostinger puser um proxy próprio entre a Cloudflare e o PHP, o `REMOTE_ADDR` não será da Cloudflare: aí a faixa desse proxy entra em `PROXIES_CONFIAVEIS` no `.env`.
- P1.1 Cartão passando pelo nosso servidor: o dono não sabe se a conta do Asaas permite tokenização pelo navegador ou checkout hospedado. Dá para testar pelo MCP do Asaas, que não estava disponível na sessão da revisão.
- P0.5 (advogado nas páginas legais), P0.6 (não subir `data/`), P1.5 (cliente do Asaas com outro CPF) e P1.8 (tempo de resposta do "Já comprei").

## Revisão e medição (10/12/2026)

- Revisão independente com o que foi corrigido e o que falta, por prioridade: `docs/REVISAO.md`.
- Jornada de compra, eventos e instruções de GA4 e Clarity: `docs/MEDICAO.md`.
- Medição instalada em 10/12/2026 (`public/assets/js/medir.js`, IDs preenchidos; desligada fora de bemvii.com.br). O texto novo da política (`docs/PRIVACIDADE-MEDICAO.md`) foi aprovado pelo Vini e aplicado em `privacidade.html` (versão 1.1) e `llms.txt` em 10/12/2026. Falta a revisão do advogado e conferir os prazos de retenção no GA4 e no Clarity (a política diz até 14 e até 13 meses).
