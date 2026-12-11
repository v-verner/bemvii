# Revisão independente do benvii (10/12/2026)

> **Nome da marca (10/12/2026):** a marca passou a ser **bemvii** (domínio bemvii.com.br). Os nomes técnicos continuam `benvii` de propósito, porque a pessoa não os vê e trocá-los quebraria o que já está gravado: chaves do navegador (`benvii-dispositivo`, `benvii-pedido`, `benvii-medicao`, `benvii-medicao-teste` e o IndexedDB `benvii`), o padrão de `SAL_IP`, o banco `benvii.sqlite` e as cópias `benvii-AAAAMMDD.sqlite`, a chave de deploy `benvii_deploy`, logs, a função `__benviiTurnstile` e o User-Agent `benvii/1.0` do Asaas. Onde este documento diz "benvii" como nome do produto, leia bemvii.

Documento para o agente que vai aplicar as melhorias. Cada item diz o problema, onde está, o que fazer e como saber que ficou pronto. A ordem dentro de cada prioridade é a ordem sugerida de trabalho.

## Como o projeto funciona (leia antes)

- PHP fino + JS puro, sem build. `public/` é a raiz servida; `.htaccess` da raiz bloqueia `.env`, `src/`, `vendor/`, `data/`, `tests/`.
- Tudo da conversa acontece no navegador (`public/assets/js`): leitura do arquivo, números, amostra filtrada, prévia em canvas e MP4. Só a amostra (até 45 mil caracteres, em formato compacto) vai para `public/api/roteiro.php`, que chama a Anthropic e não guarda texto.
- Regras comerciais em `src/Conta.php`. Desde 11/12/2026: a prévia grátis é montada no aparelho, só com números, sem IA; cada vídeo com IA gasta 1 crédito ao ser gerado, com 5 trocas, até 2 cenas extras e download. Os cards de números da prévia entram iguais no vídeo pago.
- Pagamento em `public/api/compra.php` + `src/Asaas.php`; webhook em `public/api/asaas.php`. Créditos são da conta (e-mail); o aparelho se liga à conta quando o pagamento confirma ou pelo link do e-mail.
- Anti-robô (Turnstile) em `src/Robo.php` e `public/assets/js/robo.js`.
- Banco: SQLite em `data/benvii.sqlite`.

Regras que não podem ser quebradas:

1. Nunca imprimir nem gravar em log chaves do `.env`, CPF ou dados de cartão.
2. Nada da conversa vai para banco, log, GA ou Clarity.
3. O servidor decide preço, saldo e limites. O navegador só mostra.
4. Depois de qualquer mudança em regra de crédito ou checkout, rodar `node tests/revisao.mjs` (precisa de `MODO_TESTE=1` e Asaas sandbox; gasta uns centavos de IA) e `node tests/nucleo.test.mjs`.

## Já corrigido nesta revisão (não refazer; conferir se continua valendo)

