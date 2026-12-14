# Orquestrador deste projeto

Esta pasta é o kit do orquestrador. Com ela, um agente coordenador no Orca transforma o backlog em
entregas, dispara um worker para cada uma, pede as suas decisões e mantém o mapa do projeto em dia.

## Como usar

1. Escreva o que você quer em **`BACKLOG.md`** (um item por demanda, com critérios de aceite).
2. Ajuste **`CONFIG.md`** se quiser (aprovar o plano, máximo de workers em paralelo, commit e tag).
3. No Orca, abra um chat do Claude neste projeto e rode **`/orquestrar`**. Na primeira vez, se o atalho
   ainda não aparecer, escreva: *"Leia orquestrador/COORDENADOR.md e siga as instruções."*
4. Acompanhe pelo painel do Orca (Mods → Workflows e Agentes). Responda quando o coordenador pedir uma decisão.

Atalhos: `/orq-mapear` (só atualiza o mapa), `/orq-planejar` (só planeja, sem disparar), `/orq-status` (em que pé está).

## O que tem aqui

| Arquivo | Quem escreve | Para quê |
| --- | --- | --- |
| `BACKLOG.md` | você | as demandas; o coordenador marca o que foi feito |
| `CONFIG.md` | você | as regras do ciclo |
| `PROJETO.md` | coordenador | o mapa do projeto: stack, comandos, estrutura, convenções |
| `HISTORICO.md` | coordenador | um bloco por ciclo: entregas, resultados, commit |
| `tarefas/ciclo-NN/` | coordenador | o plano e a especificação que cada worker recebeu |
| `COORDENADOR.md` | kit | o roteiro do coordenador |
| `modelos/` | kit | os modelos de especificação, mapa e relatório |
| `claude/` | kit | os subagents (`orq-*`), os atalhos e as permissões base |

Os arquivos do kit são atualizados com `instalar.sh --atualizar` (no repositório do starter pack);
os seus arquivos e os do coordenador nunca são sobrescritos.
