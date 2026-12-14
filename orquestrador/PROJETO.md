# Mapa do projeto · takesheet

- **Atualizado em**: 2026-12-14, commit `81e3fb9` (ciclo 01 do orquestrador)
- **O que é**: pacote de skill/plugin para Claude Code e Codex (Agent Skills) que faz o agente atuar como mesa de produção de vídeo social: motion graphics por código, vídeo gerado por IA, voz com registro de consentimento e export por rede, sempre mostrando o custo e esperando um "sim" antes de qualquer chamada paga. Versão 1.0.0, licença MIT. Não é um serviço nem um app: é texto de skill (Markdown) mais scripts Node de verificação.

## Stack

| Item | Valor |
| --- | --- |
| Linguagem e versão | JavaScript ESM (`.mjs`), Node 18 ou mais novo (CI usa Node 20; máquina local tem v24.4.1). Instaladores em Bash (`install.sh`) e PowerShell (`install.ps1`). O exemplo `docs/showcase/reel/` usa TypeScript/React. |
| Framework | Nenhum nos scripts (zero dependências, só módulos `node:`). Skill no formato Agent Skills (`SKILL.md` com frontmatter). O reel de exemplo usa Remotion 4.0.548 + React 19. |
| Gerenciador de dependências / build | Não há build nem `package.json` na raiz; nada a instalar. Só `docs/showcase/reel/` tem `package.json` (npm, ainda sem `node_modules`). |
| Banco de dados | Nenhum. O estado de uma peça vive em `takesheet.json` (o "take sheet") e num log de gastos `.jsonl`, na pasta do usuário. |
| Testes | `node:test` nativo (`tests/*.test.mjs`), validador estático (`tests/validate.mjs`), teste do instalador em Bash (`tests/test_install.sh`), benchmark A/B de agente (`evals/run.mjs`). |

## Comandos

Os de CI estão em `.github/workflows/ci.yml` e em `CONTRIBUTING.md`. Estado medido neste ciclo (macOS, Node v24.4.1).

| Para | Comando | Observação |
| --- | --- | --- |
| Compilar | não existe | Sem etapa de build. Equivalente de "compila": `node tests/validate.mjs` (frontmatter da skill, manifests, links relativos, Unicode oculto, segredos). Passou: `0 error(s), 0 warning(s)`. |
| Testar (unidade) | `node --test tests/*.test.mjs` | Passou: 174 testes, 173 ok, 0 falha, 1 pulado (~2 s). Os pulados são os de `tests/qc.test.mjs` que precisam de ffmpeg. Em Node 22+, `node --test tests/` também funciona via `tests/index.js`. |
| Testar (instalador) | `bash tests/test_install.sh` | Passou: 29 ok, 0 falha. Usa um HOME descartável; não toca no HOME real. |
| Benchmark bem-formado | `node evals/run.mjs --dry-run` | Passou (saída: `16 cases x 3 reps x 2 arms = 96 runs on haiku (inject)`). Não chama modelo. |
| Rodar | não existe | Não há servidor. Instalar a skill: `./install.sh` (opções `--agent claude\|codex\|agents\|all`, `--project <dir>`, `--link`, `--uninstall`, `--dry-run`); Windows: `./install.ps1`. Usar um script: `node skills/takesheet/scripts/<nome>.mjs --help`. |
| Verificação de ponta a ponta | os 4 comandos acima, na ordem do CI, mais `shellcheck install.sh tests/*.sh` | Shellcheck passou (exit 0). O benchmark real (`node evals/run.mjs ...`) chama `claude -p` e gasta dinheiro (`--budget-usd`); não rodar sem pedido explícito. |
| Formatar / lint | `shellcheck install.sh tests/*.sh` | Único lint do projeto (CI). Não há eslint nem prettier. |
| Reel de exemplo (opcional) | em `docs/showcase/reel/`: `npm install`, `npm run typecheck`, `npm run plans` | Não faz parte do CI; `render:*` precisa de Remotion e navegador. Não executado neste ciclo. |

