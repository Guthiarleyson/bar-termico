# Bar Térmico

Jogo educativo de Física sobre **temperatura e equilíbrio térmico**.
Você é o atendente de um bar: cada cliente pede uma bebida numa temperatura e você mistura água fria e quente para acertar.

## Como jogar
- Arraste a barra (toque ou mouse) ou use as setas ← → do teclado.
- O copo enche em 10 s. A temperatura final é a média ponderada de tudo que entrou no copo.
- São **6 clientes** (retrato estático em `img/NivelN.jpeg`); quanto mais perto da temperatura pedida, mais dinheiro você ganha.
- A dificuldade cresce da fase 1 à 6: tolerância menor, copo enche mais rápido e surgem perturbações durante o enchimento (**correnteza** que empurra a barra, **queda de temperatura** de uma fonte e **torneira travada**). A fase 6 é a final e a mais difícil.
- Teste rápido de uma fase: abra `index.html?fase=4`.

## Mobile e menu
- Durante a partida ficam visíveis só: nível, dinheiro, tempo, temperatura pedida, copo, termômetro e a barra (com as temperaturas das fontes nas pontas). Nome, bebida e Kelvin aparecem no briefing e na pausa; o cálculo físico fica em "Ver cálculo" no resultado.
- O botão de pausa (canto superior esquerdo) abre o menu: **Continuar** ou **Encerrar run…**, que ainda pede confirmação. O jogo também pausa com **Esc** e ao sair do app/aba.
- Toda a faixa da barra aceita o toque, não só o trilho.

## Pontuação (dinheiro = pontos)
Por cliente: **precisão** (até $12, cai linearmente até $0 com erro de 2× a tolerância) + bônus **Exato** (+$8, erro ≤ tol/4) ou **Perfeito** (+$4, erro ≤ tol/2) + **estabilidade** (até $6, % do enchimento dentro da tolerância) + **combo** (+$3 por cliente seguido "na medida", máx. +$12), tudo vezes o multiplicador da fase (×1 a ×1,5). Erro grave (> 2× tolerância) custa $6. O total nunca fica negativo. Valores em `SCORE`, no topo de `script.js`.

## Placar
Ao fim da run (6 clientes ou "Encerrar run") quem entra no TOP 10 digita uma sigla de exatamente 3 letras. O placar fica no `localStorage` (chave `barTermico.placar.v1`). Runs com `?fase=N` não pontuam no placar.

## Ajustar a dificuldade
Edite a tabela `FASES` no topo de `script.js` (tolerância, tempo do copo, perturbações). Os campos estão comentados lá. Use `atk:null` para uma fase sem perturbações.
