# Medição do benvii: jornada, eventos e instruções para GA4 e Clarity

> **Nome da marca (10/12/2026):** a marca passou a ser **bemvii** (domínio bemvii.com.br). Os nomes técnicos continuam `benvii` de propósito, porque a pessoa não os vê e trocá-los quebraria o que já está gravado: chaves do navegador (`benvii-dispositivo`, `benvii-pedido`, `benvii-medicao`, `benvii-medicao-teste` e o IndexedDB `benvii`), o padrão de `SAL_IP`, o banco `benvii.sqlite` e as cópias `benvii-AAAAMMDD.sqlite`, a chave de deploy `benvii_deploy`, logs, a função `__benviiTurnstile` e o User-Agent `benvii/1.0` do Asaas. Onde este documento diz "benvii" como nome do produto, leia bemvii.

Documento para a sessão que vai instalar a medição. Primeiro o mapa da jornada, depois a lista de eventos, depois como instalar sem quebrar a promessa de privacidade do produto.

## 1. O que precisa do dono antes de começar

1. ID de medição do GA4 (`G-...`) de uma propriedade nova para bemvii.com.br.
2. ID do projeto do Clarity.
3. Aprovação do texto do aviso de consentimento (item 5.1) e da mudança na política de privacidade, que hoje diz que o site não usa ferramenta de análise (`public/privacidade.html`, resumo do topo e seção 7).

Sem os IDs, dá para deixar tudo instalado e desligado (IDs vazios = nada carrega).

## 2. Jornada

A página é uma só (`public/index.html`). As "telas" são blocos que aparecem e somem, e a compra acontece numa janela (`<dialog id="loja">`). Por isso a jornada é medida por eventos, não por páginas.

| # | Etapa | O que a pessoa vê | Onde no código | Sinal de que passou |
|---|---|---|---|---|
| 1 | Chegada | Topo com o envio do arquivo; abaixo, a página de venda | `index.html` | Página carregou |
| 2 | Leitura da venda | Como funciona, cenas, temas, privacidade, preços, FAQ | `#venda` e seções `#como-funciona`, `#precos`, `#perguntas` | Rolagem, clique nos botões `.v-cta`, FAQ aberto |
| 3 | Instruções de exportação | Abas Android/iPhone | `#como`, `mostrarSO()` em `app.js` | Troca de aba |
| 4 | Envio do arquivo | Seletor ou arrastar | `receberArquivo()` em `app.js` | Arquivo lido ou erro |
| 5 | Escolhas | Tema, tom, ajustes, pedido livre | `#passo-escolhas`, `.chips` | Clique em Gerar |
| 6 | Prévia grátis | Cards de números, montados no aparelho (sem IA) | `mostrarAmostraGratis()` em `app.js` | Clique em "Gerar a história completa" |
| 7 | Geração paga | Loja (sem saldo), depois "Escrevendo o roteiro…" | `gerarVideo()` em `app.js` | Vídeo pronto, erro ou sem crédito |
| 8 | Loja: pacotes | 3 pacotes | `abrirLoja()`, `desenharPacotes()` em `loja.js` | Pacote escolhido |
| 9 | Loja: dados | Nome, e-mail, CPF, Pix ou cartão | `pagar()` em `loja.js` | Envio aceito ou erro de campo |
| 10 | Loja: Pix | QR e código | tela `pix`, `copiarPix()`, `vigiar()` | Código copiado, pagamento confirmado |
| 11 | Pagamento confirmado | "Pronto!" | `concluir()` em `loja.js` | Compra |
| 12 | Ajustar e baixar | Trocas, cenas extras, barra de progresso, "Salvar vídeo" | `trocarCena()`, `adicionarCena()` e clique de `#baixar` em `app.js` | Vídeo gerado, vídeo salvo |
| 13 | Volta | "Já comprei", link do e-mail | tela `entrar`, `entrarPeloLink()` | Link pedido, entrada feita |
| 14 | Segundo vídeo | Gerar com crédito | envio de `#passo-escolhas` com saldo: vai direto a `gerarVideo()`, sem a prévia grátis | Vídeo pago gerado |

Pontos onde se espera perder gente (olhar primeiro no funil e nas gravações):

- 3 → 4: exportar a conversa do WhatsApp e achar o arquivo. No Android é o pior ponto conhecido.
- 6: espera de até 20 segundos.
- 7 → 8: decisão de pagar.
- 9: CPF e cartão.
- 10 → 11: sair para o app do banco. A aba pode recarregar e a pessoa perde a tela (ver `docs/REVISAO.md`, P0.1). A compra confirma pelo servidor mesmo com a aba fechada.

