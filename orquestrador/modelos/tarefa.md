# Entrega NN · <título>

Você é o worker da **Entrega NN** do ciclo NN de **<projeto>**. Leia `orquestrador/PROJETO.md` (o mapa:
stack, comandos, estrutura, convenções) e `CLAUDE.md` antes de começar.

## Objetivo

<Uma ou duas frases: o que existe quando esta entrega termina, do ponto de vista de quem usa.>

## O que entregar

<A lista concreta: rotas, funções, telas, comportamentos. Copie do contrato o que for preciso para esta
entrega se explicar sozinha: campos, status HTTP, regras, mensagens de erro.>

## Onde você pode mexer

- Criar: <arquivos ou pastas novos>
- Alterar: <arquivos existentes, e o que pode mudar neles>
- **Não mexa** em: <arquivos de outras entregas que rodam ao mesmo tempo>. Não faça commit.

## Como trabalhar

- <Subagents que deve usar e quando. Ex.: "use o `orq-testador` para escrever os testes de X";
  "use o `orq-revisor` antes de entregar, passando esta especificação e os arquivos que você criou".>
- <Dicas do mapa: padrão a seguir, exemplo parecido no código.>

## Como provar que terminou

1. <comando de compilar> sem erro.
2. <comando de testar>: os testes que já existiam e os novos passando.
3. <verificação específica: chamar a rota, rodar o exemplo, mostrar a saída.>
4. O `orq-revisor` revisou e você corrigiu o que ele achou de real.

No `worker_done`, conte: o que criou ou mudou (arquivos), a saída das verificações, o que o revisor
apontou e o que ficou de fora (se algo ficou).
