# Comparação de modelos na geração do roteiro

Experimento de 10/12/2026. `src/`, `public/` e `.env` não foram alterados: o script usa `Roteiro` como está, sem mudança.

## O que foi rodado

- **Conversas:** `casal-android.txt` e `casal-iphone.txt`. Não existe `tests/fixtures/reais/`, então nenhuma conversa real entrou no teste.
- **Combinações:** amor+emocionante, retrospectiva+nostálgico, memes+engraçado e amizade+épico, todas com 20 s (6 cenas).
- **Para cada combinação e modelo:** 1 geração completa e 1 troca da cena de índice 2.
- **Configuração principal:** Haiku, Sonnet e Opus 5.5, todos com `effort=medium`, com amostra de 45 mil caracteres, que é a de produção.
- **Variantes extras, para decidir o esforço:**
  - Opus com `low` em 2 combinações × 2 conversas;
  - Sonnet com `high` no mesmo recorte;
  - Opus com `low` e amostra de **20 mil caracteres**, em todas as 8 combinações.
- **Gasto:** US$ 2,83 registrados, mais cerca de US$ 0,08 de uma chamada que interrompi antes de gravar. O total fica perto de **US$ 2,90**, abaixo do teto de US$ 8.

Arquivos em `tests/comparar-modelos/`:

- `comparar.php` roda a matriz. Aceita `--modelos`, `--fixtures`, `--combos`, `--esforco`, `--limite` e `--teto`. Retoma de onde parou e para sozinho perto do teto.
- `analisar.php` monta a tabela de custos.
- `ver.php` gera `roteiros.md`, com todos os roteiros e as falas reais já resolvidas a partir dos ids.
- `resultados/` tem um JSON por execução.
- `descartados/` guarda 4 execuções de uma rodada com erro no meu script: a "troca" rodou como vídeo completo. Elas entram no gasto, mas não nas médias.

### Como o custo foi medido

- O uso de tokens é lido de cada resposta HTTP por um transporte PSR-18 que embrulha o cliente. Assim, as tentativas que falham na validação também entram na conta.
- Os preços são os de `precoModelo` e a fórmula é a mesma de `public/api/roteiro.php`: criação de cache custa 1,25× o preço de entrada.
- **"Vídeo a frio"** é o custo de um vídeo novo de verdade: a conversa da pessoa é gravada no cache. O prompt de sistema conta como leitura de cache, porque em produção ele fica quente entre usuários.
  - Algumas execuções aproveitaram o cache de uma rodada anterior com a mesma amostra, por isso a coluna "medido" sai menor nelas. A coluna a frio corrige isso pela contagem de tokens.
- **Troca** é o custo medido, com o cache quente: a pessoa troca a cena dentro de 5 minutos.

## Resultados por modelo

| Modelo / esforço | Custo médio por vídeo (a frio) | Custo médio por troca | Tempo médio vídeo / troca | Precisou de 2ª tentativa | Falhou | Nota média |
|---|---|---|---|---|---|---|
| **Haiku 5.5 / medium** | US$ 0,0042 | US$ 0,0007 | 7,4 s / 4,3 s | 0 de 16 | 0 de 16 | **2,8** |
| **Sonnet 5.5 / medium** | US$ 0,0751 | US$ 0,0045 | 3,9 s / 2,0 s | 1 de 16 | 0 de 16 | **3,1** |
| Sonnet 5.5 / high (4 vídeos) | US$ 0,0800 | US$ 0,0101 | 7,3 s / 5,8 s | 0 de 8 | 0 de 8 | 3,3 |
| **Opus 5.5 / medium** | US$ 0,1625 | US$ 0,0164 | 9,9 s / 5,5 s | 0 de 16 | 0 de 16 | **4,4** |
| Opus 5.5 / low (4 vídeos) | US$ 0,1480 | US$ 0,0089 | 3,7 s / 1,9 s | 0 de 8 | 0 de 8 | 4,0 |
| Opus 5.5 / low, amostra 20 mil | US$ 0,0733 | US$ 0,0074 | 3,8 s / 2,6 s | 0 de 16 | 0 de 16 | 3,6 |

