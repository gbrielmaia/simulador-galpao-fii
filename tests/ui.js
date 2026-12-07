// Teste da interface com o Chrome headless: node tests/ui.js
// Abre index.html em cada visão (hash), deixa o JS rodar e confere o DOM resultante.
'use strict';
var cp = require('child_process'), path = require('path'), fs = require('fs'), os = require('os');
var assert = require('assert');

var CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
var url = 'file:///' + path.resolve(__dirname, '..', 'index.html').replace(/\\/g, '/');
var perfil = fs.mkdtempSync(path.join(os.tmpdir(), 'sim-ui-'));

function dom(hash) {
  return cp.execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking',
    '--user-data-dir=' + perfil, '--virtual-time-budget=3000', '--window-size=1280,900', '--dump-dom', url + hash],
    { encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'ignore'] });
}
function tag(html, id) {
  var m = html.match(new RegExp('<[a-z]+[^>]*\\bid="' + id + '"[^>]*>'));
  assert.ok(m, 'elemento #' + id + ' ausente');
  return m[0];
}
function visivel(html, id) { return !/\shidden(=""|\s|>)/.test(tag(html, id)); }
function visao(html) { var m = html.match(/<body[^>]*data-visao="([a-z]+)"/); return m && m[1]; }
function ativo(html) { var m = html.match(/<button[^>]*aria-pressed="true"[^>]*data-visao="([a-z]+)"|<button[^>]*data-visao="([a-z]+)"[^>]*aria-pressed="true"/); return m && (m[1] || m[2]); }
// o valor digitado não vira atributo no DOM serializado; a premissa alterada aparece como .field.changed
function alterado(html, key) { return /class="field changed"/.test(tag(html, 'f-' + key)); }
function heroLabel(html) { var m = html.match(/<div class="kpi hero"><div class="l">([^<]*)</); return m && m[1]; }

var falhas = 0, total = 0;
function t(nome, fn) {
  total++;
  try { fn(); console.log('ok   ' + nome); }
  catch (e) { falhas++; console.log('FAIL ' + nome + '\n     ' + e.message); }
}

var H = { padrao: dom(''), spe: dom('#visao=spe'), fii: dom('#visao=fii'), comp: dom('#visao=comp'),
  antigo: dom('#aluguel=32'), misto: dom('#visao=spe&aluguel=32') };

t('seletor com as três visões no cabeçalho', function () {
  var m = H.padrao.match(/<header class="top">[\s\S]*?<\/header>/);
  assert.ok(m, 'cabeçalho');
  ['spe', 'fii', 'comp'].forEach(function (v) { assert.ok(new RegExp('data-visao="' + v + '"').test(m[0]), 'botão ' + v); });
  assert.ok(/>SPE x FII</.test(m[0]), 'rótulo SPE x FII');
});

t('padrão é o comparativo (links antigos abrem na tela de hoje)', function () {
  assert.strictEqual(visao(H.padrao), 'comp');
  assert.strictEqual(ativo(H.padrao), 'comp');
  assert.strictEqual(visao(H.antigo), 'comp');
  assert.ok(!alterado(H.padrao, 'aluguel'), 'sem link, aluguel no caso-base');
  assert.ok(alterado(H.antigo, 'aluguel'), 'aluguel do link aplicado');
});

t('visão e premissas juntas no link', function () {
  assert.strictEqual(visao(H.misto), 'spe');
  assert.ok(alterado(H.misto, 'aluguel'), 'aluguel do link aplicado');
});

t('visão SPE — destaque, cartões e premissas', function () {
  var h = H.spe;
  assert.strictEqual(ativo(h), 'spe');
  assert.ok(/SPE/.test(heroLabel(h)), 'destaque da SPE: ' + heroLabel(h));
  assert.ok(visivel(h, 'card-mx') && visivel(h, 'card-ab') && visivel(h, 'card-res'), 'cartões da SPE');
  assert.ok(!visivel(h, 'g-taxas'), 'esconde Taxas do fundo');
  assert.ok(visivel(h, 'g-spe'), 'mostra SPE — lucro presumido');
  assert.ok(/\sopen(=""|\s|>)/.test(tag(h, 'g-spe')), 'SPE — lucro presumido aberto na visão SPE (desktop)');
  assert.ok(/R\$ 95,02 mi/.test(h), 'capital próprio da SPE (R$ 95,02 mi)');
});

t('visão FII — destaque, cartões e premissas', function () {
  var h = H.fii;
  assert.strictEqual(ativo(h), 'fii');
  assert.ok(/fundo/i.test(heroLabel(h)), 'destaque do fundo: ' + heroLabel(h));
  assert.ok(visivel(h, 'card-mx') && visivel(h, 'card-ab') && visivel(h, 'card-res'), 'cartões do fundo');
  assert.ok(!visivel(h, 'g-spe'), 'esconde SPE — lucro presumido');
  assert.ok(visivel(h, 'g-taxas'), 'mostra Taxas do fundo');
  assert.ok(!/SPE/.test(tag(h, 't-res') + h.match(/<table[^>]*id="t-res"[^>]*>[\s\S]*?<\/table>/)[0]), 'resultado sem SPE');
});

t('visão SPE x FII — tabelas lado a lado, abertura em duas colunas, sem matriz', function () {
  var h = H.comp;
  assert.ok(visivel(h, 'card-res') && visivel(h, 'card-meta') && visivel(h, 'card-ab'), 'cartões do comparativo');
  assert.ok(!visivel(h, 'card-mx'), 'matriz só nas visões individuais');
  var ab = h.match(/<table[^>]*id="t-ab"[^>]*>[\s\S]*?<\/table>/)[0];
  assert.ok(/Fundo \(FII\)/.test(ab) && /SPE/.test(ab), 'abertura com colunas fundo e SPE');
  assert.ok(!/[Mm]esmo capital/.test(h), 'saiu o "mesmo capital"');
  assert.ok(visivel(h, 'g-taxas') && visivel(h, 'g-spe'), 'premissas dos dois veículos');
});

t('custos legais em Imóvel e obra', function () {
  var g = H.padrao.match(/<details[^>]*id="g-imovel"[^>]*>[\s\S]*?<\/details>/);
  assert.ok(g && /id="i-legais"/.test(g[0]), 'campo legais dentro de Imóvel e obra');
});

console.log('\n' + (total - falhas) + '/' + total + ' passaram');
process.exit(falhas ? 1 : 0);
