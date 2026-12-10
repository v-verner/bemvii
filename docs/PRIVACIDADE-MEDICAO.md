# Proposta: política de privacidade com cookies de medição (GA4 e Clarity)

> **Nome da marca (10/12/2026):** a marca passou a ser **bemvii** (domínio bemvii.com.br). Os nomes técnicos continuam `benvii` de propósito, porque a pessoa não os vê e trocá-los quebraria o que já está gravado: chaves do navegador (`benvii-dispositivo`, `benvii-pedido`, `benvii-medicao`, `benvii-medicao-teste` e o IndexedDB `benvii`), o padrão de `SAL_IP`, o banco `benvii.sqlite` e as cópias `benvii-AAAAMMDD.sqlite`, a chave de deploy `benvii_deploy`, logs, a função `__benviiTurnstile` e o User-Agent `benvii/1.0` do Asaas. Onde este documento diz "benvii" como nome do produto, leia bemvii.

**Aplicada em 10/12/2026** em `public/privacidade.html` (versão 1.1) e `public/llms.txt`, com aprovação do dono. Continua sujeita a revisão jurídica. Nos prazos, a página usa os tetos: até 14 meses no Google Analytics e até 13 meses no Clarity.
Data da proposta: 10/12/2026. Ao publicar, a política passa para a versão 1.1, com nova data de vigência.

Ordem de publicação: o código de medição (`public/assets/js/medir.js`, com os IDs preenchidos) e esta mudança de texto
sobem **juntos**. A política atual promete que cookies de análise só entram depois de ela ser atualizada (seção 7,
último parágrafo); subir o código antes do texto quebra essa promessa.

## 1. Mapeamento do tratamento novo

| Finalidade | Dados | Titulares | Base legal | Terceiro | País | Prazo |
|---|---|---|---|---|---|---|
| Medir o uso do site (onde as pessoas travam, quantas chegam à prévia e à compra) | Páginas e botões usados, opções escolhidas (tema, tom, formato, duração), faixas de tamanho da conversa, etapas da compra, pacote, valor e código aleatório do pedido, tipo de aparelho e navegador, cidade aproximada (a partir do IP), identificador em cookie | Visitantes que aceitaram | Consentimento (art. 7º, I) | Google (Google Analytics 4) | Estados Unidos e outros países | **[a validar: 2 ou 14 meses, conforme a configuração da propriedade]** |
| Ver gravações anônimas de navegação para achar pontos de travamento | Movimentos, toques, rolagem e a estrutura das telas, com textos e campos mascarados; tipo de aparelho e navegador; país; identificador em cookie | Visitantes que aceitaram | Consentimento (art. 7º, I) | Microsoft (Clarity) | Estados Unidos e outros países | **[a validar: prazo de guarda das gravações no Clarity, em regra 30 dias]** |

O que **não** entra na medição, por construção do código: texto da conversa, nomes, nome do arquivo, pedido livre,
e-mail, CPF, cartão, o identificador do aparelho (`benvii-dispositivo`) e o link de entrada. Um filtro no próprio
site descarta qualquer valor com "@", com 5 ou mais dígitos ou com mais de 40 letras. Nas gravações, o painel da
conversa e a janela de compra são mascarados.

## 2. Trecho atual → problema → redação sugerida

### 2.1 Resumo (topo)

Atual: "Não usamos cookies de rastreamento nem ferramentas de análise de audiência. Não vendemos dados."

Problema: deixa de ser verdade com GA4 e Clarity.

Sugestão:

> Só com a sua permissão, usamos cookies de medição (Google Analytics e Microsoft Clarity) para entender onde o site trava. A sua conversa, o seu nome, o seu e-mail e os dados de pagamento nunca entram nessa medição. Não usamos cookies de anúncio. Não vendemos dados.

### 2.2 Seção 4, tabela de finalidades (linha nova)

> | Medir o uso do site e achar pontos de travamento | Dados de navegação sem identificação direta: telas e botões usados, opções escolhidas, etapas da compra, tipo de aparelho e identificadores em cookies | Consentimento (art. 7º, I), dado no aviso de cookies e revogável a qualquer momento em "Preferências de cookies" |

### 2.3 Seção 5, tabela de compartilhamento (duas linhas novas)

> | Google (Google Analytics 4) | Medir o uso do site, só se você aceitar | Dados de navegação: telas e botões usados, opções escolhidas, etapas e valor da compra, tipo de aparelho e navegador, localização aproximada e identificador em cookie | Estados Unidos e outros países |
> | Microsoft (Clarity) | Ver gravações de navegação com textos e campos mascarados, só se você aceitar | Movimentos, toques e rolagem na página, tipo de aparelho e navegador e identificador em cookie | Estados Unidos e outros países |

No parágrafo logo abaixo da tabela, trocar "A Anthropic, a Hostinger e a Cloudflare tratam os dados em nosso nome"
por:

> A Anthropic, a Hostinger, a Cloudflare, o Google e a Microsoft tratam os dados em nosso nome, para as finalidades acima.

**[a validar com advogado]**: se Google e Microsoft atuam só como operadores nesses produtos, conforme os termos de
cada um.

### 2.4 Seção 6, transferência internacional (frase nova no fim)

> Se você aceitar os cookies de medição, os dados de navegação descritos na seção 7 são tratados pelo Google e pela Microsoft, que podem processá-los nos Estados Unidos e em outros países, com as garantias contratuais oferecidas por cada empresa.