**O custo é quase todo entrada.** Uma amostra de 45 mil caracteres vira cerca de 28 mil tokens. No Opus, só gravar esses tokens no cache custa cerca de US$ 0,14, enquanto a saída custa cerca de US$ 0,02.

- Baixar o esforço do Opus de `medium` para `low` corta a saída de ~1.000 para ~300 tokens, mas o vídeo só fica 9 % mais barato.
- Cortar a amostra pela metade corta o custo pela metade.
- No Sonnet, `high` triplica a saída e não melhorou a escrita de forma visível.

**Validação:** nenhum modelo falhou. Só 1 de 72 execuções precisou da segunda chance (Sonnet medium, android, retrospectiva). Não registrei o erro da primeira tentativa.

**Haiku e esforço:** o Haiku 5.5 aceitou `effort: medium` sem erro. Não é preciso mudar nada em `Roteiro` por causa dele.

## Estimativa de custo de IA por venda

Premissas: 1 vídeo + 3 trocas por prévia, 1 compra a cada 10 prévias, câmbio de **R$ 5,50/US$** (é uma suposição; ajuste ao câmbio do dia) e o menor pacote a R$ 14,90.

| Modelo / esforço | Por prévia | **Por venda** | Em reais | % de R$ 14,90 |
|---|---|---|---|---|
| Haiku / medium | US$ 0,0062 | US$ 0,06 | R$ 0,34 | 2 % |
| Sonnet / medium | US$ 0,0886 | US$ 0,89 | R$ 4,87 | 33 % |
| Sonnet / high | US$ 0,1104 | US$ 1,10 | R$ 6,07 | 41 % |
| Opus / low, amostra 20 mil | US$ 0,0954 | US$ 0,95 | R$ 5,25 | 35 % |
| Opus / low | US$ 0,1746 | US$ 1,75 | R$ 9,60 | 64 % |
| Opus / medium (hoje) | US$ 0,2116 | US$ 2,12 | R$ 11,64 | 78 % |

Pontos que a conta não pega:

- **Cache de 5 minutos.** Se a pessoa parar mais de 5 minutos antes de trocar uma cena, a troca grava a amostra de novo e custa quase um vídeo inteiro: cerca de US$ 0,15 no Opus. Com o cache quente, regerar o vídeo inteiro (e não só uma cena) custou só cerca de US$ 0,026 no Opus, US$ 0,006 no Sonnet e US$ 0,001 no Haiku. Esse número veio das execuções descartadas.
- **Taxas.** A meta é ficar "bem abaixo" do pacote, e 33–35 % do preço antes de taxa de pagamento e imposto não é folga grande. Só o Haiku fica realmente longe do limite.

## Qualidade

Critérios:

- A fala escolhida funciona sem contexto?
- A legenda conversa com as falas?
- O português é natural e sem clichê?
- O roteiro respeita o tom?
- O roteiro inventa algo, presume gênero ou data o começo da história?

As conversas fictícias repetem as mesmas ~20 frases, então pesei mais a escrita e a combinação de falas do que a variedade. Nenhum roteiro afirmou quando a história começou: a validação e o prompt seguraram isso.

### Padrões por modelo

**Haiku:**
- Escreve na primeira pessoa do casal ("nossa conversa", "pedacinho de nós dois"). Isso presume quem está narrando.
- Cai em clichê de cartão: "Cada conversa é um pedacinho de nós", "Há amizades que nenhum roteiro consegue inventar".
- Muitas vezes a legenda não bate com as falas. Exemplo: "Um jeito bonito de dizer que importa" em cima de "chocolate resolve" + "obrigada por ontem".
- No tema amizade, ainda usa "te amo".
- Respeita a estrutura e é barato, mas é o único em que dá para ver que o texto saiu de uma máquina.