## 3. Eventos

Nomes em inglês e minúsculas, no padrão do GA4. Os de compra usam os eventos de comércio do próprio GA4 para os relatórios prontos funcionarem.

Regra para todos: os parâmetros são só opções fixas e números. Nunca nome, e-mail, CPF, texto da conversa, nome de arquivo, texto do pedido livre, texto de cena ou mensagem de erro livre.

### 3.1 Aquisição e leitura

| Evento | Quando | Onde ligar | Parâmetros |
|---|---|---|---|
| `page_view` | Carregamento | automático do GA4 | `page_location` sem parâmetros de URL (ver 5.3) |
| `cta_click` | Clique em `.v-cta` | `index.html` (delegação em `#venda`) | `cta`: `como_funciona` ou `precos` |
| `faq_open` | Abrir um `<details>` de `#perguntas` | evento `toggle` | `question_index` (1 a 8) |
| `section_view` | Seção da venda entra na tela (uma vez cada) | `IntersectionObserver` | `section`: `como_funciona`, `cenas`, `temas`, `privacidade`, `precos`, `faq` |
| `legal_click` | Clique em Privacidade ou Termos | rodapé | `doc` |

### 3.2 Arquivo e geração

| Evento | Quando | Onde ligar | Parâmetros |
|---|---|---|---|
| `export_help_tab` | Troca de aba Android/iPhone | `mostrarSO()` (só no clique, não na abertura) | `os` |
| `file_picker_open` | Toque no botão que abre o seletor de arquivo | clique em `#arquivo` | `os`: `android`, `iphone` ou `computador` |
| `file_picker_cancel` | Fechou o seletor sem escolher | evento `cancel` de `#arquivo` (Chrome 113+, Safari 16.4+) | — |
| `file_selected` | Arquivo escolhido, solto ou compartilhado | início de `receberArquivo()` | `file_kind`: `zip`, `txt` ou `other` (foto, vídeo, áudio, PDF); `via`: `picker`, `drop` ou `share` |
| `file_parsed` | Conversa lida | depois de `mostrarEscolhas()` | `messages_bucket` (`<500`, `500-2k`, `2k-10k`, `10k+`), `people`: `2` ou `3+`, `chat_format`: `android` ou `iphone` |
| `file_error` | Falha na leitura | `catch` de `receberArquivo()` | `reason`: `wrong_type`, `not_whatsapp`, `zip_no_txt`, `zip_load`, `other` |
| `pwa_install_shown` | Cartão "Instalar o bemvii" apareceu (só Chrome Android) | `beforeinstallprompt` | — |
| `pwa_install_manual` | Tocou em "Instalar o bemvii" sem o convite do navegador (viu o caminho pelo menu ⋮) | clique em `#instalar-app` | — |
| `pwa_install_choice` | Respondeu ao convite de instalar | depois de `prompt()` | `outcome`: `accepted` ou `dismissed` |
| `pwa_installed` | App instalado | `appinstalled` | — |
| `app_open` | Site aberto como app instalado | carregamento, `display-mode: standalone` | — |
| `share_error` | Compartilhou pelo app mas o arquivo não chegou | `receberCompartilhado()` | `reason`: `no_worker`, `empty`, `error`, `lost` |
| `options_changed` | Clique em chip | ouvinte de `.chips` | `field`, `value` |
| `teaser_view` | Prévia grátis (só números) aberta | `mostrarAmostraGratis()` | os mesmos de `generate_start` |
| `generate_start` | Geração do vídeo com IA começou (crédito garantido) | `gerarVideo()` | `theme`, `tone`, `format`, `duration`, `has_direction` (sim/não), `paid` (sim/não) |
| `generate_success` | Vídeo com IA pronto (1 crédito gasto) | depois de `mostrarPrevia()` em `gerarVideo()` | os mesmos + `seconds` (inteiro) |
| `generate_error` | Erro na geração | `catch` | `code`: `sem_credito`, `limite`, `robo`, `falha`, `rede` |

Desde 11/12/2026 toda geração com IA é paga: a conversão intermediária principal passou a ser `teaser_view` ("viu a prévia grátis"), e `generate_success` vem depois da compra.

### 3.3 Prévia

