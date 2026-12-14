---
description: Mostra em que pé está a orquestração — ciclo atual, entregas, workers e backlog
---

Mostre à pessoa, curto:

1. O ciclo atual (a pasta mais recente em `orquestrador/tarefas/`) e o `PLANO.md` dele, em uma tabela.
2. O estado das Tasks e dos workers: `orca orchestration task-list --environment local --brief` e
   `orca orchestration worker-list --environment local`.
3. Quantos itens do `orquestrador/BACKLOG.md` estão `a fazer`, `depois` e `feito`.
4. O último bloco de `orquestrador/HISTORICO.md`.

Não dispare nada e não mude nenhum arquivo.
