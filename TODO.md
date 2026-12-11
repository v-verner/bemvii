# TODO do lançamento da bemvii

Ordem de trabalho. Marque `[x]` ao terminar. Detalhes de cada item em `BACKLOG.md` ("Antes de ir para produção") e `docs/DEPLOY.md`.

## 1. Esperando
- [ ] Hostinger emitir o certificado SSL de bemvii.com.br
- [ ] Conta própria da bemvii no Asaas aprovada

## 2. Servidor (uma vez)
- [ ] hPanel: SSH ligado, PHP 8.3 com `pdo_sqlite`, `curl`, `mbstring`
- [ ] Chave de deploy e segredos no GitHub (`docs/DEPLOY.md`)
- [ ] Caixa de e-mail `ola@bemvii.com.br` criada na Hostinger
- [ ] `.env` de produção criado direto no servidor, sem `MODO_TESTE`:
  - [ ] `ANTHROPIC_API_KEY`, `CLAUDE_MODEL`, `CLAUDE_EFFORT=low`
  - [ ] `URL_BASE=https://bemvii.com.br`
  - [ ] `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_DE`
  - [ ] `SAL_IP` (aleatório novo), `TROCAS_POR_VIDEO=5`, `CENAS_EXTRAS=2`, `LIMITE_GERACOES_DIA` (sugestão: 100)
  - [ ] `ADMIN_SENHA_HASH` do painel (ver item 4)
- [ ] Cron diário de `src/limpeza.php`
- [ ] Cloudflare na frente do domínio

## 3. Primeiro envio
- [ ] Rodar o workflow de deploy
- [ ] No ar: página abre, `/.env` e `/data/benvii.sqlite` bloqueados, sem erro no console (CSP)
- [ ] Se a API responder 503, ler o log: `src/checagem.php` diz o que falta no `.env`

## 4. Ligar os serviços
- [ ] Turnstile: widget na Cloudflare, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET`, `TURNSTILE_HOSTNAMES=bemvii.com.br`
- [ ] Asaas produção: `ASAAS_API_KEY`, `ASAAS_TELEFONE`, `ASAAS_WEBHOOK_TOKEN` novo
- [ ] Webhook no painel do Asaas: `https://bemvii.com.br/api/asaas.php`, eventos de cobrança, mesmo token
- [ ] Senha do painel: gerar o hash com `php src/admin-senha.php` e pôr em `ADMIN_SENHA_HASH`

## 4b. Clientes de teste
- [ ] Depois do `ADMIN_SENHA_HASH`: criar os convites em `/admin/convites.php` e mandar do próprio WhatsApp

## 5. Testes no ar (dinheiro de verdade, valor baixo)
- [ ] Prévia grátis (números) e vídeo pago no iPhone e no Android
- [ ] Pix de R$ 6,90: crédito entra, e-mail de compra chega (caixa de entrada, não spam)
- [ ] Cartão de verdade: aprova e credita
- [ ] Fechar a aba antes de pagar o Pix e voltar: crédito aparece
- [ ] "Já comprei" em outro celular: e-mail de login chega e o link entra
- [ ] Baixar e salvar o vídeo no iPhone e no Android; postar um Story de teste
- [ ] Estornar o Pix de teste pelo Asaas: crédito sai, e-mail de estorno chega
- [ ] Turnstile: token reaproveitado é recusado
- [ ] Dois aparelhos em redes diferentes geram `ip_hash` diferentes (painel ou banco)
- [ ] GA4 DebugView e Clarity recebendo, sem dado pessoal

## 6. Depois do lançamento
- [ ] Advogado revisar privacidade e termos (`[PREENCHER]`)
- [ ] Código cumprir a promessa de apagar dados em 6 meses (antes de junho/2027)
- [ ] Montar os funis no GA4 (`docs/MEDICAO.md`, 3.7)
- [ ] Decidir P1.1 (cartão pelo nosso servidor) e P1.5 (cliente do Asaas com outro CPF)
- [ ] Upload no Android mais fácil (`BACKLOG.md`)
