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
  antigo: dom('#aluguel=32'), misto: dom('#visao=spe&aluguel=32'),
  tir: dom('#visao=fii&sens=tir'), moic: dom('#visao=fii&sens=moic'), m2: dom('#visao=fii&sens=m2'),
  speTir: dom('#visao=spe&sens=tir'), compEsp: dom('#sens=espaco'),
  semTir: dom('#visao=fii&sens=tir&participacao=0'), vendaCedo: dom('#visao=fii&sens=tir&anoVenda=2'),
  sensRuim: dom('#visao=fii&sens=foo'), compTir: dom('#visao=comp&sens=tir'), cap925: dom('#visao=fii&sens=tir&capSaida=0.0925') };
function subMx(html) { var m = html.match(/id="sub-mx"[^>]*>([^<]*)</); return m ? m[1] : ''; }
function base(html) { var m = html.match(/<td class="[^"]*\bbase\b[^"]*">([^<]*)</); return m && m[1]; }
function sensAtivo(html) { var m = html.match(/<button[^>]*data-sens="([a-z0-9]+)"[^>]*aria-pressed="true"|<button[^>]*aria-pressed="true"[^>]*data-sens="([a-z0-9]+)"/); return m && (m[1] || m[2]); }

t('seletor com as três visões no cabeçalho', function () {
  var m = H.padrao.match(/<header class="top">[\s\S]*?<\/header>/);
  assert.ok(m, 'cabeçalho');
  ['spe', 'fii', 'comp'].forEach(function (v) { assert.ok(new RegExp('data-visao="' + v + '"').test(m[0]), 'botão ' + v); });
  assert.ok(/>SPE x FII</.test(m[0]), 'rótulo SPE x FII');
});

t('logotipo da Chess na aba do navegador (favicon)', function () {
  [['icon', 'favicon-32.png'], ['apple-touch-icon', 'apple-touch-icon.png']].forEach(function (p) {
    var m = H.padrao.match(new RegExp('<link[^>]*rel="' + p[0] + '"[^>]*>'));
    assert.ok(m, 'link rel=' + p[0]);
    var href = m[0].match(/href="([^"]+)"/)[1];
    assert.ok(/assets\//.test(href) && href.indexOf(p[1]) >= 0, p[0] + ' aponta para ' + p[1] + ': ' + href);
    assert.ok(fs.existsSync(path.resolve(__dirname, '..', href)), 'arquivo existe: ' + href);
  });
});