Ferramentas: `node` v24.4.1 e `shellcheck` presentes. Faltam na máquina: `ffmpeg` (e portanto `ffprobe`), usado por `qc-media.mjs` e por parte de `tests/qc.test.mjs`; `pwsh` não foi verificado (só o CI do Windows exercita `install.ps1`). Nada foi instalado.

## Estrutura

```
.claude-plugin/        plugin.json e marketplace.json (manifests do plugin, versão 1.0.0)
.github/workflows/     ci.yml: validate, shellcheck, instalador, testes unitários, evals dry-run; job windows-installer
skills/takesheet/      o produto
  SKILL.md             instruções da skill (216 linhas; limite de 300 no CONTRIBUTING, 500 no validador)
  references/          detalhe por tema: export, generate, models, motion, platforms, prompt-craft, spend, take-sheet, voice
  scripts/*.mjs        CLIs finos (captions, check-consent, check-export, check-sheet, cost, presets, qc-media, shot-prompt)
  scripts/lib/*.mjs    lógica de cada CLI (captions, cli, consent, consent-file, cost, export-check, presets, prompt, qc, sheet)
agents/                takesheet-reviewer.md: subagent que só revisa, não gera nem gasta
tests/                 *.test.mjs (captions, cli, consent, cost, evals, export, prompt, qc, sheet), support/helpers.mjs, validate.mjs, test_install.sh, index.js
evals/                 run.mjs (runner A/B via `claude -p`), summary.mjs, cases.json (16 casos), heldout-cases.json, fixtures/, results/ (gerado pelo runner)
docs/                  how-it-works, benchmarks (en, pt-BR, es); showcase/ com filmes, mídia e o reel Remotion (reel/)
install.sh, install.ps1  instalam skills/ e agents/ em ~/.claude, ~/.codex ou ~/.agents
README.md, README.pt-BR.md, README.es.md, CHANGELOG.md, CONTRIBUTING.md, CREDITS.md, SECURITY.md, LICENSE
```
Fora do produto: `orquestrador/`, `.claude/`, `CLAUDE.md` (kit do orquestrador, não versionados, aparecem como `??` no git).

## Convenções

- **Idioma**: código, comentários, mensagens de erro e docs em inglês simples, frases curtas, sem palavras de marketing (CONTRIBUTING). Traduções `*.pt-BR.md` e `*.es.md` carregam os mesmos comandos, números e estrutura.
- **Scripts**: sem dependências, ESM, `--help`, códigos de saída `EXIT = {ok:0, findings:1, usage:2, toolMissing:3}` (em `scripts/lib/cli.mjs`). Cada CLI em `scripts/<nome>.mjs` é fino e delega a `scripts/lib/<nome>.mjs`; usa `parseArgs`, `runCli`, `isMainModule` (funciona por pasta com symlink), `UsageError`.
- **Segurança de E/S**: tipos checados antes do uso; entrada lida como UTF-8 estrito; arquivos de saída só com extensão certa, dentro da pasta de trabalho, sem symlink, e só substituem saída anterior do próprio script (`assertWritable`).
- **Formato de erro**: achados vão para texto (`formatFindings`) ou JSON (`--json`, `emitJson`), com erros e avisos contados; `0 error(s), 0 warning(s)` no validador. Uso errado lança `UsageError` e sai com 2.
- **Testes**: em `tests/<tema>.test.mjs`, com `node:test` + `node:assert/strict`; helpers (`run`, `tempDir`, `validSheet`, `writeJson`, `SCRIPTS`) em `tests/support/helpers.mjs`. Todo script é testado também por uma pasta com symlink (`tests/cli.test.mjs`). Regra do projeto: todo comando mostrado na skill ou nas references precisa existir e ter teste.
- **Regras de conteúdo da skill** (não enfraquecer): portão de gasto (custo mostrado e "sim" antes de chamada paga), registro de consentimento para voz clonada/dublagem, primeiro frame (still) antes do vídeo, texto na edição e não no modelo, recusas. Regra nova precisa de motivo (um resultado errado que evita) e, se possível, um caso de benchmark. Não pôr na skill exemplos que espelhem um caso do benchmark.
- **Figuras de plataforma**: mudam em `scripts/lib/presets.mjs` (com `source` e data `checked`), espelhadas em `references/platforms.md`, com teste em `tests/export.test.mjs`. Sem fonte da própria rede, vai para `unconfirmed` ou `pack-default`. Modelos: `references/models.md` é lista datada, sem preços.
- **Evals**: casos em `evals/cases.json`, todo check com `metric`; `"skill_metric": true` para regra que só a skill declara. Nunca editar arquivos de `evals/results/` à mão; resultado antigo vai para `evals/results/earlier/`. Checks leem a pasta como texto e nunca executam arquivo escrito pelo modelo.
- **Commits**: `feat: ...`, `fix: ...` etc. (um commit até agora: `feat: takesheet 1.0.0`). Branch de trabalho `lineuxyz/project-monitoring`, base `main`.
- **Mídia**: a mídia commitada de `docs/showcase/` deve somar menos de 15 MB; `docs/showcase/films/*/takes/` está no `.gitignore`.