| O que era | Onde | Como ficou |
|---|---|---|
| Digitar o e-mail de outra pessoa no checkout ligava o aparelho à conta dela antes de pagar, dando acesso aos créditos | `compra.php`, `Conta::confirmarPedido` | O aparelho só se liga à conta quando o pagamento confirma |
| Pedidos simultâneos furavam as regras (várias prévias grátis, várias trocas, vários vídeos com 1 crédito) | `roteiro.php`, `Conta.php` | Conferir a regra e reservar a vaga acontecem numa transação `BEGIN IMMEDIATE`; a linha nasce com `ok` vazio e conta por 3 minutos (`Conta::VALE`); o crédito do vídeo novo sai antes da IA e volta se a geração falhar |
| Tentativas que falhavam não contavam em nenhum limite, e a troca de cena não tinha freio: dava para gastar IA sem parar | `roteiro.php` | Freios por aparelho e por rede (`TENTATIVAS_HORA`, padrão 15 e 60) e teto diário geral (`LIMITE_GERACOES_DIA`, que existia no `.env` mas tinha deixado de ser usado) |
| O roteiro que volta do navegador na troca ia cru para o prompt, sem limite de tamanho | `roteiro.php` | Refeito campo a campo, com número de cenas, tipos e tamanhos conferidos |
| `tema` e `tom` iam crus para o banco | `roteiro.php` | Só valores conhecidos |
| A troca aceitava cena de tipo errado e falas repetidas | `Roteiro::validar` | Validado |
| Texto com `</conversa>` saía do bloco de dados do prompt | `Roteiro::montarPedido` | Marcações de fechamento removidas |
| A tela do Pix consultava o Asaas a cada 4 s por até 20 min (risco de estourar a cota da API) | `compra.php` | Consulta ao Asaas no máximo a cada 15 s por pedido; o resto lê o banco |
| Pedido sem cobrança no Asaas quebrava a consulta de status | `compra.php` | Ignorado |
| Cartão sem resposta do banco ficava como "falhou" | `compra.php` | Fica "incerto"; o webhook resolve |
| `conta.php` aceitava ações pela URL (GET) | `conta.php` | Só POST com JSON |
| "database is locked" com pedidos ao mesmo tempo | `bootstrap.php` | `busy_timeout` + WAL |
| Erro inesperado devolvia HTML do PHP | `bootstrap.php` | Resposta JSON genérica e registro no log |
| Com a loja aberta, o desafio do Turnstile aparecia atrás da janela e sem receber toque: o botão ficava preso | `robo.js` | O quadro vai para dentro da janela aberta; limite de 2 minutos |
| Se a primeira consulta ao servidor falhasse, o anti-robô nunca mais carregava | `robo.js`, `app.js` | Busca a chave de novo quando falta |
| Navegador com armazenamento bloqueado travava a página inteira | `app.js` | Segue com um número só da visita |
| Pagar e fechar a loja no X não liberava o vídeo | `loja.js` | A compra vale do mesmo jeito |
| Sem cabeçalhos de segurança | `.htaccess` | `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` |
| Hash de IP com sal padrão público | `.env` local | `SAL_IP` próprio (falta pôr um em produção) |

Testado em `tests/revisao.mjs`, pelo servidor local e pelo Apache (pedidos em paralelo de verdade).

## Aplicado na segunda rodada (10/12/2026)

Resumo do que saiu desta lista. Cada item abaixo continua no lugar, marcado como feito, com o que foi feito e o que sobrou.

| Item | Situação |
|---|---|
| P0.1 Vídeo perdido ao voltar do app do banco | Feito e testado no navegador (falta celular de verdade) |
| P0.4 Configuração que falha aberta | Feito |
| P1.2 JSZip, fontes e CSP | Feito; a CSP foi testada só no servidor local de teste |
| P1.3 Custo das tentativas que falham | Feito (sem teste automático: depende de a IA falhar) |
| P1.4 Limpeza e tabela `compras` | Feito; falta cadastrar o cron na Hostinger |
| P1.7 Estorno | Feito, com teste |
| P2 `window.__ultimoVideo`, `alert`/`confirm` | Feito |
| P0.2 Download só no navegador | Decidido: lança assim, para validar |
| P0.3 IP atrás de proxy | Feito para a Cloudflare; falta conferir no ar |
| P1.6 Pagar com e-mail de outra pessoa | Decidido: aceito como está |
| P0.5, P0.6, P1.1, P1.5, P1.8 | Abertos (ver cada um) |

## P0: resolver antes de publicar