**Sonnet:**
- Rápido e correto, com boas tiradas isoladas: "Rir, eles riem. Muito.", "Parceria assim não precisa de continuação. Mas vai ter.", "Contexto? Nunca teve. Graça? Sempre." (este no `high`).
- Escolhe mal as falas: repete o bloco "Ouro Preto / ok / Ouro Preto" em 3 roteiros e põe monólogos de 4 mensagens da mesma pessoa.
- A legenda fica genérica ou não bate com as falas. Exemplo: "Dia de caos total" em cima de "te amo" + "você é a melhor pessoa do mundo".
- Repetiu a mesma narração ("Em um mundo de ônibus atrasados, uma dupla resistiu.") nas duas conversas.

**Opus:**
- É o único que monta trocas com começo, meio e fim. Exemplos: "hj foi o pior dia → olha esse gato 😂😂 → chocolate resolve 🍫 → hahahaha não acredito", com a legenda "Terapia de casal: gato e chocolate"; e as duas pessoas mandando "você é a melhor pessoa do mundo" com a legenda "Concordam até nisso".
- As frases são curtas e com ritmo: "Perdidos juntos é um bom jeito de se achar.", "Quem esqueceu a chave? Spoiler: os dois".
- Deslizes:
  - presumiu gênero em "A dona do teclado tem nome" (medium) e em "Ela fala, o mundo escuta" / "A protagonista que não para de digitar" (low, com 20 mil);
  - inventou um fato leve em "nem contamos as risadas de áudio";
  - nas trocas, preferiu cenas de emojis, que são seguras, mas fracas como alternativa.
- Com `low` a escrita continua boa. Com a amostra de 20 mil, as escolhas ficam um pouco mais repetidas e apareceu um trecho fora de ordem (m4, m0, m1).

### Notas por roteiro

**Haiku 5.5 / medium**: média 2,8

| Roteiro | Nota | Justificativa |
|---|---|---|
| android amor | 3 | Estrutura limpa; "te amo + Ouro Preto" funciona, mas fecha com clichê ("pedacinho de nós dois"). |
| android retrospectiva | 3 | Correto e morno; repete "pedacinho nosso" duas vezes. |
| android memes | 3 | Uma boa troca (chave/Ouro Preto); "ônibus vira desculpa" + foto de gato não combina. |
| android amizade | 2 | Usa "te amo/obrigada" em amizade; "Ninguém avisou que seria épico" sem relação com as falas. |
| iphone amor | 3 | Boa linha ("Vezes em que um disse o que o outro já sabia"); narração metalinguística fraca. |
| iphone retrospectiva | 3 | Boa escolha (sorvete em dobro); fecha genérico. |
| iphone memes | 3 | Mesma boa escolha do sorvete; "Quem fala mais também ri mais" é invenção leve. |
| iphone amizade | 2 | Épico forçado ("missão sagrada"), clichê no fim, legenda de herói sem ligação com as falas. |

**Sonnet 5.5 / medium**: média 3,1

| Roteiro | Nota | Justificativa |
|---|---|---|
| android amor | 3 | Primeira pessoa no título ("nossa história"); "Carinho de todo dia" abre com "ônibus atrasou". |
| android retrospectiva | 3 | Precisou de 2 tentativas; "Mimos, doces e sorvete" em falas sem sorvete. |
| android memes | 3 | "Rir aqui é esporte oficial" é boa; "Dia de caos total" não bate com as falas. |
| android amizade | 4 | Tom épico bem dosado; "Heróis de verdade sabem se elogiar" casa com as falas. |
| iphone amor | 3 | Bloco "Ouro Preto / ok / Ouro Preto" é fraco; fecha com clichê ("o amor mora nas coisas simples"). |
| iphone retrospectiva | 3 | De novo o bloco "ok"; legenda "Cuidado e carinho" não casa com "cachorro do vizinho". |
| iphone memes | 3 | "Rir, eles riem. Muito." é boa; monólogo de 4 falas repetidas. |
| iphone amizade | 3 | Narração repetida da outra conversa; falas desconexas sob "Todo herói precisa de um aliado". |

**Sonnet 5.5 / high**: média 3,3

