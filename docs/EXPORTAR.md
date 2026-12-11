# Como a conversa chega ao bemvii: opções para reduzir o atrito

Dezembro de 2026. Estudo para decidir o que mudar no passo 1 antes do lançamento.

**Feito em 11/12/2026:**
- todo o "Já" da recomendação: leitura parcial do .zip, instrução do Android com Drive e menu ☰ (e Gmail como alternativa), iPhone com "No Meu iPhone" e "Recentes", aviso de que exportação com mídia serve, `multiple` no seletor, mensagem por tipo de arquivo errado e eventos do funil do arquivo (`docs/MEDICAO.md`);
- adiantado do "Depois": o PWA com Share Target no Android (opção 4). Arquivos: `public/manifest.webmanifest`, `public/sw.js`, ícones em `public/assets/img/app-*.png`, regra `/compartilhar` no `.htaccess`, cartão "Instalar o bemvii" e leitura do arquivo compartilhado em `app.js`. O service worker só intercepta o POST de `/compartilhar`; não guarda páginas em cache.

## Onde estamos

Hoje a pessoa precisa:

1. abrir a conversa no WhatsApp;
2. achar **Exportar conversa** (no Android: ⋮ › Mais › Exportar conversa; no iPhone: toque no nome › Exportar conversa);
3. escolher **Sem mídia**;
4. escolher para onde mandar o arquivo (Drive, Arquivos, e-mail…);
5. voltar ao navegador, abrir o bemvii e tocar em "Escolher a conversa exportada";
6. achar o arquivo no seletor.

Os passos 1 a 3 são do WhatsApp e não dá para pular. **O atrito que dá para cortar está nos passos 4 a 6**: o arquivo vai parar num lugar que a pessoa não lembra e ela tem de achá-lo de novo. É aí que a maioria desiste.

O que já existe no código e ajuda:

- a aba de instruções já abre em iPhone ou Android conforme o aparelho (`app.js`, `mostrarSO`);
- o seletor de arquivo não tem `accept`, então o Android mostra arquivos sem extensão;
- dá para arrastar o arquivo no computador;
- a outra sessão está trocando o JSZip por uma leitura parcial (`zip.js`): lê só o diretório central e descompacta só o `.txt`, com `DecompressionStream('deflate-raw')`. Isso resolve o `.zip` com mídia de centenas de MB no iPhone.

## O que a documentação atual diz (conferido em 11/12/2026)