### P0.1 A pessoa perde o vídeo ao voltar do app do banco (feito)
- Problema: o roteiro e a conversa lida ficam só na memória. No celular, sair para pagar o Pix no app do banco costuma recarregar a aba. A pessoa volta com o crédito na conta e sem o vídeo que queria liberar. Gerar de novo dá outro roteiro.
- Onde: `app.js` (objeto `estado`), `loja.js`.
- O que fazer: ao mostrar a prévia e a cada troca, guardar no aparelho (IndexedDB) o roteiro, as escolhas, o `video_id`, os números e só as mensagens que o roteiro usa. Ao abrir a página, se houver vídeo guardado, voltar direto para a prévia. Apagar ao trocar de arquivo e depois de 7 dias. Fica tudo no aparelho, mas a página de privacidade precisa citar isso na seção de armazenamento local.
- Pronto quando: gerar prévia, recarregar a aba, a prévia volta igual; pagar e baixar funciona sem reenviar o arquivo.
- Como ficou: `public/assets/js/guardar.js` guarda a prévia no IndexedDB (banco `benvii`, 7 dias, apagada ao ler outro arquivo). `app.js` guarda ao mostrar a prévia e a cada troca (`guardarAtual`) e devolve ao abrir a página (`restaurarVideo`), antes de consultar o saldo com o `video_id`. `loja.js` guarda o código do pedido pendente em `localStorage` (`benvii-pedido`) e, ao abrir a página, pergunta ao servidor de 15 em 15 s (até 10 min) se o pagamento entrou; quando entra, aparece o aviso no topo e o botão vira "Liberar · 1 crédito".
- Diferença em relação ao pedido (aprovada pelo dono em 10/12/2026): além das mensagens que o roteiro usa, fica guardado o trecho inteiro que foi para a IA (até 45 mil caracteres) com as mensagens dele. Sem isso a troca de cena não funciona depois da recarga (o servidor exige a amostra e a cena nova pode citar qualquer mensagem dela), e quem pagou perderia as 3 trocas. Continua tudo só no aparelho. Se o dono preferir guardar menos, o custo é: depois de recarregar, sem trocas.
- Depois da recarga a conversa inteira não está mais na memória: "Ajustar" leva ao envio do arquivo.
- Testado em 375 px no servidor local: recarga devolve a mesma prévia, troca de cena e MP4 funcionam depois da recarga, Pix pago no sandbox depois da recarga é reconhecido sozinho. Falta celular de verdade.
- `privacidade.html` (seções 2, 7 e 8) e o texto de consentimento do `index.html` já citam o que fica no aparelho.

### P0.2 Liberar o download é só no navegador (decidido: aceitar)
- Problema: `previa: false` em `exportarMP4` é uma decisão do JS. Quem abre o console exporta sem marca d'água sem pagar.
- Onde: `app.js` (clique de `#baixar`), `render.js`, `exportar.js`.
- Decisão do dono: aceitar (ticket baixo, público leigo) ou endurecer. Endurecer sem mandar a conversa ao servidor: o servidor devolve um comprovante assinado (HMAC de `video_id` + validade) só para vídeo pago, e o render exige o comprovante para tirar a marca. Não impede quem altera o JS, só sobe a barreira. Registrar a decisão no `BACKLOG.md`.
- Decisão do dono (10/12/2026): lança assim, para validar logo. Registrada no `BACKLOG.md`.

### P0.3 IP real atrás de proxy (feito; conferir no ar)
- Problema: `ipHash()` e o `remoteIp` do Asaas usam `REMOTE_ADDR`. Se a Hostinger ou a Cloudflare ficarem na frente, todo mundo terá o mesmo IP: os limites por rede bloqueiam clientes de verdade e o antifraude do Asaas recebe o IP errado.
- O que fazer: no servidor publicado, conferir o que chega em `REMOTE_ADDR`. Se for proxy, ler o cabeçalho do proxy (`CF-Connecting-IP` ou o da Hostinger) só quando `REMOTE_ADDR` for de uma faixa confiável. Nunca confiar no cabeçalho às cegas.
- Pronto quando: dois aparelhos em redes diferentes geram `ip_hash` diferentes em produção.
- Como ficou: o dono confirmou que a Cloudflare fica na frente. `src/ip.php` (`ipCliente()`) usa `CF-Connecting-IP` só quando `REMOTE_ADDR` está numa faixa da Cloudflare (lista igual à de cloudflare.com/ips em 10/12/2026) ou em `PROXIES_CONFIAVEIS` do `.env`; fora disso, vale o `REMOTE_ADDR`. Usado no hash de IP, no `remoteIp` do Asaas e no Turnstile. Falta a conferência em produção: se a Hostinger tiver proxy próprio entre a Cloudflare e o PHP, a faixa dele entra em `PROXIES_CONFIAVEIS`.