| Evento | Quando | Onde ligar | Parâmetros |
|---|---|---|---|
| `scene_swap` | Troca de cena concluída | `trocarCena()` | `scene_type`, `swap_number`, `paid` |
| `scene_swap_blocked` | Servidor recusou por limite | `catch` de `trocarCena()` com `codigo` = `trocas` | `paid` |
| `scene_add` | Cena extra adicionada (até 2 por vídeo) | `adicionarCena()` | `scene_type`, `add_number` |
| `preview_back` | Voltar para as escolhas | `#voltar-escolhas` | — |
| `new_video_click` | Gerar novo vídeo depois de um vídeo pronto (volta às escolhas e passa pela prévia grátis) | `#novo-video` | `saved` (sim/não: se o vídeo atual já tinha sido salvo) |
| `unlock_click` | Clique em Gerar a história completa sem saldo (abre a loja), ou em Liberar num vídeo antigo ainda não pago | `gerarVideo()` e clique de `#baixar` | `has_credit` (sim/não) |

### 3.4 Compra (eventos de comércio do GA4)

Item único por pacote: `item_id` = `pack_1`, `pack_3` ou `pack_6`; `item_name` = `1 vídeo`, `3 vídeos`, `6 vídeos`; `price` = valor do pacote; `quantity` = 1; `currency` = `BRL`.

| Evento | Quando | Onde ligar | Parâmetros |
|---|---|---|---|
| `view_item_list` | Loja aberta na tela de pacotes | `abrirLoja()` | `item_list_name`: `loja`; `trigger`: `unlock`, `no_credit`, `chip`; `items` (os 3) |
| `select_item` + `add_to_cart` | Pacote escolhido | clique em `.pacote` | `items`, `value`, `currency` |
| `begin_checkout` | Tela de dados aparece | `mostrar('dados')` | `items`, `value`, `currency` |
| `add_payment_info` | Envio do formulário aceito pelo servidor | `pagar()` depois da resposta 200 | `payment_type`: `pix` ou `card`; `items`, `value` |
| `checkout_error` | Servidor recusou | `catch` de `pagar()` | `field`: `nome`, `email`, `cpf`, `cartao-numero`, `cartao-validade`, `cartao-cvv`, `robo`, `limite`, `gateway` |
| `pix_shown` | QR na tela | `pagar()` no ramo do Pix | `value` |
| `pix_copy` | Clique em copiar código | `copiarPix()` | — |
| `purchase` | Pagamento confirmado | ver 4 | `transaction_id` = código do pedido (`pedido`), `value`, `currency`, `payment_type`, `items` |
| `shop_close` | Loja fechada sem comprar | `fechar(false)` | `last_screen`: `pacotes`, `dados`, `pix`, `entrar` |

### 3.5 Entrega e volta

| Evento | Quando | Onde ligar | Parâmetros |
|---|---|---|---|
| `credit_used` | Crédito gasto no vídeo | `abrirCompra()` depois de `usar` | `balance_after` |
| `export_start` | Começa a gerar o MP4 | antes de `exportarMP4()` | `format`, `duration` |
| `export_success` | MP4 pronto | depois de `exportarMP4()` | `seconds`, `codec`, `mb` (inteiro) |
| `export_error` | Falha ao gerar | `catch` | `reason`: `unsupported`, `encoder`, `other` |
| `video_saved` | `entregarArquivo()` devolveu `compartilhado` ou `baixado` | clique de `#baixar` | `method`: `share` ou `download` |
| `login_link_request` | Pedido de link em "Já comprei" | `pedirLink()` | — |
| `login_link_used` | Entrada pelo link deu certo | `entrarPeloLink()` | — |
| `invite_used` | Convite de cliente de teste resgatado (créditos de presente) | `entrarPeloLink()` | `credits` |

### 3.6 Conversões (eventos-chave no GA4)

Marcar como evento-chave: `purchase`, `generate_success`, `video_saved`.

### 3.7 Funis para montar no GA4 (Explorar → Funil)

1. Produto: `page_view` → `file_selected` → `file_parsed` → `teaser_view` → `unlock_click` → `purchase` → `generate_success` → `video_saved`.
2. Checkout: `view_item_list` → `select_item` → `begin_checkout` → `add_payment_info` → `purchase`, quebrado por `payment_type` e por aparelho.
3. Arquivo: `file_picker_open` → `file_selected` → `file_parsed`, quebrado por `os`. Muito `file_picker_cancel` = a pessoa não acha o arquivo (problema de onde salvar); muito `file_error` com `wrong_type` ou `zip_*` = escolheu o arquivo errado ou ele não abriu. Quem chega sem `file_picker_open` nem `file_selected` desistiu antes, no WhatsApp.
4. App (Android): `pwa_install_shown` → `pwa_install_choice` (`accepted`) → `pwa_installed` → `file_selected` com `via` = `share`.