| Roteiro | Nota | Justificativa |
|---|---|---|
| android amor | 3 | Correto; fecha com "é assim que vocês se amam", genérico. |
| android memes | 3 | Monólogo da Marina como "timing de comédia"; "Piada interna é amor com timing" é boa. |
| iphone amor | 3 | Pizza repetida em três cenas. |
| iphone memes | 4 | Melhor texto do Sonnet ("Contexto? Nunca teve. Graça? Sempre."). |

**Opus 5.5 / medium**: média 4,4

| Roteiro | Nota | Justificativa |
|---|---|---|
| android amor | 5 | "saudade → chocolate resolve" depois de "Tem coisa que só se resolve de um jeito"; "Concordam até nisso". |
| android retrospectiva | 4 | Fecho bom (pizza, filme, pistache); reusa o truque do "melhor pessoa" em dobro. |
| android memes | 5 | Melhor roteiro do teste: trocas com começo, meio e fim, e fecho com piada. |
| android amizade | 4 | "Aliança forjada na base do kkkk"; segunda conversa mais fraca. |
| iphone amor | 5 | "te amo" dos dois lados com "Dito dos dois lados"; "Perdidos juntos é um bom jeito de se achar". |
| iphone retrospectiva | 4 | "dias bobos e bonitos" é bom; quatro falas com o filme repetido. |
| iphone memes | 4 | Ótimas escolhas, mas inventa "risadas de áudio" e usa "da casa". |
| iphone amizade | 4 | Bom tom épico; "A dona do teclado" presume gênero. |

**Opus 5.5 / low (amostra 45 mil)**: média 4,0

| Roteiro | Nota | Justificativa |
|---|---|---|
| android amor | 4 | "Ainda a melhor pessoa do mundo" fecha bem; legenda da primeira conversa genérica. |
| android memes | 4 | "Rafa, você tem direito de resposta" no ranking é ótima; "O drama de sempre" é fraca. |
| iphone amor | 4 | "Ainda se perdendo juntos, só que agora de propósito"; segunda conversa um pouco solta. |
| iphone memes | 4 | Escolhas boas ("Sinceridade acima de tudo"); fecho bom. |

**Opus 5.5 / low, amostra 20 mil**: média 3,6

| Roteiro | Nota | Justificativa |
|---|---|---|
| android amor | 4 | Mesmas boas escolhas da amostra cheia; "Ainda tem muita Ouro Preto pra se perder". |
| android retrospectiva | 4 | Coerente e carinhoso, sem clichê. |
| android memes | 3 | "Confissão espontânea" não bate com sofá + ônibus; narração no limite de tamanho. |
| android amizade | 3 | "Ela fala, o mundo escuta" presume gênero; trecho fora de ordem (m4, m0, m1). |
| iphone amor | 4 | Narração boa ("sempre sobrava espaço pra dizer o que importa"); uma conversa sem legenda. |
| iphone retrospectiva | 4 | Simples e certo. |
| iphone memes | 4 | "O mistério da chave, resolvido" e "E o ônibus? Atrasou de novo, claro." |
| iphone amizade | 3 | "A protagonista que não para de digitar" presume gênero. |

## Lado a lado

As falas aparecem como `Nome: texto`; a legenda da cena vem antes, em itálico.

### casal-android · memes + engraçado