t('logotipo da Chess no cabeçalho, sem a frase de abertura', function () {
  var m = H.padrao.match(/<header class="top">[\s\S]*?<\/header>/);
  var img = m && m[0].match(/<img[^>]*class="logo"[^>]*>/);
  assert.ok(img, 'img.logo no cabeçalho');
  assert.ok(/alt="Chess Capital"/.test(img[0]), 'alt "Chess Capital"');
  var src = img[0].match(/src="([^"]+)"/)[1];
  assert.ok(fs.existsSync(path.resolve(__dirname, '..', src)), 'arquivo do logo existe: ' + src);
  assert.ok(!/Mexa nas premissas/.test(H.padrao), 'frase "Mexa nas premissas…" retirada');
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
  assert.ok(/R\$ 93,58 mi/.test(h), 'capital próprio da SPE (R$ 93,58 mi)');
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

// a meta de yield do investidor saiu do site (Gabriel, 09/12): nem premissa, nem indicador, nem cartão, nem cor
function textoVisivel(html) { return html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<head>[\s\S]*?<\/head>/g, '').replace(/<[^>]+>/g, ' '); }
function kpisDe(html) {
  html = html.slice(html.indexOf('id="kpis"')).split('<script')[0];   // só a faixa da tela (o <script> tem o molde)
  var re = /<div class="kpi[^"]*"><div class="l">([^<]*)<\/div><div class="v">([^<]*)<\/div><div class="d">([^<]*)</g, m, o = [];
  while ((m = re.exec(html))) o.push({ l: m[1], v: m[2], d: m[3] });
  return o;
}
t('sem meta — nenhuma visão fala em meta; quatro indicadores; nenhuma célula pintada pela meta', function () {
  ['fii', 'spe', 'comp'].forEach(function (v) {
    var h = H[v], txt = textoVisivel(h);
    assert.ok(!/\bmeta\b/i.test(txt), v + ': sobrou "meta": ' + (txt.match(/.{30}\bmeta\b.{30}/i) || [''])[0]);
    assert.ok(!/Espaço para fee/i.test(txt), v + ': sobrou espaço para fee');
    assert.ok(!/id="card-meta"/.test(h), v + ': cartão da meta');
    assert.strictEqual(kpisDe(h).length, 4, v + ': quatro indicadores');
    assert.ok(/class="kpis k4"/.test(h), v + ': uma linha de quatro');
    assert.ok(!/<td class="(ok|mid)/.test(h), v + ': célula pintada pela meta');
  });
});

t('cap bruto do investidor — a parte dele no aluguel ÷ capital, como o custo/m²', function () {
  var k = kpisDe(H.fii)[1];
  assert.strictEqual(k.l, 'Cap rate bruto do investidor');
  assert.strictEqual(k.v, '10,75%', '11.270.880 × 90% ÷ 94.350.870');
  assert.strictEqual(k.d, 'aluguel × 90% ÷ capital');
  assert.strictEqual(kpisDe(H.spe)[1].v, '10,84%', 'SPE');
  assert.ok(/Cap rate bruto do investidor \(aluguel × 90% ÷ capital\)<\/td><td>10,75%/.test(H.fii), 'linha da tabela do ano estabilizado');
});

t('visão SPE x FII — tabelas lado a lado, abertura em duas colunas, matriz da diferença', function () {
  var h = H.comp;
  assert.ok(visivel(h, 'card-res') && visivel(h, 'card-ab'), 'cartões do comparativo');
  assert.ok(visivel(h, 'card-mx'), 'matriz no comparativo');
  assert.ok(/SPE − FII/.test(tag(h, 'h-mx') + h.match(/id="h-mx"[^>]*>([^<]*)</)[1]), 'título da diferença');
  assert.strictEqual(base(h), '−0,68', 'diferença de yield no caso-base (p.p.)');
  var ab = h.match(/<table[^>]*id="t-ab"[^>]*>[\s\S]*?<\/table>/)[0];
  assert.ok(/Fundo \(FII\)/.test(ab) && /SPE/.test(ab), 'abertura com colunas fundo e SPE');
  assert.ok(!/[Mm]esmo capital/.test(h), 'saiu o "mesmo capital"');
  assert.ok(visivel(h, 'g-taxas') && visivel(h, 'g-spe'), 'premissas dos dois veículos');
});

t('botões de sensibilidade — cinco estudos, sem espaço p/ fee, yield por padrão', function () {
  var m = H.fii.match(/<section[^>]*id="card-mx"[\s\S]*?<\/section>/)[0];
  ['yield', 'm2', 'cap', 'tir', 'moic'].forEach(function (s) {
    assert.ok(new RegExp('data-sens="' + s + '"').test(m), 'botão ' + s);
  });
  assert.ok(!/data-sens="espaco"/.test(m), 'sem botão de espaço p/ fee');
  assert.strictEqual(sensAtivo(H.fii), 'yield');
  assert.strictEqual(sensAtivo(H.antigo), 'yield');
  assert.strictEqual(base(H.fii), '9,86%', 'yield do fundo no centro');
});

t('TIR, MOIC e custo/m² do FII no centro da matriz batem com o motor', function () {
  assert.strictEqual(sensAtivo(H.tir), 'tir');
  assert.strictEqual(base(H.tir), '10,98%', 'TIR real');
  assert.strictEqual(base(H.moic), '1,64x', 'MOIC');
  assert.strictEqual(base(H.m2), '3.348', 'custo por m²');
  assert.ok(/TIR/.test(H.tir.match(/id="h-mx"[^>]*>([^<]*)</)[1]), 'título TIR');
});

t('SPE em TIR — aviso da regra da venda, sem matriz', function () {
  assert.ok(visivel(H.speTir, 'mx-aviso'), 'aviso visível');
  assert.ok(!visivel(H.speTir, 'mx-wrap'), 'matriz escondida');
  assert.ok(!visivel(H.fii, 'mx-aviso') && visivel(H.fii, 'mx-wrap'), 'FII sem aviso');
});

t('link antigo com sens=espaco abre em yield', function () {
  assert.strictEqual(sensAtivo(H.compEsp), 'yield');
  assert.strictEqual(base(H.compEsp), '−0,68', 'diferença de yield no comparativo');
});

t('TIR inexistente não vira 0,00% — subtítulo e célula dizem "sem TIR"', function () {
  assert.ok(!/0,00%/.test(subMx(H.semTir)), 'subtítulo sem 0,00%: ' + subMx(H.semTir));
  assert.ok(/sem TIR/.test(subMx(H.semTir)), 'subtítulo diz sem TIR');
  assert.strictEqual(base(H.semTir), 's/ TIR');
});

t('venda antes do fim do estabilizado — célula "—" e subtítulo explica', function () {
  assert.strictEqual(base(H.vendaCedo), '—');
  assert.ok(/ajuste o ano da venda/.test(subMx(H.vendaCedo)), subMx(H.vendaCedo));
});

t('sens inválido cai em yield; comparativo em TIR mostra o aviso', function () {
  assert.strictEqual(sensAtivo(H.sensRuim), 'yield');
  assert.ok(visivel(H.compTir, 'mx-aviso') && !visivel(H.compTir, 'mx-wrap'), 'aviso no comparativo');
});

t('eixo do cap de saída não arredonda 9,25% para 9,3%', function () {
  assert.ok(/<td><b>9,25%<\/b><\/td>/.test(H.cap925), 'linha-base 9,25%');
});

t('grupo Venda no FII e no comparativo, não na SPE', function () {
  assert.ok(visivel(H.fii, 'g-venda') && visivel(H.comp, 'g-venda'), 'visível');
  assert.ok(!visivel(H.spe, 'g-venda'), 'escondido na SPE');
});

t('custos legais em Imóvel e obra', function () {
  var g = H.padrao.match(/<details[^>]*id="g-imovel"[^>]*>[\s\S]*?<\/details>/);
  assert.ok(g && /id="i-legais"/.test(g[0]), 'campo legais dentro de Imóvel e obra');
});

t('abertura — "Estruturação do Fundo" no FII; na SPE, os custos legais', function () {
  var ab = function (h) { return h.match(/<table[^>]*id="t-ab"[^>]*>[\s\S]*?<\/table>/)[0]; };
  assert.ok(/<td>Estruturação do Fundo<\/td>/.test(ab(H.fii)), 'FII');
  assert.ok(!/Estruturação e custos legais/.test(ab(H.fii) + ab(H.comp)), 'termo antigo');
  assert.ok(/<td>Custos legais da estruturação e da compra<\/td>/.test(ab(H.spe)), 'SPE');
});

console.log('\n' + (total - falhas) + '/' + total + ' passaram');
process.exit(falhas ? 1 : 0);
