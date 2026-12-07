# Simulador — FII de desenvolvimento de galpão logístico

Página estática (GitHub Pages) que simula o ano estabilizado de um FII de desenvolvimento de galpão logístico build-to-suit:
capital integralizado, cap rate bruto, yield líquido do investidor, espaço para fee até a meta e comparação com o mesmo projeto numa SPE no lucro presumido.

Três visões, no seletor do cabeçalho: **SPE**, **FII** e **SPE x FII** (comparativo). A SPE tem capital próprio: o mesmo fluxo mensal do fundo, sem as taxas do fundo, com contabilidade, auditoria e os tributos do presumido sobre o aluguel bruto; nos meses do corretor, ele recebe o aluguel líquido desses tributos.

Sensibilidade com cinco estudos nos botões acima da matriz: yield, custo por m² do investidor, cap rate bruto, TIR real e MOIC (o espaço para fee fica só nas tabelas). TIR e MOIC vêm da venda portada da planilha (dezembro do ano da venda; aluguel dos 12 meses seguintes ÷ cap de saída, menos o custo de venda) e, por ora, só no FII: a tributação da venda na SPE ainda não tem regra definida. No comparativo, cada célula é a SPE menos o FII.

- `engine.js` — motor de cálculo (fluxo mensal até o fim do ano estabilizado).
- `index.html` — interface; a visão e as premissas alteradas ficam no link (`#visao=spe&sens=tir&chave=valor`), para compartilhar o cenário.
- `tests/run.js` — motor: paridade com a planilha e fluxo da SPE (`node tests/run.js`).
- `tests/golden_planilha_tir_moic.json` — as matrizes de TIR e MOIC da planilha, para a paridade.
- `tests/ui.js` — interface pelo Chrome headless (`node tests/ui.js`).
- `pdf.js` — botão **Baixar PDF**: o cenário da tela num PDF limpo (A4 em pé, sem link), com os números lidos da tela já calculada e as premissas da visão (mais a linha calculada da obra total com extras e contingência). A última página traz todos os estudos de sensibilidade da visão em quadrantes, numa página só, montados pela mesma função da matriz da tela (`montarSens`), seja qual for o botão escolhido.
- `vendor/` — jsPDF 4.2.1 e jspdf-autotable 5.0.9 (licença MIT, em `vendor/LICENSE-*`), carregados só no clique.
- `assets/pdf-recursos.js` — fontes Hanken Grotesk e Syne (licença OFL) e o lockup branco em base64, gerado por `node tools/gerar_recursos_pdf.js <pasta-das-fontes>`; também carrega só no clique.
- `tests/pdf.js` — o PDF gerado no Chrome headless (`node tests/pdf.js`; com `PDF_SAIDA=<pasta>` grava os PDFs de prova); `tests/pdf_unidades.js` — valor + unidade das premissas; `tests/recursos.js` — biblioteca, fontes e logo.
- `assets/chess-lockup-branco.png` — lockup branco oficial da Chess (o mesmo do portal de precatórios), no cabeçalho.
- `assets/favicon-32.png` e `assets/apple-touch-icon.png` — o símbolo da Chess na aba do navegador e no atalho do celular (branco sobre o preto do cabeçalho, como o ícone do painel de deals).

Valores ilustrativos. Não é oferta nem recomendação de investimento.