## Onde cada coisa nova entra

| Para adicionar | Crie em | Registre em | Exemplo no código |
| --- | --- | --- | --- |
| um script CLI | `skills/takesheet/scripts/<nome>.mjs` + `scripts/lib/<nome>.mjs` | citar na `SKILL.md` ou `references/`, em `tests/cli.test.mjs` (symlink, `--help`) e em `tests/support/helpers.mjs` se precisar | `scripts/cost.mjs` + `scripts/lib/cost.mjs` |
| uma regra de negócio (custo, consentimento, export, prompt) | a função em `scripts/lib/<tema>.mjs` | `SKILL.md` ou `references/<tema>.md`; `CHANGELOG.md` | `lib/cost.mjs` (`buildEstimate`, `compareWithApprovals`) |
| um preset de plataforma | `scripts/lib/presets.mjs` (com `source` e `checked`) | `references/platforms.md` | `tests/export.test.mjs` |
| uma reference da skill | `skills/takesheet/references/<tema>.md` | link na `SKILL.md` (validador checa links relativos) | `references/spend.md` |
| um teste | `tests/<tema>.test.mjs` (`node:test`) | nada: `node --test tests/*.test.mjs` e `tests/index.js` pegam por glob | `tests/cost.test.mjs` |
| um caso de benchmark | objeto em `evals/cases.json` (ou `heldout-cases.json`) com `metric` em cada check | `docs/benchmarks*.md` se mudar resultado | `evals/cases.json` caso `spend-gate-en` |
| um agente (subagent) | `agents/<nome>.md` | `install.sh` copia tudo de `agents/`; ver `install.ps1` e a mensagem de remoção | `agents/takesheet-reviewer.md` |
| uma skill nova | `skills/<nome>/SKILL.md` | frontmatter válido (nome kebab-case até 64, descrição até 1024); `tests/validate.mjs` | `skills/takesheet/SKILL.md` |

## Estado atual

- **Pronto**: skill 1.0.0 com quatro modos (motion, generate, voice, export); 8 CLIs de verificação; instaladores para Claude Code, Codex e pasta `agents`; CI no GitHub (Ubuntu e Windows); documentação em en, pt-BR e es; benchmark com 16 casos e resultados de 4 dez 2026 em `evals/results/`; exemplos em `docs/showcase/`. Todos os checks locais passam.
- **Em aberto**: `ffmpeg` ausente nesta máquina, então os testes de `qc.test.mjs` que sintetizam clipe ficam pulados (1 pulado) e `qc-media.mjs` não foi exercitado de verdade. `install.ps1` só é testado no CI do Windows. O reel em `docs/showcase/reel/` não foi instalado nem tipado aqui. O benchmark real não foi rodado (gasta dinheiro). Branch `lineuxyz/project-monitoring` tem só o commit inicial; `.claude/`, `CLAUDE.md` e `orquestrador/` ainda não estão commitados.