- **Exportar no WhatsApp** ([Central de Ajuda, iPhone](https://faq.whatsapp.com/1180414079177245/?cms_platform=iphone&locale=pt_BR), [Android](https://faq.whatsapp.com/1180414079177245/?cms_platform=android&locale=pt_BR)):
  - Android: ⋮ › **Mais** › **Exportar conversa** › **Sem mídia** ou **Incluir mídia**, depois escolher o app (a página cita Quick Share, Gmail).
  - iPhone: tocar no **nome** › **Exportar conversa** › **Com todas as mídias**, **Com as mídias selecionadas…** ou **Sem mídia**, depois o destino (a página cita **Mensagem**, **Salvar em Arquivos**, **Notas**). O iPhone gera **.zip** sempre.
  - **WhatsApp Web e Desktop também exportam** ([página padrão](https://faq.whatsapp.com/1180414079177245)): ⋮ › Exportar conversa › **Todas as mensagens** ou **Intervalo de datas personalizado** › Exportar. Sai um **.zip sem mídia**. Isso é novo e útil (ver opção 8).
  - A Central de Ajuda não informa mais limite de mensagens. Não dá para prometer "a conversa inteira" em conversas muito longas.
- **Web Share Target** ([MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/share_target), [Chrome](https://developer.chrome.com/docs/capabilities/web-apis/web-share-target), [caniuse](https://caniuse.com/mdn-manifests_webapp_share_target)):
  - só funciona com o PWA **instalado**;
  - arquivos exigem `method: "POST"`, `enctype: "multipart/form-data"` e `params.files` com `accept` (MIME **e** extensão);
  - o POST pode ir ao servidor **ou** ser interceptado pelo service worker. Para a nossa promessa de privacidade, tem de ser o service worker;
  - suporte: Chrome Android e Samsung Internet sim. **Safari iOS não** (nenhuma versão até 27.2). Firefox Android não.
- **Atalhos do iOS** ([guia da Apple](https://support.apple.com/guide/shortcuts/run-a-shortcut-from-another-app-apd163eb9f95/ios), [tipos de entrada](https://support.apple.com/guide/shortcuts/input-types-apd7644168e1/ios), [compartilhar atalhos](https://support.apple.com/guide/shortcuts/share-shortcuts-apdf01f8c054/ios)): um atalho pode aparecer na folha de compartilhamento e receber **Arquivos** (inclusive .zip). Ele se instala por link do iCloud com "Obter Atalho". A Apple não documenta um jeito de entregar um arquivo a uma página web, a não ser por URL (ação Abrir URL).
- **Termos do WhatsApp** ([Termos de Serviço](https://www.whatsapp.com/legal/terms-of-service)): proíbem, "diretamente ou por meios automatizados", coletar informações de usuários de forma não autorizada, criar software que funcione como o serviço para terceiros sem autorização e uso não pessoal sem autorização.
- **API oficial (Cloud API)** ([preços](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing), [provedores de IA](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/ai-providers)): mensagem do usuário para a empresa não é cobrada; há 1.000 mensagens de serviço grátis por mês por número e cobrança acima disso desde 01/10/2026. A regra de 2026 sobre IA vale para "assistentes de IA de uso geral", não para um bot de tarefa única como o nosso. Não li a página de recebimento de mídia nem as Business Solution Terms completas.

## As opções

Legenda do esforço: **P** = horas, **M** = um a dois dias, **G** = uma semana ou mais.

### 1. Instruções guiadas por aparelho, com imagens

O que é: trocar a lista de texto por 3 ou 4 quadros (prints ou um GIF/vídeo curto de 5 a 8 s) do WhatsApp em português, com o botão a tocar destacado. Junto, dizer **onde salvar** de um jeito que a pessoa ache depois:

- **iPhone:** Exportar conversa › Sem mídia › **Salvar em Arquivos** › **No Meu iPhone** › Salvar. No seletor do Safari, o arquivo aparece em **Recentes**. Dizer isso explicitamente ("vai aparecer em Recentes").
- **Android:** a folha de compartilhamento varia por aparelho, e a instrução atual ("toque em Drive ou Arquivos") falha em parte deles. Num Android testado em 11/12/2026, a folha ("Compartilhando 1 arquivo", sem extensão visível) mostrou: contatos recentes, Quick Share, WhatsApp, **Drive**, WhatsApp Business, Claude, Bluetooth e **Gmail**. **Não havia "Arquivos"** nem opção de salvar no aparelho. Conclusões:
  - o caminho que aparece em todo Android com conta Google é o **Drive**: Exportar conversa › Sem mídia › **Drive** › Salvar. No bemvii, o seletor do Android mostra o Drive no menu lateral (☰). A instrução precisa dizer isso, porque o seletor abre em "Recentes" e o arquivo do Drive não está lá;
  - alternativa: **Gmail para si mesmo** e, no bemvii, escolher o anexo baixado (fica em Downloads);
  - **não recomendar** "mandar para Você no WhatsApp": o arquivo fica dentro do WhatsApp e o seletor do navegador não chega nele com facilidade;
  - tirar "Arquivos" da instrução ou deixar como "se aparecer".
  Ainda vale testar Samsung e Xiaomi, que costumam ter o próprio app de arquivos na folha.

| | |
|---|---|
| Ganho | Médio a alto. Não tira passo, mas tira a dúvida que faz desistir ("cadê o arquivo?"). |
| Aparelhos | Todos. |
| Esforço | **P/M**: tirar prints, otimizar (WebP, menos de 60 KB cada), trocar o HTML. Sem JS novo; a detecção já existe. |
| Privacidade | Nenhum impacto. |
| Riscos | O WhatsApp muda telas e nomes; revisar a cada poucos meses. Prints não podem mostrar conversa real nem número de ninguém. |

Também vale um **link "Abrir o WhatsApp"** (`whatsapp://` ou `https://wa.me/`) no celular, para encurtar o passo 1. Isso abre o app na lista de conversas, não numa conversa específica, mas tira a volta pela tela inicial.

### 2. Aceitar o que a pessoa já tiver

O que é: não punir quem errou a opção. Casos:

- **.zip com mídia** (o mais comum no iPhone, porque "Com todas as mídias" vem primeiro): coberto pela leitura parcial em `zip.js`. Faltando: mensagem de progresso e não mostrar erro "exporte de novo" quando der certo.
- **`_chat.txt` solto** (quem abriu o .zip no app Arquivos): já funciona.
- **.zip do WhatsApp Web/Desktop**: confirmar que o parser entende o formato de data e hora desse export. Testar com um arquivo real.
- **Export de grupo:** o parser já lê vários nomes; confirmar que linhas de sistema ("Fulano adicionou Ciclano", "mudou o nome do grupo", "Mensagens apagadas") não viram falas e que a escolha de quem aparece no vídeo funciona com 5+ pessoas.
- **Várias partes:** o WhatsApp não divide o export em partes. Quem tiver "partes" juntou à mão; não vale o esforço.
- **Vários arquivos ao mesmo tempo** (o .zip e o .txt, ou fotos junto): aceitar `multiple` no input e escolher o maior `.txt`/`.zip` em vez de usar só o primeiro.
- **Arquivo errado** (foto, PDF, áudio `.opus`): mensagem específica ("Isso é uma foto. A conversa é um arquivo .zip ou .txt; veja como exportar").
- **Conversa de outro idioma ou com data em formato inglês:** o parser já cobre pt-BR e en.

| | |
|---|---|
| Ganho | Alto para quem já errou. Cada erro hoje é desistência. |
| Aparelhos | Todos. |
| Esforço | **P** por caso, a maior parte já em andamento na outra sessão. |
| Privacidade | Nenhum impacto: continua tudo no navegador. Com mídia, a mídia nem é lida. |
| Riscos | .zip muito grande no Android antigo: a leitura parcial evita estourar a memória. Precisa de testes com arquivos reais (iPhone com mídia, Android, Desktop, grupo). |

### 3. Colar o texto

O que é: um campo "ou cole aqui as mensagens". No WhatsApp a pessoa seleciona várias mensagens e toca em **Copiar**.

| | |
|---|---|
| Ganho | Alto para quem não quer lidar com arquivo, mas o resultado é pior: só o trecho copiado, sem os números da conversa toda (total de mensagens, quem fala mais, palavra preferida). |
| Aparelhos | **Android**: copiar várias mensagens traz data, hora e nome em cada linha. **iPhone**: o WhatsApp não tem cópia de várias mensagens com nome e hora do mesmo jeito; o resultado precisa ser testado e talvez venha só o texto. **Computador (WhatsApp Web)**: copiar seleção funciona. |
| Esforço | **M**: um `<textarea>`, um parser para o formato copiado (diferente do export) e um modo "estatísticas parciais" no vídeo. |
| Privacidade | Igual ao arquivo: lido no navegador. Cuidado para o campo não ser gravado em `localStorage` além do que a política já diz, nem enviado em log de erro. |
| Riscos | Vídeo mais pobre. Gente colando a conversa toda (MBs) num textarea trava o Safari. Fica bom como **plano B**, não como caminho principal. |

### 4. Compartilhar direto do WhatsApp para o site (Web Share Target, Android)

O que é: transformar o bemvii em PWA instalável (manifest + service worker) com `share_target`. Depois de instalado, o bemvii aparece na folha de compartilhamento do Android ao exportar: Exportar conversa › Sem mídia › **bemvii**, e o site abre já lendo a conversa.

Para manter a promessa de privacidade, o **service worker intercepta o POST**, guarda o arquivo no Cache ou no IndexedDB **do aparelho** e redireciona (303) para a página, que lê dali. O arquivo nunca chega ao PHP. O `action` precisa apontar para uma rota que, se o service worker falhar, **não aceite o corpo** no servidor (devolver 303 sem ler, ou nem existir no PHP), e isso precisa estar documentado.

| | |
|---|---|
| Ganho | Muito alto **depois de instalado**: tira os passos 4 a 6 inteiros. No Android testado, apps instalados (o Claude, por exemplo) aparecem na mesma folha do export; é ali que o bemvii apareceria, ao lado de Drive e Gmail. O problema é que instalar já é um passo, e quem vai fazer um vídeo só uma vez não instala. Ganho real: quem volta (segundo vídeo, presente para outra pessoa) e quem instala porque pedimos *antes* de exportar ("Instale o bemvii e ele aparece quando você exportar"). |
| Aparelhos | Chrome Android e Samsung Internet. **Não funciona no iPhone** (Safari não suporta share_target). Firefox Android não. |
| Esforço | **M**: `manifest.webmanifest`, ícones, `sw.js` sem build (JS puro), registro no `app.js`, IndexedDB para passar o arquivo, um botão "Instalar" com `beforeinstallprompt`. Hostinger serve arquivos estáticos sem problema; o service worker exige HTTPS (já temos) e precisa ficar na raiz (`/sw.js`) para cobrir o site. |
| Privacidade | Mantida, desde que o service worker trate o POST. Se ele não estiver ativo (primeira visita, atualização), o POST cairia no servidor: tratar isso no PHP sem ler nem gravar o corpo. Vale uma linha na política ("quando você compartilha pelo app instalado, o arquivo continua só no seu aparelho"). |
| Riscos | Service worker com cache errado deixa gente presa numa versão velha do site: cachear só o mínimo, ou nada, e usar o SW só para o share target. O `accept` precisa listar MIME e extensão (`text/plain`, `application/zip`, `.txt`, `.zip`); alguns aparelhos mandam `application/octet-stream`, então incluir esse também e validar pelo conteúdo, como o `ehZip` já faz. A metade iPhone do público não ganha nada. |

### 5. Atalho do iOS (Shortcuts)

O que é: um atalho "Fazer vídeo no bemvii" instalado por link do iCloud, que aparece na folha de compartilhamento ao exportar. O problema é entregar o arquivo ao site **sem passar pelo servidor**. Os caminhos possíveis:

- **a. Copiar e abrir.** O atalho extrai `_chat.txt` do .zip (ação Extrair Arquivo), copia o texto para a área de transferência e abre `bemvii.com.br/?colar`. O site lê com `navigator.clipboard.readText()`; o Safari mostra um botão "Colar" que a pessoa toca. É o caminho mais provável de funcionar, mas a cópia de vários MB e o toque em "Colar" precisam ser testados.
- **b. Texto no fragmento da URL** (`#…`, que o navegador não envia ao servidor), em Base64. Conversas longas dão URLs de vários MB; é quase certo que falha. Descartar.
- **c. Enviar por POST ao servidor** com "Obter Conteúdo do URL". Quebra a promessa. Descartar.

| | |
|---|---|
| Ganho | Baixo na prática: a pessoa precisa instalar um atalho (link do iCloud › Obter Atalho, às vezes autorizar), coisa que pouca gente faz para usar uma vez. A Apple não documenta a passagem de arquivo para página web. |
| Aparelhos | Só iPhone com o app Atalhos (vem instalado, mas há quem tenha apagado). |
| Esforço | **M**: montar e manter o atalho, testar em versões do iOS, mais o modo "colar" do site (opção 3). |
| Privacidade | Mantida no caminho (a). O texto passa pela área de transferência do iPhone, que outros apps podem ler (o iOS avisa). |
| Riscos | Instalar atalho de terceiro assusta e parece golpe para o público geral. Cada versão do iOS pode mudar comportamento. Não recomendo antes do lançamento. |

### 6. Enviar o arquivo por e-mail para o bemvii

O que é: a pessoa manda o export para `conversa@bemvii.com.br` e recebe um link.

| | |
|---|---|
| Ganho | Médio: "mandar por e-mail" é familiar, e o Gmail aparece na folha de compartilhamento do Android. |
| Aparelhos | Todos. |
| Esforço | **M/G**: caixa de entrada com processamento (pipe do e-mail para PHP na Hostinger ou um serviço de entrada), ler o anexo, guardar até a pessoa abrir o link, apagar. |
| Privacidade | **Quebra a promessa.** A conversa inteira passa a ser lida no servidor e fica guardada, pelo menos na caixa de e-mail e até ser processada. A política teria de mudar ("a conversa é lida no aparelho"), e o dado passa a ser tratado por nós, com base legal, prazo e segurança próprios. |
| Riscos | Vira a maior responsabilidade LGPD do produto, por um ganho que a opção 1 entrega quase igual. **Descartar.** |

Variante sem conflito, que já está na página: **mandar o arquivo para o próprio e-mail** e abrir o anexo no celular ou no computador. Mantém o arquivo longe do nosso servidor. Pode ganhar destaque como caminho alternativo nas instruções.

### 7. Bot no WhatsApp com a API oficial

O que é: a pessoa encaminha o export para o número do bemvii; o bot recebe o arquivo e devolve um link.

| | |
|---|---|
| Ganho | Alto em tese: o WhatsApp aparece na própria folha de compartilhamento do export. |
| Aparelhos | Todos. |
| Esforço | **G**: conta Business verificada, Cloud API, webhook em PHP, baixar a mídia, processar no servidor, entregar o resultado. |
| Privacidade | **Quebra a promessa.** O arquivo inteiro chega ao nosso servidor (e fica na infraestrutura da Meta pelo tempo dela). Seria preciso reescrever a política e assumir a guarda da conversa de terceiros (a outra pessoa da conversa não consentiu nada). |
| Riscos | Custo por mensagem acima da franquia, dependência de aprovação da Meta e das regras sobre IA no WhatsApp Business, e a mesma responsabilidade LGPD da opção 6. **Descartar** para o lançamento. |

### 8. Exportar pelo WhatsApp Web ou Desktop (oficial)

O que é: o próprio WhatsApp Web/Desktop agora exporta conversa em .zip, com **intervalo de datas**. No computador, o arquivo cai em Downloads e dá para arrastar para o bemvii.

| | |
|---|---|
| Ganho | Alto para quem está no computador: arquivo em Downloads, arrastar e soltar. O intervalo de datas ajuda conversas enormes ("só este ano"). |
| Aparelhos | Computador com WhatsApp Web ou Desktop. O público é de celular, mas parte faz no notebook, e o vídeo baixado vai para o celular por WhatsApp/AirDrop. |
| Esforço | **P**: uma terceira aba "Computador" nas instruções e testar o formato do .zip no parser. |
| Privacidade | Nenhum impacto. |
| Riscos | Recurso novo; o formato pode variar. A pessoa precisa levar o MP4 para o celular para postar no Story. |

### 9. Ler o WhatsApp Web por nós (QR code, bibliotecas não oficiais, extensão)

O que é: a pessoa escaneia um QR no bemvii (Baileys, whatsapp-web.js) ou instala uma extensão que lê a conversa.

**Descartar.** Exige login da pessoa num serviço nosso, dá acesso a **todas** as conversas dela, viola os Termos do WhatsApp (meios automatizados, coleta não autorizada, cliente que imita o serviço) e pode levar ao banimento do número dela. É exatamente o contrário da promessa de privacidade.

## Comparação

| Opção | Ganho | iPhone | Android | Esforço | Privacidade |
|---|---|---|---|---|---|
| 1. Instruções com imagens e "onde salvar" | médio/alto | sim | sim | P/M | igual |
| 2. Aceitar o que vier | alto (para quem errou) | sim | sim | P | igual |
| 3. Colar texto | médio (vídeo pior) | a testar | sim | M | igual |
| 4. Share Target (PWA) | muito alto se instalado | **não** | sim | M | igual, com SW correto |
| 5. Atalho do iOS | baixo | sim | não | M | igual no caminho (a) |
| 6. E-mail para o bemvii | médio | sim | sim | M/G | **quebra** |
| 7. Bot oficial | alto | sim | sim | G | **quebra** |
| 8. Aba "Computador" | alto no PC | — | — | P | igual |
| 9. Ler WhatsApp Web por nós | — | — | — | — | **viola termos** |

## Recomendação, em ordem

### Já (esta semana)

1. **Terminar a opção 2.** A leitura parcial do .zip (outra sessão) é o maior ganho imediato: aceitar o .zip com mídia do iPhone sem erro. Junto, mensagens de erro por tipo de arquivo e `multiple` no input.
2. **Corrigir a instrução do Android:** trocar "toque em Drive ou Arquivos" por "toque em **Drive** e salve. Aqui, toque no botão, abra o menu ☰ e escolha Drive". "Arquivos" não aparece em todo aparelho (não apareceu no Android testado).
3. **Reescrever as instruções do iPhone dizendo onde salvar e onde achar:** "Salvar em Arquivos › No Meu iPhone › Salvar. Aqui, toque no botão e o arquivo estará em Recentes." E avisar que **qualquer opção de mídia serve**, para quem já tocou em "Com todas as mídias" não voltar.
4. **Medir onde cai.** Já existe `file_selected`. Faltam eventos para "abriu as instruções", "trocou de aba" e erro por `motivo` (zip_load, zip_no_txt, formato não reconhecido), para saber se o problema é exportar, achar ou ler.

### Antes do lançamento

5. **Instruções com imagens (opção 1)**: 3 ou 4 prints por aparelho, sem dados reais, e o atalho "Abrir o WhatsApp". Testar o caminho do Android em Samsung, Motorola e Xiaomi para confirmar que o Drive (com o menu ☰ do seletor) funciona em todos e que o Gmail para si serve de alternativa.
6. **Aba "Computador" (opção 8)** com o export do WhatsApp Web/Desktop, depois de confirmar que o parser lê esse .zip.
7. **Testes com arquivos reais**: iPhone com e sem mídia, Android, Desktop, grupo com 5+ pessoas, conversa curta (< 50 mensagens) e muito longa (anos).

### Depois do lançamento, conforme os números

8. **PWA com Share Target no Android (opção 4)**, se os dados mostrarem gente voltando para um segundo vídeo ou muitas desistências entre "abriu instruções" e "escolheu arquivo" no Android. Service worker mínimo, só para o share target, e o POST nunca lido no PHP.
9. **Colar texto (opção 3)** como plano B, depois de testar o que o WhatsApp do iPhone copia.
10. **Atalho do iOS (opção 5)**: só se o iPhone for o gargalo e a opção 1 não resolver. Antes, provar em teste que o caminho "copiar e colar" funciona com conversas grandes.

### Não fazer

- E-mail para o bemvii (6) e bot oficial (7): trocam a principal promessa do produto por um ganho que as opções 1, 2 e 8 entregam quase igual.
- Ler o WhatsApp Web por nós (9): viola os termos e expõe todas as conversas da pessoa.

## Pendências de verificação

- Formato do .zip exportado pelo WhatsApp Web/Desktop (data, hora, nomes) contra `parser.js`.
- O que o WhatsApp do iPhone e do Android coloca na área de transferência ao copiar várias mensagens.
- Suporte a `DecompressionStream('deflate-raw')` em Safari iOS: o recurso existe desde o iOS 16.4, mas a tabela de `deflate-raw` não ficou clara na consulta; o `suportaLeituraParcial()` da outra sessão já cobre o caso de não haver suporte.
- Se a "privacidade avançada da conversa" do WhatsApp bloqueia exportar (não encontrei na Central de Ajuda). Se bloquear, a instrução precisa dizer como desligar.