### P0.4 Configuração de produção que falha aberta (feito)
- `MODO_TESTE=1` em produção libera créditos de graça (`acao=teste`) e a chave de teste do Turnstile. `URL_BASE` vazio faz o link do e-mail usar o `Host` do pedido (dá para forjar).
- O que fazer: criar `src/checagem.php` chamado no `bootstrap`: se `URL_BASE` começar com `https://bemvii.com.br` e (`MODO_TESTE=1` ou faltar `TURNSTILE_SECRET`, `ASAAS_WEBHOOK_TOKEN`, `SAL_IP`, `SMTP_HOST`), responder 503 e registrar no log. Em `urlBase()`, sem `URL_BASE` e fora do modo de teste, lançar erro em vez de usar o `Host`.
- Pôr `SAL_IP` e `TENTATIVAS_HORA` na lista de produção do `BACKLOG.md`. Definir `LIMITE_GERACOES_DIA` pelo orçamento (cada vídeo custa perto de US$ 0,13).
- Como ficou: `src/checagem.php` (`checarConfiguracao()`, chamado no `bootstrap.php` logo depois de ler o `.env`) responde 503 em toda a API e registra no log só o nome do que falta. `urlBase()` (`src/Email.php`) lança erro sem `URL_BASE` fora do modo de teste; o aviso de pagamento não derruba a confirmação se isso acontecer (o crédito entra, o e-mail não sai e o erro vai para o log). A lista do `BACKLOG.md` já tinha `SAL_IP`, `TENTATIVAS_HORA` e `LIMITE_GERACOES_DIA`.
- Limite conhecido: a checagem só dispara quando `URL_BASE` começa com `https://bemvii.com.br`. Produção sem `URL_BASE` e com `MODO_TESTE=1` não é pega por ela. O valor de `LIMITE_GERACOES_DIA` é decisão do dono (orçamento).

### P0.5 Páginas legais e o que o site faz de verdade
- `privacidade.html` e `termos.html` têm 9 pontos `[PREENCHER]` e o aviso de minuta. Precisam de advogado.
- A política diz que não há ferramenta de análise. Se GA e Clarity entrarem (ver `docs/MEDICAO.md`), a política e o aviso de consentimento entram juntos, no mesmo dia.
- Falta citar: `SAL_IP`/hash de IP, tabela `erros` (mensagem técnica e navegador), prazo dos links de entrada.
- A política promete apagar ou tornar anônimos, em 6 meses, o identificador do aparelho, o hash de IP e as métricas da IA. O dono decidiu ignorar por ora (10/12/2026). O código ainda não faz isso (`geracoes`, `aparelhos`, `pedidos.ip_hash`): ou a rotina `src/limpeza.php` passa a fazer, ou o texto muda. Cuidado: `geracoes.dispositivo` é o que impede a segunda prévia grátis e prova de quem é o vídeo.

### P0.6 Não subir a pasta `data/` local
- `data/` tem o banco de testes, `payload.json`, `resp.json`, `server.log` e e-mails de teste. Na publicação, criar `data/` vazia no servidor, com permissão de escrita e o `.htaccess` de bloqueio. Conferir por fora que `/data/benvii.sqlite` e `/.env` respondem 403.

## P1: logo depois de publicar

### P1.1 Dados de cartão passam pelo nosso servidor
- `compra.php` recebe número e CVV e repassa ao Asaas. Não grava nem registra, mas isso põe o servidor no escopo mais pesado do PCI.
- O que fazer: avaliar a tokenização do Asaas feita direto do navegador, ou o checkout hospedado do Asaas para cartão. Enquanto isso, garantir que o log de acesso e de erro do PHP nunca registra corpo de pedido.
- Situação (10/12/2026): o dono não sabe se a conta permite; dá para testar pelo MCP do Asaas, que não estava disponível na sessão da revisão.

