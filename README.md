# Bar Térmico

Jogo educativo de Física sobre **temperatura e equilíbrio térmico**.
Você é o atendente de um bar: cada cliente pede uma bebida numa temperatura e você mistura água fria e quente para acertar.

## Como jogar
- Arraste a barra (toque ou mouse) ou use as setas ← → do teclado.
- O copo enche em 10 s. A temperatura final é a média ponderada de tudo que entrou no copo.
- São **6 clientes** (retrato estático em `img/NivelN.jpeg`); quanto mais perto da temperatura pedida, mais dinheiro você ganha.
- A dificuldade cresce da fase 1 à 6: tolerância menor, copo enche mais rápido e surgem perturbações durante o enchimento (**correnteza** que empurra a barra, **queda de temperatura** de uma fonte e **torneira travada**). A fase 6 é a final e a mais difícil.
- Teste rápido de uma fase: abra `index.html?fase=4`.

## Ajustar a dificuldade
Edite a tabela `FASES` no topo de `script.js` (tolerância, tempo do copo, perturbações). Os campos estão comentados lá. Use `atk:null` para uma fase sem perturbações.

## Física envolvida
- Temperatura × calor
- Escalas Celsius e Kelvin: K = °C + 273,15
- Q = m · c · ΔT
- Equilíbrio térmico: **T = (m₁·T₁ + m₂·T₂) / (m₁ + m₂)**

## Estrutura
- `index.html` – estrutura da página
- `style.css` – visual e layout responsivo
- `script.js` – regras do jogo e cálculo da mistura

## Rodar localmente
Abra o `index.html` no navegador. Não precisa instalar nada.

## Publicar no GitHub Pages
1. Suba os arquivos na raiz do repositório.
2. Em **Settings → Pages**, escolha a branch `main` e a pasta `/ (root)`.
3. O jogo fica em `https://SEU-USUARIO.github.io/NOME-DO-REPOSITORIO/`.