Dimensões personalizadas (escopo de evento) a criar no GA4: `theme`, `tone`, `format`, `duration`, `paid`, `payment_type`, `code`, `reason`, `field`, `trigger`, `last_screen`, `os`, `people`, `messages_bucket`, `section`.

## 4. A compra precisa ser medida mesmo se a aba fechar

O `purchase` disparado só em `concluir()` perde as compras de quem paga no app do banco e não volta para a mesma aba. É o caso mais comum no celular.

Fazer assim:

1. Coluna nova `medido INTEGER DEFAULT 0` em `pedidos` (mesmo jeito de `consultado_em` em `Conta::prepararBanco`).
2. `Conta::estado()` devolve `a_medir`: pedidos pagos deste aparelho com `medido = 0` (código do pedido, pacote, valor, método). Só o aparelho que comprou recebe.
3. No navegador, sempre que chegar `a_medir` (em `atualizarConta`), disparar um `purchase` por pedido e avisar o servidor com `acao=medido` em `conta.php` (o servidor marca `medido = 1` conferindo que o pedido é do aparelho).
4. `concluir()` não dispara `purchase` por conta própria: usa o mesmo caminho, para não contar duas vezes. O `transaction_id` igual também protege contra repetição no GA4.
5. Se não houver consentimento, não dispara e não marca: fica para quando houver (ou nunca).

Conferência: o total de `purchase` no GA4 tem que bater com `SELECT COUNT(*), SUM(valor) FROM pedidos WHERE status = 'pago'` no período, descontando quem recusou o consentimento. O banco é a verdade; o GA4 é a amostra.

Consultas do banco para comparar com o funil (o servidor já registra isso sem depender de consentimento):

```sql
-- prévias grátis, vídeos pagos e trocas por dia
SELECT date(ts) dia, SUM(modo='video' AND gratis=1 AND ok=1) previas, SUM(modo='video' AND gratis=0 AND ok=1) videos_pagos,
       SUM(modo='cena' AND ok=1) trocas, SUM(ok=0) falhas, ROUND(SUM(custo_usd),2) custo_usd
FROM geracoes GROUP BY dia ORDER BY dia DESC;

-- pedidos por situação e método
SELECT date(ts) dia, metodo, status, COUNT(*) n, SUM(valor) total FROM pedidos GROUP BY dia, metodo, status ORDER BY dia DESC;

-- aparelhos que fizeram prévia e depois compraram
SELECT COUNT(DISTINCT g.dispositivo) com_previa, COUNT(DISTINCT p.dispositivo) compraram
FROM geracoes g LEFT JOIN pedidos p ON p.dispositivo = g.dispositivo AND p.status = 'pago'
WHERE g.modo = 'video' AND g.ok = 1 AND g.gratis = 1;
```

## 5. Como instalar

### 5.1 Consentimento primeiro (LGPD)

- Nada de GA nem Clarity carrega antes da escolha da pessoa.
- Aviso pequeno no rodapé da tela, que não cobre o botão de enviar arquivo no celular. Dois botões do mesmo tamanho: "Aceitar" e "Recusar". Texto sugerido: "Usamos cookies de medição para entender onde o site trava e melhorar. Sua conversa nunca entra nisso." com link para a política.
- Guardar a escolha em `localStorage` (`benvii-medicao`: `sim` ou `nao`) e oferecer "Preferências de cookies" no rodapé para mudar depois.
- GA4: Consent Mode v2 com tudo negado por padrão e `analytics_storage` liberado só com o aceite. `ad_storage`, `ad_user_data` e `ad_personalization` ficam negados (não há anúncio).
- Clarity: usar a API de consentimento do próprio Clarity. Conferir o nome atual da chamada na documentação antes de escrever (a ferramenta `mcp__clarity__query-documentation-resources` desta máquina responde isso).
- Atualizar `privacidade.html` no mesmo dia: resumo do topo, tabela de terceiros (Google e Microsoft, com o que recebem e onde tratam) e seção 7 de cookies. Passar pelo advogado junto com o resto.