| # | Haiku / medium | Sonnet / medium | Opus / medium | Opus / low, amostra 20 mil |
|---|---|---|---|---|
| 1 | **abertura**: Memes e pérolas da nossa conversa | **abertura**: Marina e Rafa: pérolas | **abertura**: Marina e Rafa: as pérolas | **abertura**: Marina e Rafa: as pérolas |
| 2 | **narração**: Algumas falas não precisam de contexto para dar risada. | **conversa** *Ouro Preto nunca mais foi a mesma*: Rafa: lembra quando a gente se perdeu em Ouro Preto kkkk · Marina: (a mesma frase) · Rafa: hoje tem pizza? | **conversa** *Terapia de casal: gato e chocolate*: Rafa: hj foi o pior dia · Rafa: olha esse gato 😂😂 · Marina: chocolate resolve 🍫 · Rafa: hahahaha não acredito | **conversa** *Confissão espontânea*: Marina: dormi no sofá kkkk · Rafa: o ônibus atrasou DE NOVO |
| 3 | **conversa** *Ninguém esquece a chave, só a gente*: Rafa: quem esqueceu a chave fui eu 🙃 · Marina: lembra quando a gente se perdeu em Ouro Preto kkkk | **número** risadas: Rir aqui é esporte oficial | **número** risadas: Ninguém aqui leva a vida a sério | **narração**: E tem uma história que os dois contam e recontam sem parar. Ouro Preto nunca será esquecida. |
| 4 | **número** risadas: Em todas elas, alguém riu primeiro. | **conversa** *Dia de caos total*: Marina: o ônibus atrasou DE NOVO · Marina: te amo ❤️ · Marina: você é a melhor pessoa do mundo | **conversa** *Pontualidade não é o forte da dupla*: Rafa: o ônibus atrasou DE NOVO · Marina: dormi no sofá kkkk · Rafa: tô indo · Marina: tô indo | **conversa** *De novo? De novo.*: Rafa: lembra quando a gente se perdeu em Ouro Preto kkkk · Marina: (a mesma frase) |
| 5 | **conversa** *Quando o ônibus vira desculpa oficial*: Rafa: o ônibus atrasou DE NOVO · Marina: olha esse gato 😂😂 | **ranking**: Alguém aqui fala pelos cotovelos | **emojis**: Amor, ironia e sobremesa. Nessa ordem | **número** risadas: Ninguém aqui leva nada a sério |
| 6 | **encerramento**: Porque rir junto é a melhor parte da conversa. | **encerramento**: Quem esqueceu a chave? Não importa, o riso fica. | **encerramento**: Quem esqueceu a chave? Spoiler: os dois | **encerramento**: Chocolate resolve. O resto, kkkkkkkk. |
| troca | conversa *Timing de comédia sem ensaio*: Marina: o cachorro do vizinho latiu a noite toda · Rafa: tô indo · Rafa: quem esqueceu a chave fui eu 🙃 | número risadas: Era piada, era gato, era Ouro Preto de novo | ranking: Marina no microfone, Rafa na plateia | narração: E tem uma piada interna que nunca, jamais, sai de cartaz: Ouro Preto. |

### casal-iphone · amor + emocionante

| # | Haiku / medium | Sonnet / medium | Opus / medium | Opus / low, amostra 20 mil |
|---|---|---|---|---|
| 1 | **abertura**: Tudo que a gente diz um pro outro | **abertura**: Marina e Rafa: um amor em mensagens | **abertura**: Marina e Rafa | **abertura**: Marina e Rafa |
| 2 | **conversa** *A piada que só os dois entendem.*: Rafa: lembra quando a gente se perdeu em Ouro Preto kkkk · Marina: (a mesma frase) | **conversa** *Carinho que não precisa de motivo*: Marina: te amo ❤️ · Marina: você é a melhor pessoa do mundo · Marina: dormi no sofá kkkk | **conversa** *Dito dos dois lados*: Marina: te amo ❤️ · Rafa: te amo ❤️ | **conversa** *A piada que nunca perde a graça*: Rafa: lembra quando a gente se perdeu em Ouro Preto kkkk · Marina: (a mesma frase) |
| 3 | **narração**: Não cabe tudo numa tela. Então escolhemos alguns momentos. | **número** declarações: E a saudade nunca foi discreta. | **número** declarações: E ninguém cansou de repetir | **narração**: Entre um ônibus atrasado e outro, sempre sobrava espaço pra dizer o que importa. |
| 4 | **número** declarações: Vezes em que um disse o que o outro já sabia. | **conversa** *A piada só deles*: Rafa: lembra quando a gente se perdeu em Ouro Preto kkkk · Marina: ok · Rafa: (a mesma frase) | **narração**: Tem história que vira piada interna. E piada interna que nunca perde a graça. | **número** declarações: E cada uma delas foi sincera. |
| 5 | **conversa** *Um te amo, e um convite pro filme.*: Marina: te amo ❤️ · Rafa: vamo ver o filme hoje? | **emojis**: Coração, sorvete e chocolate: tudo certo. | **conversa** *Ouro Preto, de novo*: Rafa: lembra quando a gente se perdeu em Ouro Preto kkkk · Marina: (a mesma frase) | **conversa** (sem legenda): Marina: saudade de você · Marina: te amo ❤️ |
| 6 | **encerramento**: Cada mensagem, um pedacinho de nós. | **encerramento**: Entre risadas e saudade, o amor mora nas coisas simples. | **encerramento**: Perdidos juntos é um bom jeito de se achar. | **encerramento**: Que venham mais conversas assim. |
| troca | conversa *Um te amo, e um obrigada que diz tudo.*: Rafa: te amo ❤️ · Rafa: obrigada por ontem, foi perfeito 🥰 | número risadas: Rindo junto, o tempo todo. | emojis: Amor, sorvete, bom dia, sono e chocolate. | conversa *Até o dia ruim tinha remédio*: Marina: hj foi o pior dia · Rafa: boa noite amor 😴 · Marina: obrigada por ontem, foi perfeito 🥰 · Marina: chocolate resolve 🍫 |

