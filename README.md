# Simulador — FII de desenvolvimento de galpão logístico

Página estática (GitHub Pages) que simula o ano estabilizado de um FII de desenvolvimento de galpão logístico build-to-suit:
capital integralizado, cap rate bruto, yield líquido do investidor, espaço para fee até a meta e comparação com o mesmo projeto numa SPE no lucro presumido.

Três visões, no seletor do cabeçalho: **SPE**, **FII** e **SPE x FII** (comparativo). A SPE tem capital próprio: o mesmo fluxo mensal do fundo, sem as taxas do fundo, com contabilidade, auditoria e os tributos do presumido sobre o aluguel bruto; nos meses do corretor, ele recebe o aluguel líquido desses tributos.

- `engine.js` — motor de cálculo (fluxo mensal até o fim do ano estabilizado).
- `index.html` — interface; a visão e as premissas alteradas ficam no link (`#visao=spe&chave=valor`), para compartilhar o cenário.
- `tests/run.js` — motor: paridade com a planilha e fluxo da SPE (`node tests/run.js`).
- `tests/ui.js` — interface pelo Chrome headless (`node tests/ui.js`).

Valores ilustrativos. Não é oferta nem recomendação de investimento.
