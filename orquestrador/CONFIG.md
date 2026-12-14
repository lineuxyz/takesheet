# Configuração do orquestrador

Ajuste por projeto. O coordenador lê este arquivo antes de cada ciclo.

| Opção | Valor | O que faz |
| --- | --- | --- |
| Agente dos workers | `claude` | O `--agent` de cada worker (`claude`, `codex`, ...). |
| Modelo dos workers | padrão | `padrão` usa o modelo do agente. Outro valor vira `--model`. |
| Máximo de workers em paralelo | `3` | Quantas entregas rodam ao mesmo tempo numa onda. |
| Aprovar o plano antes de executar | `sim` | `sim`: o coordenador mostra o plano e espera o seu "sim". `não`: executa direto. |
| Aprovar a release | `sim` | `sim`: uma decisão no Orca trava a release até você responder. |
| Release faz commit | `sim` | A entrega de release faz `git add -A` e `git commit`. |
| Release cria tag | `sim` | A entrega de release cria a tag `ciclo-NN` (ou a versão do backlog, se houver). |
| Idioma | português | Idioma das especificações, relatórios e do código novo (nomes e mensagens). |
