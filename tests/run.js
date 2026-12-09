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

// A paridade é com a planilha: as premissas em que o caso-base do site difere dela ficam fixadas aqui
// (a obra, a participação de 90% e o mínimo da administração, de R$ 20 mil desde 09/12, são iguais aos da planilha).
var PLANILHA = { custoObra: 2267.790979941229, feeDev: 0.02, gestao: 0.003, gestaoMin: 18000, adm: 0.0013,
  consultoria: 0.01, participacao: 0.9 };
function sim(x) {
  var o = {}, k;
  for (k in PLANILHA) o[k] = PLANILHA[k];
  for (k in x) o[k] = x[k];
  return E.simulate(o);
}

var base = sim({});

t('caso_base_do_site — premissas de 09/12: obra de R$ 2.300/m² com contingência, gestão e administração com mínimo de R$ 20 mil, custo do m² sobre a participação', function () {
  var D = E.DEFAULTS;
  assert.strictEqual(D.custoObra, 2267.790979941229);
  assert.strictEqual(D.feeDev, 0);
  assert.strictEqual(D.gestao, 0.0065);
  assert.strictEqual(D.gestaoMin, 20000);
  assert.strictEqual(D.adm, 0.002);
  assert.strictEqual(D.admMin, 20000);
  assert.strictEqual(D.consultoria, 0);
  assert.strictEqual(D.estrGestora, 0);
  assert.strictEqual(D.participacao, 0.9);
  var r = E.simulate({});
  perto(r.custoObraTotal, 72065000, 0.01, 'obra total');
  perto(r.abertura.estruturacao, 550000, 0.01, 'estruturação do fundo');
  perto(r.capital, 94.35e6, 0.005e6, 'capital');
  perto(r.yieldFII, 0.0986, 0.00005, 'yield');
  perto(r.custoM2, 3348.5, 0.5, 'custo por m²');
  perto(r.custoM2, r.capital / (r.p.abl * r.p.participacao), 1e-9, 'custo por m² = capital ÷ (ABL × participação)');
  perto(r.spe.custoM2, r.capitalSPE / (r.p.abl * r.p.participacao), 1e-9, 'idem na SPE');
  // cap bruto do investidor: a mesma regra — a parte dele no aluguel ÷ capital (Gabriel, 09/12)
  perto(r.capBrutoInv, 0.10751137793434816, 1e-12, 'cap bruto do investidor');
  perto(r.capBrutoInv, r.receita * r.p.participacao / r.capital, 1e-15, 'cap do investidor = aluguel × participação ÷ capital');
  perto(r.capBrutoInv, 12 * r.p.aluguel / r.custoM2, 1e-12, 'e = aluguel por m² no ano ÷ custo por m² do investidor');
  perto(r.spe.capBrutoInv, r.receita * r.p.participacao / r.capitalSPE, 1e-15, 'idem na SPE');
  perto(r.capBruto, r.receita / r.capital, 1e-15, 'o cap do fundo (aluguel inteiro) segue — avalia o galpão no PDF da SPE');
});

t('paridade_fii — capital, yield e espaço da planilha (B6, B18, B30)', function () {
  perto(base.capital, 96294690.58, 0.01, 'capital');
  perto(base.yieldFII, 0.09061286841110905, 1e-12, 'yield');
  perto(base.espaco, -11871502.867917731, 0.01, 'espaço');
  perto(base.custoM2, 3417.468399273171, 1e-6, 'custo por m² do investidor (INDICADORES B26)');
});

t('paridade_resultado_spe — líquido do ano estabilizado (C17, D17)', function () {
  perto(base.spe.liquido, 8587274.75532242, 0.01, 'líquido carga 2029');
  perto(base.spe2033.liquido, 8165794.74441984, 0.01, 'líquido carga 2033');
  assert.strictEqual(base.spe.ano, 2029);
  perto(base.spe.liquido / base.capital, 0.08917703254042088, 1e-12, 'yield SPE sobre o capital do fundo');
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
    var r = sim({ corretagem: c });
    perto(soma(r.abertura), r.capital, 0.01, 'fundo');
    perto(soma(r.aberturaSPE), r.capitalSPE, 0.01, 'SPE');
  });
});