**[a validar com advogado]**: o mecanismo do art. 33 aplicável (cláusulas-padrão contratuais ou consentimento
específico), conforme a regulamentação vigente da ANPD.

### 2.5 Seção 7, cookies e armazenamento local (substitui o primeiro e o último parágrafos e amplia a tabela)

Atual (primeiro parágrafo): "O benvii não usa cookies de rastreamento, pixels de anúncio nem ferramentas de análise de audiência."

Atual (último parágrafo): "Se no futuro passarmos a usar cookies de análise ou de publicidade, esta política será atualizada antes, e eles só serão ativados com a sua permissão."

Sugestão para o começo da seção:

> O benvii usa dois tipos de armazenamento no seu navegador.
>
> **Necessários.** Ficam no seu aparelho e servem para o serviço funcionar. Não dependem de permissão.
>
> **De medição.** Só são ativados se você tocar em "Aceitar" no aviso de cookies. Se você recusar, nada do Google Analytics nem do Microsoft Clarity é carregado, e o site funciona igual. Você pode mudar de ideia quando quiser em "Preferências de cookies", no rodapé: ao recusar, a medição para e os cookies de medição deste site são apagados.
>
> O benvii **não usa cookies de publicidade nem pixels de anúncio**.

Linhas novas na tabela (com uma coluna "Tipo" ou em uma segunda tabela "De medição"):

> | `benvii-medicao` | benvii | Guarda a sua escolha no aviso de cookies (aceitar ou recusar) | Até você mudar ou limpar os dados do site |
> | `_ga`, `_ga_*` | Google Analytics | Distinguir uma visita da outra para contar o uso do site | Até 2 anos |
> | `_clck` | Microsoft Clarity | Reconhecer o mesmo navegador entre visitas | Até 1 ano |
> | `_clsk` | Microsoft Clarity | Juntar as telas de uma mesma visita | 1 dia |

**[a validar]**: o Clarity pode gravar outros cookies no domínio dele (`CLID`, `MUID`). Conferir no navegador, no
site publicado, a lista final e os prazos.

Parágrafo novo depois da tabela:

> **O que a medição vê.** Telas e botões usados, as opções que você escolheu (tema, tom, formato e duração), em que etapa você parou, e, se comprar, o pacote, o valor e um código aleatório do pedido. No Clarity, os textos da tela e tudo o que você digita aparecem mascarados nas gravações.
>
> **O que a medição nunca vê.** O texto da sua conversa, os nomes, o que você escreve no pedido livre, o seu e-mail, o CPF e os dados do cartão. O site também tira do endereço da página qualquer código de acesso antes de a medição começar.

Sugestão para o último parágrafo:

> Se passarmos a usar cookies de publicidade ou outra ferramenta de medição, esta política será atualizada antes, e eles só serão ativados com a sua permissão.

### 2.6 Seção 8, prazos (item novo)

> - **Dados de medição**: no Google Analytics, por [2 ou 14] meses; no Microsoft Clarity, as gravações ficam por [prazo]. Depois são apagados pelas próprias ferramentas.

### 2.7 Seção 9, direitos (frase nova, se ainda não houver)

> Para retirar o consentimento da medição, use "Preferências de cookies" no rodapé de qualquer página. Retirar o consentimento não desfaz o que foi medido antes.

### 2.8 Seção 12, mudanças (histórico)

> Versão 1.1, [data]: inclusão dos cookies de medição (Google Analytics e Microsoft Clarity), ativados só com consentimento.

## 3. Aviso de cookies (já no código, aguardando aprovação do texto)

> Usamos cookies de medição para entender onde o site trava e melhorar. Sua conversa nunca entra nisso. [Saiba mais]
> [Recusar] [Aceitar]

Os dois botões têm o mesmo tamanho e o mesmo destaque. Sem escolha, nada carrega. O link "Saiba mais" leva a
`privacidade.html#cookies`.

## 4. Coerência com o resto do site

- `public/index.html`: os textos "Nada fica guardado" e "Sua conversa não fica guardada" continuam verdadeiros (a
  medição não recebe a conversa). Não precisam mudar.
- `public/llms.txt`, linha 42: hoje diz "Sem cookies de rastreamento, pixels de anúncio ou ferramentas de análise de
  audiência". Trocar junto por: "Cookies de medição (Google Analytics e Microsoft Clarity) só com permissão; a conversa
  nunca entra na medição. Sem cookies de publicidade nem pixels de anúncio."
- `public/termos.html`: sem mudança.

## 5. Pontos para o advogado e para o dono validarem antes de publicar

1. Texto do aviso e redação das seções acima.
2. Papel do Google e da Microsoft (operadores) e o mecanismo de transferência internacional.
3. Prazo de retenção escolhido no GA4 (2 ou 14 meses) e o prazo real das gravações no Clarity.
4. No GA4, em Administrador → Fluxos de dados → Configurar tag do Google: desligar a coleta automática de "dados
   fornecidos pelo usuário" (e-mail, telefone, endereço). A etiqueta desta propriedade tem a detecção automática
   ligada. Hoje o site nega `ad_user_data` no consentimento, mas o correto é desligar na origem.
5. No GA4: Google Signals desligado e sem vínculo com Google Ads.
6. No Clarity: mascaramento no modo mais restrito ("Strict") nas configurações do projeto.
7. Lista final de cookies conferida no site publicado.
