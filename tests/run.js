// Testes do motor: node tests/run.js
// Paridade com a planilha (aba FUNDO × SPE) + o fluxo próprio da SPE.
'use strict';
var assert = require('assert');
var E = require('../engine.js');

var falhas = 0, total = 0;
function t(nome, fn) {
  total++;
  try { fn(); console.log('ok   ' + nome); }
  catch (e) { falhas++; console.log('FAIL ' + nome + '\n     ' + e.message); }
}
function perto(a, b, tol, msg) {
  assert.ok(Math.abs(a - b) <= tol, (msg || '') + ' esperado ' + b + ', veio ' + a);
}
function soma(ab) {
  return Object.keys(ab).reduce(function (s, k) { return s + ab[k]; }, 0);
}

var base = E.simulate({});

t('paridade_fii — capital, yield e espaço da planilha (B6, B18, B30)', function () {
  perto(base.capital, 96224240.97, 0.01, 'capital');
  perto(base.yieldFII, 0.09124896489844454, 1e-12, 'yield');
  perto(base.espaco, -11338328.3221851, 0.01, 'espaço');
});

t('paridade_resultado_spe — líquido do ano estabilizado (C17, D17)', function () {
  perto(base.spe.liquido, 8587274.75532242, 0.01, 'líquido carga 2029');
  perto(base.spe2033.liquido, 8165794.74441984, 0.01, 'líquido carga 2033');
  assert.strictEqual(base.spe.ano, 2029);
  perto(base.spe.liquido / base.capital, 0.08924232260766482, 1e-12, 'yield SPE sobre o capital do fundo');
});

t('spe_capital_proprio — capital menor que o do fundo, yield sobre ele', function () {
  assert.ok(typeof base.capitalSPE === 'number' && base.capitalSPE > 0, 'capitalSPE ausente');
  assert.ok(base.capitalSPE < base.capital, 'capital da SPE deveria ser menor');
  assert.strictEqual(base.spe.capital, base.capitalSPE);
  assert.strictEqual(base.spe2033.capital, base.capitalSPE);
  perto(base.spe.yield, base.spe.liquido / base.capitalSPE, 1e-15, 'yield SPE');
  perto(base.spe.capBruto, base.receita / base.capitalSPE, 1e-15, 'cap bruto SPE');
  perto(base.spe.espaco, base.spe.capitalMeta - base.capitalSPE, 1e-6, 'espaço SPE');
});

[0, 0.5, 1, 3].forEach(function (c) {
  t('identidade_abertura — corretagem ' + c + ' (fundo e SPE)', function () {
    var r = E.simulate({ corretagem: c });
    perto(soma(r.abertura), r.capital, 0.01, 'fundo');
    perto(soma(r.aberturaSPE), r.capitalSPE, 0.01, 'SPE');
  });
});

t('corretor_liquido — nos meses do corretor a SPE não guarda nada nem paga tributo do bolso', function () {
  var r = E.simulate({ corretagem: 2 });
  var meses = r.mensalSPE.filter(function (m) { return m.corretagem < -0.5; });
  assert.strictEqual(meses.length, 2, 'dois meses de corretor');
  meses.forEach(function (m) {
    assert.ok(m.tributos < -0.5, 'tributo no mês do corretor');
    perto(m.receita + m.tributos, 0, 1e-6, 'aluguel líquido inteiro ao corretor');
  });
});

t('spe_sem_taxas_de_fundo — taxas de fundo zeradas no fluxo da SPE', function () {
  base.mensalSPE.forEach(function (m) { assert.strictEqual(m.taxas, 0); });
  perto(base.aberturaSPE.estruturacao, base.p.legais, 1e-9, 'estruturação da SPE = custos legais');
});

console.log('\n' + (total - falhas) + '/' + total + ' passaram');
process.exit(falhas ? 1 : 0);
