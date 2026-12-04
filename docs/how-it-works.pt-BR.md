# Como o takesheet funciona

[English](how-it-works.md) | Português | [Español](how-it-works.es.md)

## Um registro para o trabalho inteiro

Um vídeo para redes sociais passa por várias mãos: alguém escreve o roteiro, alguma coisa gera ou
desenha as imagens, uma voz é gravada ou sintetizada, um editor faz o corte, e sai um arquivo para
cada rede. Com um agente no meio do processo, cada uma dessas etapas também pode custar dinheiro
ou dar errado sem ninguém perceber.

O takesheet coloca tudo isso em um arquivo só, `takesheet.json`:

```json
{
  "takesheet": 1,
  "project": "kettle-launch",
  "brief": { },
  "shots": [ ],
  "voice": { },
  "exports": [ ],
  "spend": { }
}
```

`brief` diz para que serve a peça e o que pode ser afirmado. `shots` lista cada plano e, dentro de
cada um, cada take que foi tentado, mantido ou rejeitado. `voice` diz quem ou o que fala. `exports`
lista cada arquivo a entregar. `spend` guarda cada aprovação dada pelo usuário e aponta para um
registro do que foi cobrado. Um trabalho pode parar depois de qualquer etapa e ser retomado mais
tarde a partir desse arquivo.

O nome vem dos sets de filmagem, onde uma folha registra cada take de cada plano e qual deles foi
circulado.

## Quatro modos, uma skill

```mermaid
flowchart TD
    A[Pedido] --> B{É um trabalho de vídeo ou voz?}
    B -- não --> C[Responde normalmente]
    B -- sim --> D[Escolhe os modos e escreve a folha de takes]
    D --> M[motion: desenha em código]
    D --> G[generate: stills primeiro, depois vídeo]
    D --> V[voice: roteiro, fala, legendas]
    M --> E[export: um arquivo por rede]
    G --> E
    V --> E
    G -. chamada paga .-> S{Custo mostrado, usuário disse sim?}
    V -. chamada paga .-> S
    S -- não --> X[Para e diz o que não foi feito]
    S -- sim --> L[Executa e registra a cobrança]
    E --> H[Verificações, lembretes de rótulo, entrega]
```

| Modo | O que cobre | Precisa de |
|---|---|---|
| `motion` | Títulos, reels de produto, gráficos e vídeos explicativos desenhados por código | Node e um navegador |
| `generate` | Stills e vídeo de IA, incluindo planos fotorrealistas de produto | Uma chave de um provedor, ou um modelo local |
| `voice` | Roteiro de narração com tempos, fala, legendas | Nada para o roteiro e as legendas; um serviço ou um modelo local para a fala |
| `export` | Montagem, um arquivo por rede, áreas seguras, verificações de mídia, lembretes de rótulo | Nada para as verificações da especificação; ffmpeg para as verificações de mídia |

Cada modo funciona sozinho. Quem só quer legendas recebe legendas. Quem não tem chave nem nada
instalado ainda conta com o modo motion e com tudo o que é planejamento: o briefing, o roteiro com
tempos, a lista de planos, os prompts, as especificações de exportação e as verificações. Depois a
skill diz o que não conseguiu fazer.

### Por que uma skill e não quatro

Os quatro modos são arquivos de referência de uma única skill, e não quatro skills. Os motivos:

- As regras que mais importam são compartilhadas. A trava de gasto, as regras de produto e as
  recusas valem em qualquer modo. Em uma skill só, elas são escritas uma vez e sempre carregadas
  junto com ela. Divididas em quatro skills, um pedido que acionasse só a skill de voz rodaria sem
  as regras de dinheiro, a menos que elas fossem copiadas em cada uma, e quatro cópias acabam
  divergindo.
- Os scripts são compartilhados. `check-sheet.mjs` valida a folha de takes inteira e `cost.mjs`
  atende tanto a geração quanto a fala. Uma pasta de skill tem uma pasta `scripts/`.
- O host decide se carrega uma skill pela descrição dela. Uma descrição que cobre "vídeo, reel,
  narração, legendas, exportação" é uma decisão só. Quatro descrições sobrepostas obrigam o host a
  escolher entre quase duplicatas.
- O custo é contexto, e o roteador o mantém pequeno. `SKILL.md` tem menos de 200 linhas. O detalhe
  de cada modo fica em seu próprio arquivo de referência e só é lido quando aquele modo está em uso.

## O que é exigido, e por quem

Algumas regras são verificadas por um script. Outras são instruções que só o agente pode seguir. A
diferença importa, então ela está descrita aqui.

