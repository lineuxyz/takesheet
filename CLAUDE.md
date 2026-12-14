## Orquestrador

Este projeto usa o kit do orquestrador (pasta `orquestrador/`). O backlog fica em `orquestrador/BACKLOG.md`
e o mapa do projeto em `orquestrador/PROJETO.md`: leia o mapa antes de mexer no código.

- **Coordenador**: rodou `/orquestrar` ou pediu para seguir `orquestrador/COORDENADOR.md`. Você não escreve código.
- **Worker**: o seu prompt começa com um preâmbulo do Orca com Task e Dispatch IDs. Siga a sua especificação,
  mexa só nos arquivos que ela permite, use os subagents que ela pede e mande `worker_done` uma vez, no fim.