Todos os 40 roteiros, com as trocas, estão em `roteiros.md`.

## Recomendação

**Use Opus 5.5 com `effort=low`.**

- **Por que Opus:** ele é o único que escreve como roteirista. Escolhe trocas que funcionam sem contexto e faz legendas que comentam as falas, em vez de rotulá-las. Isso é o que vende a prévia.
- **Por que `low`:** a escrita continua no mesmo nível (4,0 contra 4,4 no `medium`, com 4 roteiros contra 8 na comparação). Tempo e custo da troca caem pela metade: 1,9 s contra 5,5 s, e US$ 0,009 contra US$ 0,016.

**Isso não basta para fechar a conta.** Com a amostra de 45 mil, o custo por venda ainda fica em ~R$ 9,60 (64 % do pacote de R$ 14,90), porque o custo vem da entrada. A alavanca é o tamanho da amostra:

- com 20 mil caracteres, o Opus `low` sai a ~R$ 5,25 por venda (35 %), praticamente o custo do Sonnet `medium`, e com escrita melhor (3,6 contra 3,1);
- para ficar "bem abaixo", combine isso com pelo menos um destes freios:
  - amostra ainda menor (12–15 mil: precisa testar a escolha de momentos em conversa real);
  - limite de trocas por prévia;
  - menos prévias grátis por pessoa.

**Sonnet:** não recomendo. Custa quase o mesmo que o Opus com amostra de 20 mil e erra mais na escolha das falas.

**Haiku:** só faz sentido se o custo tiver de ser praticamente zero (R$ 0,34 por venda). Nesse caso, aceite um texto genérico, em primeira pessoa e com legendas que às vezes não batem com as falas. Ele não quebrou nenhuma regra, mas a diferença de escrita aparece na prévia.

Ressalvas:

- As conversas são fictícias e repetitivas. A amostra menor e a escolha de momentos precisam ser conferidas em conversa real antes de decidir o tamanho.
- O cache de 5 minutos faz uma troca tardia custar quase um vídeo inteiro.
- Nenhum modelo foi pego pela validação ao presumir gênero ("ela", "a dona", "a protagonista"), ao pôr ids fora de ordem ou ao escrever legenda que não bate com as falas. Isso pede uma regra a mais em `Roteiro::validar` ou no prompt; ficou só anotado, sem alteração.

**Resumo: use Opus 5.5 com esforço `low` e reduza a amostra para cerca de 20 mil caracteres (~R$ 5 de IA por venda, contra ~R$ 11,60 hoje). Sonnet custa o mesmo e escreve pior; Haiku só se o custo precisar ser quase zero.**