| Regra | Um script verifica | Só o agente pode seguir |
|---|---|---|
| Nenhum job pago sem uma aprovação para aquele modelo | `check-sheet.mjs`: um take enviado precisa de uma aprovação completa, e a fala hospedada também | Esperar de fato pelo sim antes de chamar |
| Preços têm data e fonte | `cost.mjs estimate` recusa preços sem data, preços com mais de 14 dias e preço vazio ou zero, e nunca soma duas moedas | Ler a página de preços real |
| Nenhum reenvio às cegas | `cost.mjs log` recusa um novo job para um plano cujo último job está `unknown` | Perguntar ao provedor se o job existe |
| Still primeiro | `check-sheet.mjs`: nenhum take de vídeo enviado sem um still aprovado | Comparar o still com a foto |
| O produto não mudou | `check-sheet.mjs`: um take aprovado precisa estar marcado como `match` | Olhar os quadros. Nenhum script aqui enxerga imagens |
| O texto é composto na edição | `shot-prompt.mjs` sinaliza palavras entre aspas, preços, porcentagens e termos de rótulo ou logo em um prompt; `check-sheet.mjs` exige `layer: "edit"` | Manter fora do prompt um nome de marca escrito sem aspas: o lint não pega |
| Consentimento antes de clonar uma voz, dublar ou fazer lip-sync | `check-consent.mjs` verifica o registro de consentimento e o hash do arquivo de evidência que ele nomeia; `check-sheet.mjs` roda a mesma verificação no registro que a folha de takes nomeia | Saber se o consentimento é real |
| Áreas seguras | `check-export.mjs`, a partir das caixas do layout | Declarar caixas que correspondem ao que está desenhado |
| O arquivo é o que a especificação diz | `qc-media.mjs`, quando o ffprobe está presente | Nada, quando ele está ausente: a skill diz que o arquivo não foi inspecionado |
| Rótulos de IA | `check-export.mjs` imprime o lembrete por rede | Quem publica aplica o rótulo |

## Dinheiro

Antes de qualquer chamada paga, o agente preenche uma solicitação curta (provedor, modelo, preço
unitário, quantidade, novas tentativas, a data e a página de onde o preço veio) e roda
`cost.mjs estimate`. O script não tem preços próprios. Ele imprime a lista com um total esperado e
um pior caso para cada moeda, arredondados para cima no centavo, e termina com:

```text
Reply yes to approve exactly this list. A key in the environment is not an approval.
```

O sim vale só para aquela lista. Cada job, incluindo os que falharam, ganha uma linha em um
registro JSONL, e `cost.mjs total` compara o registro de gastos com o que foi aprovado.

Uma conexão que cai deixa o job em estado desconhecido. O registro de gastos recusa um novo job
para aquele plano até que o antigo seja anotado com seu status real, ou como verificado e
inexistente. O objetivo é evitar pagar duas vezes por um mesmo clipe.

## Fidelidade ao produto

Para um produto, a skill trata um clipe gerado como um risco a administrar:

1. O trabalho parte das fotos reais do usuário e de uma lista escrita do que nunca pode mudar.
2. Cada plano ganha um still feito a partir de uma foto. O usuário aprova o still ao lado da foto.
3. Só então o still é animado, com um prompt que descreve movimento e nada mais.
4. Quadros de cada take são comparados com a foto. Um take que mudou o produto é rejeitado e fica
   no registro como rejeitado.
5. Nomes, preços, logos e textos legais são adicionados na edição.
6. O último trecho em que o produto aparece é a foto real ou um take aprovado.

`shot-prompt.mjs` monta cada prompt a partir de partes nomeadas e sinaliza os erros comuns:
elogios que não descrevem nada, frases do tipo "sem isso, sem aquilo" para modelos sem prompt
negativo, "igual ao anterior" e texto que um modelo teria de desenhar: palavras entre aspas,
preços e termos de rótulo ou logo. Um nome de marca escrito sem aspas passa por ele.

## Números das plataformas

Cada limite em `presets.mjs` traz a página de onde veio e a data em que foi lido (2026-12-03).
Quando uma rede não publica um número, o preset diz isso: ou o item está em uma lista
`unconfirmed`, ou o número está marcado como padrão do takesheet. A área segura vertical, por
exemplo, é o número publicado pela Meta para anúncios em Reels, aplicado por padrão a outros
posicionamentos verticais e identificado dessa forma.

## O que o takesheet não é

- Não é um renderizador, um editor nem um modelo. Ele dirige as ferramentas que o usuário tem.
- Não guarda chaves e não tem conta, telemetria nem verificação de atualização.
- A lista de modelos é uma lista datada de nomes. Não é um mecanismo de recomendação e não tem
  preços.
- As verificações cobrem estrutura, números e registros. Se uma imagem está certa, quem julga são
  as pessoas, e o agente quando consegue ver imagens.

Veja [benchmarks.pt-BR.md](benchmarks.pt-BR.md) para saber como a skill foi medida e o que os
números não mostram, e [os exemplos](showcase/README.md) para ver o que o pacote produziu.