### 5.2 Um módulo só

Criar `public/assets/js/medir.js`:

- `export function medir(evento, params = {})`: se não houver consentimento ou IDs, não faz nada. Nunca lança erro e nunca é esperado com `await`: medição não pode atrasar nem quebrar o fluxo.
- Manda para o GA4 (`gtag('event', ...)`) e para o Clarity como evento personalizado, com o mesmo nome.
- Filtro de segurança dentro do módulo: descarta qualquer parâmetro que não seja número, booleano ou texto curto (até 40 caracteres) sem `@` e sem sequência de 5 ou mais dígitos. Assim um descuido futuro não vaza e-mail, CPF ou trecho de conversa.
- IDs em constantes no topo (`GA_ID`, `CLARITY_ID`); vazios = desligado, que é o estado no ambiente local.
- `app.js` e `loja.js` só importam `medir` e chamam nos pontos da seção 3. Nenhum `gtag` espalhado.

### 5.3 O link de entrada não pode ir para o GA

O e-mail leva a `/?entrar=TOKEN`. O token dá acesso aos créditos (vale uma vez). `entrarPeloLink()` limpa a URL, mas o GA pode ler antes.

- Carregar a medição só depois que `entrarPeloLink()` terminar, ou
- configurar o GA4 com `page_location` fixo em `location.origin + location.pathname` e `send_page_view` manual.

Fazer os dois. Conferir no DebugView que nenhum evento tem `entrar=` em `page_location` nem em `page_referrer`. O mesmo vale para o Clarity: iniciar depois da limpeza da URL.

### 5.4 Gravações do Clarity sem conversa e sem dados de pagamento

A página mostra nomes e falas reais da conversa e um formulário com CPF e cartão.

- No projeto do Clarity, escolher o modo de mascaramento mais restrito (tudo mascarado).
- Além disso, marcar com `data-clarity-mask="true"`: `#painel` inteiro (resumo com nomes, pedido livre, lista de cenas) e `#loja` inteiro (dados, código Pix, texto com o e-mail).
- A prévia é um `<canvas>`. Conferir numa gravação de teste que o conteúdo do canvas não aparece. Se aparecer, excluir o elemento da gravação.
- Conferir numa gravação de teste, com conversa fictícia e cartão de teste, que não se lê nome, fala, e-mail, CPF nem cartão. Só depois ligar em produção.
- Etiquetas úteis no Clarity (valores fixos): `etapa` (`arquivo`, `escolhas`, `previa`, `loja`), `comprou` (`sim`), `so_ajuda` (`android`/`iphone`). Servem para filtrar gravações de quem travou no envio do arquivo ou abandonou o Pix.

### 5.5 Outros cuidados

- Sem User-ID: não mandar o número do aparelho (`benvii-dispositivo`) nem o e-mail para GA ou Clarity.
- No GA4: retenção de dados em 2 meses ou 14, a decidir com o dono; Google Signals desligado; sem vínculo com Google Ads por enquanto.
- Se entrar uma `Content-Security-Policy` (ver `docs/REVISAO.md`, P1.2), liberar os domínios do GA4 e do Clarity.
- `robots.txt`, `llms.txt` e os dados estruturados não mudam.
- As páginas `privacidade.html` e `termos.html` recebem só `page_view` (mesmo módulo, mesmo consentimento).

## 6. Pronto quando

1. Recusando o aviso: nenhuma chamada a `google-analytics.com`, `googletagmanager.com` ou `clarity.ms` na aba de rede, e o site funciona igual.
2. Aceitando: no DebugView do GA4, a jornada completa com conversa fictícia aparece na ordem do funil 1, com os parâmetros da seção 3.
3. Compra pelo Pix no sandbox com a aba fechada antes da confirmação: ao reabrir o site no mesmo aparelho, sai um `purchase` e só um.
4. Nenhum evento tem e-mail, CPF, nome, texto de conversa ou `entrar=`.
5. Gravação de teste do Clarity sem nada legível da conversa nem do checkout.
6. Política de privacidade atualizada e aprovada.
7. `node tests/nucleo.test.mjs` e `node tests/revisao.mjs` continuam passando.

Depois de uma semana no ar, usar as ferramentas `mcp__analytics-mcp__run_funnel_report` e `mcp__clarity__query-analytics-dashboard` para tirar o primeiro retrato do funil e comparar com as consultas da seção 4.