### P1.2 Bibliotecas e fontes de fora (feito)
- JSZip vem do cdnjs sem conferência de integridade (`app.js`, `lerArquivo`). A página lida com conversa privada e cartão.
- O que fazer: copiar o JSZip para `assets/vendor/` (como o mp4-muxer). Servir as fontes Baloo 2 e Nunito do próprio site (tira o Google Fonts da lista de terceiros da política). Depois, pôr uma `Content-Security-Policy` no `.htaccess` liberando só o próprio site, `challenges.cloudflare.com` e os domínios de medição.
- Como ficou: `assets/vendor/jszip.min.js` (JSZip 3.10.1, hash conferido com o publicado pelo cdnjs); `assets/fonts/*.woff2` + `assets/css/fontes.css` (Baloo 2 e Nunito, latin e latin-ext, licença OFL) nos três HTML; Google Fonts saiu da política e do `llms.txt`. A `Content-Security-Policy` está no `.htaccess` e libera o próprio site, `challenges.cloudflare.com` (script e quadro), GA4 e Clarity (script, conexão e imagem). `style-src` tem `'unsafe-inline'` por causa dos atributos `style` do HTML.
- A CSP bloqueia script embutido no HTML: todo script novo precisa ser arquivo. `privacidade.html` e `termos.html` ganharam, na instalação da medição, um `<script type="module">` embutido que a CSP recusa; a sessão da medição foi avisada para trocar por arquivo.
- Para testar a CSP sem Apache: `php -S localhost:8092 tests/servidor-csp.php` (serve `public/` com os cabeçalhos do `.htaccess`). Testado ali em 375 px: fontes, leitura de .zip, Turnstile, sem erro no console na página principal. Falta conferir na Hostinger (`mod_headers`) e com GA4/Clarity ligados de verdade.

### P1.3 Custo das tentativas que falham não é registrado (feito)
- `Roteiro::gerar` lança erro depois de gastar tokens e o uso se perde: a linha fica com custo zero.
- O que fazer: lançar uma exceção própria que carrega `uso` e `tentativas`; `roteiro.php` grava esses números também na falha.
- Como ficou: `RoteiroFalhou` (em `src/Roteiro.php`) leva `uso` e `tentativas`; sai na recusa, no roteiro inválido depois de 2 tentativas e quando a chamada à IA cai depois de uma tentativa já paga. `roteiro.php` grava tokens e custo na linha com `ok = 0`. Sem teste automático (precisa a IA falhar).

### P1.4 Limpeza e vida dos dados (feito; falta o cron)
- `entradas` (links de entrada) e `erros` crescem para sempre; `pedidos` em `criando`/`falhou` também. A tabela `compras` em `bootstrap.php` não é mais usada.
- O que fazer: rotina diária (cron da Hostinger chamando um script em `src/`, não em `public/`) que apaga entradas vencidas há mais de 30 dias e erros com mais de 90. Tirar a criação de `compras`. Os prazos escolhidos entram na política de privacidade.
- Backup: cópia diária do SQLite (`.backup`), porque ele guarda os créditos pagos.
- Como ficou: `src/limpeza.php` (só roda pela linha de comando) apaga links de entrada vencidos há mais de 30 dias, erros com mais de 90 dias e pedidos `criando`/`falhou` sem cobrança com mais de 30 dias; faz a cópia do banco em `data/backup/benvii-AAAAMMDD.sqlite` (`VACUUM INTO`) e mantém as 7 mais recentes. A criação de `compras` saiu do `bootstrap.php`, que também apaga a tabela antiga se estiver vazia. Os prazos estão na seção 8 de `privacidade.html`.
- Falta: cadastrar na Hostinger o cron diário `php /caminho/do/site/src/limpeza.php`. A cópia fica no mesmo servidor; uma cópia fora dele (baixar de tempos em tempos) é decisão do dono.

### P1.5 Conta do Asaas reaproveita o primeiro cliente
- A conta guarda um `asaas_cliente`. Uma segunda compra com o mesmo e-mail e outro CPF ou nome usa o cliente antigo.
- O que fazer: se o CPF informado for diferente do cliente guardado, criar outro cliente no Asaas para essa cobrança (sem guardar CPF: comparar consultando o cliente no Asaas).

