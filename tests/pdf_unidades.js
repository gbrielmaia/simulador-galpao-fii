// Valor + unidade das premissas no PDF: node tests/pdf_unidades.js
// Na tela a unidade fica ao lado do campo ("20.000.000 R$"); no PDF ela se lê como texto corrido.
'use strict';
var assert = require('assert');
var P = require('../pdf.js');

var falhas = 0, total = 0;
function t(nome, fn) {
  total++;
  try { fn(); console.log('ok   ' + nome); }
  catch (e) { falhas++; console.log('FAIL ' + nome + '\n     ' + e.message); }
}
function v(a, b, esperado) { assert.strictEqual(P.valorComUnidade(a, b), esperado); }

t('reais na frente — R$, R$/ano, R$/mês, R$/m², R$/m²/mês', function () {
  v('20.000.000', 'R$', 'R$ 20.000.000');
  v('40.000', 'R$/ano', 'R$ 40.000/ano');
  v('5.000', 'R$/mês', 'R$ 5.000/mês');
  v('2.167', 'R$/m²', 'R$ 2.167/m²');
  v('30', 'R$/m²/mês', 'R$ 30/m²/mês');
});
t('percentual colado — %, % a.a., % da obra, % do preço, % da base', function () {
  v('2,5', '%', '2,5%');
  v('0,6', '% a.a.', '0,6% a.a.');
  v('1,5', '% da obra', '1,5% da obra');
  v('2,5', '% do preço', '2,5% do preço');
  v('15', '% da base', '15% da base');
});
t('singular com 1 — mês, aluguel; plural nos demais', function () {
  v('1', 'meses', '1 mês');
  v('12', 'meses', '12 meses');
  v('0', 'meses', '0 meses');
  v('1', 'aluguéis', '1 aluguel');
  v('1,5', 'aluguéis', '1,5 aluguéis');
});
t('ano da venda, chave 0 ou 1, m² e mês sem unidade', function () {
  v('6', 'ano', 'ano 6');
  v('0', '0 ou 1', 'não');
  v('1', '0 ou 1', 'sim');
  v('0,5', '0 ou 1', '0,5');   // o motor usa a chave como multiplicador: fora de 0 e 1, sai o número
  v('31.308', 'm²', '31.308 m²');
  v('02/2027', '', '02/2027');
});

console.log('\n' + (total - falhas) + '/' + total + ' passaram');
process.exit(falhas ? 1 : 0);