t('corretor_liquido — nos meses do corretor a SPE não guarda nada nem paga tributo do bolso', function () {
  var r = sim({ corretagem: 2 });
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

t('paridade_tir_moic — venda no ano 6, cap 9%, custo 2,5% (INDICADORES B22, B24, B49)', function () {
  assert.ok(base.venda, 'venda ausente');
  perto(base.venda.valor, 125232000, 0.01, 'valor de venda');
  perto(base.venda.custo, -3130800, 0.01, 'custo de venda');
  perto(base.venda.tir, 0.0999187378665305, 1e-9, 'TIR real');
  perto(base.venda.moic, 1.5742202284220843, 1e-9, 'MOIC');
  assert.deepStrictEqual(base.venda.mes, { y: 2032, m: 12 });
});

t('venda_invalida_sem_tir — venda dentro ou antes do ano estabilizado não tem TIR', function () {
  assert.strictEqual(sim({ anoVenda: 2 }).venda, null);
  assert.strictEqual(sim({ anoVenda: 0 }).venda, null);
  assert.ok(sim({ anoVenda: 3 }).venda, 'ano 3 (dez/29) cai depois do estabilizado (mar/29)');
});

t('fii_inalterado_com_venda — capital, abertura e ano estabilizado não dependem da venda', function () {
  [2, 6, 9].forEach(function (a) {
    [{}, { vacancia: 0.97 }].forEach(function (x) {
      var inp = { anoVenda: a }; for (var k in x) inp[k] = x[k];
      var r = sim(inp), r0 = sim(x);
      assert.strictEqual(r.capital, r0.capital);
      assert.strictEqual(r.yieldFII, r0.yieldFII);
      assert.strictEqual(r.espaco, r0.espaco);
      assert.deepStrictEqual(r.abertura, r0.abertura);
      assert.strictEqual(r.capitalSPE, r0.capitalSPE);
    });
  });
});

t('paridade_matriz_tir_moic — as 49 células de TIR e MOIC da planilha', function () {
  var g = require('./golden_planilha_tir_moic.json');
  g.caps.forEach(function (c, i) {
    g.anos.forEach(function (a, j) {
      var v = sim({ capSaida: c, anoVenda: a }).venda;
      perto(v.tir, g.tir[i][j], 1e-9, 'TIR cap ' + c + ' ano ' + a);
      perto(v.moic, g.moic[i][j], 1e-9, 'MOIC cap ' + c + ' ano ' + a);
    });
  });
});

t('tir_negativa_finita_no_estresse — vacância 85% e venda no ano 14 têm TIR negativa, não nula', function () {
  var v = sim({ vacancia: 0.85, anoVenda: 14 }).venda;
  assert.ok(v && typeof v.tir === 'number' && isFinite(v.tir), 'TIR deveria existir: ' + (v && v.tir));
  assert.ok(v.tir < 0 && v.tir > -0.5, 'TIR negativa e plausível: ' + v.tir);
});

t('sem_tir_quando_o_investidor_nada_recebe — participação 0 não tem TIR', function () {
  assert.strictEqual(sim({ participacao: 0 }).venda.tir, null);
});

t('moic_sobre_todas_as_chamadas — com chamada depois do ano estabilizado (vacância 97%)', function () {
  var r = sim({ vacancia: 0.97 }), v = r.venda;
  // denominador = todas as chamadas até a venda (planilha: FLUXO G01!B33), maior que o capital do estabilizado
  assert.ok(v.moic > 0 && v.moic < 0.0352, 'MOIC ' + v.moic + ' deveria ficar abaixo de 0,0352 (o do capital só até o estabilizado)');
  perto(v.moic, 0.033458401258534484, 1e-12, 'MOIC com todas as chamadas');
  perto(v.tir, -0.5192956035781255, 1e-9, 'TIR com as chamadas depois do estabilizado no fluxo do investidor');
  assert.ok(r.capital < 97539740.99 && r.capital > 97539740.97, 'capital do estabilizado inalterado');
});

t('venda_no_ultimo_mes_do_estabilizado_sem_tir — a venda precisa cair depois dele (spec)', function () {
  // obra de 9 meses: estabilizado de jan/28 a dez/28; venda no ano 2 = dez/28
  var r = sim({ prazoObra: 9, anoVenda: 2 });
  assert.deepStrictEqual(r.periodo.fim, { y: 2028, m: 12 });
  assert.strictEqual(r.venda, null);
  assert.ok(sim({ prazoObra: 9, anoVenda: 3 }).venda, 'ano 3 vale');
});

t('tir_monotona_no_cap — cap de saída maior, TIR menor', function () {
  var a = sim({ capSaida: 0.08 }).venda.tir, b = sim({ capSaida: 0.10 }).venda.tir;
  assert.ok(a > base.venda.tir && base.venda.tir > b, a + ' > ' + base.venda.tir + ' > ' + b);
});

console.log('\n' + (total - falhas) + '/' + total + ' passaram');
process.exit(falhas ? 1 : 0);