### P1.6 Quem paga com o e-mail de outra pessoa entra na conta dela (decidido: aceitar)
- Depois da correção, o vínculo exige pagamento. Ainda assim, quem paga R$ 14,90 usando o e-mail de alguém passa a ver o saldo daquela conta.
- Decisão do dono: aceitar (custa dinheiro e rende no máximo os créditos que sobraram) ou, quando a conta já existir e o aparelho não for dela, creditar sem ligar o aparelho e pedir o link do e-mail. A segunda opção protege mais e atrapalha quem compra de novo em outro celular.
- Decisão do dono (10/12/2026): aceitar como está.

### P1.7 Estorno e chargeback (feito)
- O webhook tira os créditos no estorno e o saldo pode ficar negativo. Falta avisar a pessoa por e-mail e falta teste.
- O que fazer: teste em `tests/revisao.mjs` simulando `PAYMENT_REFUNDED` com o token do webhook; e-mail curto de estorno.
- Como ficou: no webhook (`public/api/asaas.php`), só o aviso que encontra o pedido como `pago` tira os créditos, dentro de uma transação; aviso repetido não tira em dobro nem manda outro e-mail. `avisarEstorno()` em `src/Email.php` manda o e-mail curto. `tests/revisao.mjs` (bloco 6) cobre: token errado (401), pagamento repetido, estorno, estorno repetido, e-mail único e vídeo novo barrado com saldo negativo.
- Obs.: `REFUND_REQUESTED` e os estados de chargeback em disputa já contam como estorno (regra que já existia em `Asaas::normalizar`): o crédito sai no pedido de estorno, antes de o dinheiro voltar.

### P1.8 Tempo de resposta denuncia se o e-mail tem conta
- `conta.php` `recuperar` envia o e-mail dentro do pedido: a resposta demora mais quando a conta existe.
- O que fazer: responder primeiro e enviar depois (`fastcgi_finish_request()` quando existir), ou enfileirar.

## P2: qualidade e manutenção

- Sem repositório git. Criar, com `.gitignore` já existente, antes de outra rodada de mudanças por várias sessões.
- Feito: `window.__ultimoVideo` saiu de `app.js`.
- Feito: `alert()` e `confirm()` saíram de `app.js`. Erros de troca e de vídeo aparecem em `#erro-previa`; o uso de crédito é confirmado na caixa `#confirmar-credito`, dentro do passo da prévia.
- `app.js` tem 430 linhas com arquivo, escolhas, prévia, conta e download juntos. Separar `conta.js` e `baixar.js` quando for mexer.
- `precoModelo()` em `bootstrap.php` tem preços fixos: conferir com a tabela atual da Anthropic e anotar a data.
- Acessibilidade: conferir foco visível e leitura da loja com leitor de tela; o canvas da prévia não tem descrição textual (a lista de cenas cumpre parte disso).
- Testes que faltam: link de entrada (uso único, vencido), limites por hora, Turnstile com chave real (ação e domínio errados, token repetido). O webhook (token errado, pago repetido, estornado) já está em `tests/revisao.mjs`.
- Imagem de compartilhamento (`og:image`) ainda não existe.
- Upload no Android segue ruim (ver `BACKLOG.md`).

## Não foi verificado

- Celular de verdade: salvar vídeo no iPhone e no Android, e a volta do app do banco (a prévia guardada foi testada só no navegador do computador, em 375 px; o Safari do iPhone em modo privado pode recusar o IndexedDB, e aí a prévia simplesmente não volta).
- A `Content-Security-Policy` na Hostinger e com GA4/Clarity ligados.
- Entrega real de webhook do Asaas e envio real de e-mail (SMTP ainda vazio).
- Turnstile com chave real.
- Comportamento na Hostinger: tempo máximo de execução, `mod_headers`, permissão de escrita em `data/`, WAL no disco deles.
