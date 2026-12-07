// Teste do botão "Baixar PDF" com o Chrome headless: node tests/pdf.js
// Copia index.html para uma pasta temporária (com <base> apontando para o repo), injeta um script que gera o PDF
// sem salvar e devolve o modelo e os bytes num <pre>. Com PDF_SAIDA=<pasta>, grava os PDFs gerados lá.
'use strict';
var cp = require('child_process'), path = require('path'), fs = require('fs'), os = require('os');
var assert = require('assert');

var CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
var raiz = path.resolve(__dirname, '..');
var baseHref = 'file:///' + raiz.replace(/\\/g, '/') + '/';
var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sim-pdf-'));
var original = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
var n = 0;

// Com o <base> da cópia, o replaceState('#…') do site resolveria contra a pasta do repo (outro documento) e o
// navegador recusaria; o calço reescreve só a URL relativa de hash para a da própria cópia. Só no teste.
var CALCO = "<script>(function () { var o = history.replaceState.bind(history);"
  + " history.replaceState = function (s, t, u) { o(s, t, typeof u === 'string' && u.charAt(0) === '#' ? location.pathname + u"
  + " : (u === location.pathname + location.search ? location.pathname : u)); }; })();</script>";
function pagina(hash, script) {
  var html = original.replace('<head>', '<head><base href="' + baseHref + '">' + CALCO)
    .replace('</body>', '<script>' + script + '</script></body>');
  var f = path.join(tmp, 'p' + (n++) + '.html');
  fs.writeFileSync(f, html);
  var perfil = fs.mkdtempSync(path.join(tmp, 'perfil-'));
  return cp.execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking',
    '--allow-file-access-from-files', '--user-data-dir=' + perfil, '--virtual-time-budget=8000', '--window-size=1280,900',
    '--dump-dom', 'file:///' + f.replace(/\\/g, '/') + hash],
    { encoding: 'utf8', timeout: 120000, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
}
function saida(dom) {
  var m = dom.match(/<pre id="teste-pdf">([^<]*)<\/pre>/);
  assert.ok(m, 'o script de teste não gravou o resultado');
  if (/^ERRO/.test(m[1])) throw new Error(m[1]);
  return m[1];
}

// gera o PDF da tela sem salvar; devolve { modelo, nome, pdf (data URI), base (centro da matriz na tela) }
var GERA = "window.addEventListener('load', function () { setTimeout(function () {"
  + "  var pre = document.createElement('pre'); pre.id = 'teste-pdf';"
  + "  function fim(t) { pre.textContent = t; document.body.appendChild(pre); }"
  + "  try { SimPDF.gerar(Simulador.contextoPDF(), { salvar: false }).then(function (r) {"
  + "    var b = document.querySelector('#t-mx td.base');"
  + "    var o = { modelo: r.modelo, nome: r.nome, layout: r.layout, pdf: r.doc.output('datauristring'), base: b ? b.textContent : null };"
  + "    fim(btoa(unescape(encodeURIComponent(JSON.stringify(o)))));"
  + "  }, function (e) { fim('ERRO ' + e); }); } catch (e) { fim('ERRO ' + e); }"
  + "}, 300); });";
// dois cliques seguidos com a geração pendente
var DUPLO = "window.addEventListener('load', function () {"
  + "  var n = 0; SimPDF.gerar = function () { n++; return new Promise(function () {}); };"
  + "  var b = document.getElementById('pdf'); b.click(); b.click();"
  + "  setTimeout(function () { var pre = document.createElement('pre'); pre.id = 'teste-pdf';"
  + "    pre.textContent = JSON.stringify({ n: n, disabled: b.disabled }); document.body.appendChild(pre); }, 300);"
  + "});";
// digita uma premissa e clica antes do recálculo da tela (120 ms): o PDF tem de ver a tela já recalculada
var DIGITA = "window.addEventListener('load', function () {"
  + "  var visto = null; SimPDF.gerar = function () { visto = document.querySelector('#kpis .kpi .v').textContent; return Promise.resolve({}); };"
  + "  var i = document.getElementById('i-aluguel'); i.value = '40'; i.dispatchEvent(new Event('input'));"
  + "  document.getElementById('pdf').click();"
  + "  setTimeout(function () { var pre = document.createElement('pre'); pre.id = 'teste-pdf';"
  + "    pre.textContent = JSON.stringify({ visto: visto, depois: document.querySelector('#kpis .kpi .v').textContent });"
  + "    document.body.appendChild(pre); }, 500);"
  + "});";
// a biblioteca não carrega
var FALHA = "window.addEventListener('load', function () {"
  + "  SimPDF._caminhos.jspdf = 'vendor/nao-existe.js';"
  + "  var b = document.getElementById('pdf'); b.click();"
  + "  setTimeout(function () { var pre = document.createElement('pre'); pre.id = 'teste-pdf';"
  + "    pre.textContent = JSON.stringify({ toast: document.getElementById('toast').textContent, disabled: b.disabled });"
  + "    document.body.appendChild(pre); }, 3000);"
  + "});";

var falhas = 0, total = 0;
function t(nome, fn) {
  total++;
  try { fn(); console.log('ok   ' + nome); }
  catch (e) { falhas++; console.log('FAIL ' + nome + '\n     ' + e.message); }
}

var HASHES = { fii: '#visao=fii', comp32: '#visao=comp&aluguel=32', speTir: '#visao=spe&sens=tir', padrao: '' };
var G = {}, DOM = {};
Object.keys(HASHES).forEach(function (k) {
  try {
    DOM[k] = pagina(HASHES[k], GERA);
    var o = JSON.parse(Buffer.from(saida(DOM[k]), 'base64').toString('utf8'));
    o.bytes = Buffer.from(o.pdf.split(',').pop(), 'base64');
    G[k] = o;
    if (process.env.PDF_SAIDA) fs.writeFileSync(path.join(process.env.PDF_SAIDA, k + '.pdf'), o.bytes);
  } catch (e) { G[k] = { erro: e.message }; }
});
function g(k) { assert.ok(!G[k].erro, 'geração falhou em ' + k + ': ' + G[k].erro); return G[k]; }
function itens(m) { return [].concat.apply([], m.premissas.map(function (gr) { return gr.itens; })); }

t('visao_fii — nome, indicadores, premissas da visão e blocos da tela', function () {
  var o = g('fii'), m = o.modelo;
  assert.ok(/^cenario-galpao-fii_fii_\d{4}-\d{2}-\d{2}\.pdf$/.test(o.nome), 'nome: ' + o.nome);
  assert.strictEqual(m.visaoRotulo, 'FII');
  assert.strictEqual(m.kpis.length, 6);
  assert.strictEqual(m.kpis[0].valor, '10,46%');
  assert.deepStrictEqual(m.premissas.map(function (gr) { return gr.grupo; }),
    ['Imóvel e obra', 'Locação', 'Taxas do fundo', 'Investidor', 'Venda — TIR e MOIC']);
  assert.ok(!itens(m).some(function (i) { return i.alterada; }), 'nenhuma premissa alterada no caso-base');
  assert.deepStrictEqual(m.blocos.map(function (b) { return b.titulo; }), ['Ano estabilizado — fundo (FII)',
    'Yield líquido meta — qual cap bruto o fundo precisa', 'Sensibilidade — yield líquido on cost do fundo',
    'Abertura do capital integralizado']);
  var base = null;
  m.blocos[2].tabela.linhas.forEach(function (l) { l.marcas.forEach(function (mc, j) { if (/\bbase\b/.test(mc)) base = l.celulas[j]; }); });
  assert.strictEqual(base, o.base, 'centro da matriz igual ao da tela');
});

t('sem_link — nenhum http no modelo, nenhuma anotação de link no PDF', function () {
  Object.keys(HASHES).forEach(function (k) {
    var o = g(k), s = JSON.stringify(o.modelo), b = o.bytes.toString('latin1');
    assert.ok(!/http/i.test(s) && !/gbrielmaia/i.test(s), k + ': link no texto');
    assert.ok(b.indexOf('/URI') < 0 && b.indexOf('/Link') < 0, k + ': anotação de link no PDF');
  });
});

t('pdf_valido — começa com %PDF- e tem página', function () {
  Object.keys(HASHES).forEach(function (k) {
    var b = g(k).bytes.toString('latin1');
    assert.strictEqual(b.slice(0, 5), '%PDF-', k);
    assert.ok(/\/Type\s*\/Page[^s]/.test(b), k + ': sem página');
  });
});

t('bloco_inteiro — título, tabela e legenda de cada bloco na mesma página', function () {
  Object.keys(HASHES).forEach(function (k) {
    var o = g(k);
    assert.ok(Array.isArray(o.layout) && o.layout.length === o.modelo.blocos.length, k + ': layout ausente');
    o.layout.forEach(function (b) {
      assert.strictEqual(b.pagFim, b.pagIni, k + ': "' + b.titulo + '" começa na p. ' + b.pagIni + ' e termina na p. ' + b.pagFim);
    });
  });
});

t('canto_da_matriz — sem setas, com ×', function () {
  var c = g('fii').modelo.blocos[2].tabela.cabecalho[0];
  assert.ok(!/[↓→]/.test(c), 'seta no canto: ' + c);
  assert.ok(/×/.test(c), 'sem ×: ' + c);
});

t('alterada_negrito — só o aluguel do link vem marcado; comparativo com taxas e SPE', function () {
  var o = g('comp32'), m = o.modelo;
  var alt = itens(m).filter(function (i) { return i.alterada; });
  assert.deepStrictEqual(alt.map(function (i) { return i.rotulo; }), ['Aluguel']);
  var grupos = m.premissas.map(function (gr) { return gr.grupo; });
  assert.ok(grupos.indexOf('Taxas do fundo') >= 0 && grupos.indexOf('SPE — lucro presumido') >= 0, grupos.join(', '));
  assert.ok(/_spe-x-fii_\d{4}-\d{2}-\d{2}\.pdf$/.test(o.nome), 'nome: ' + o.nome);
});

t('matriz_pendente — SPE em TIR: aviso no lugar da tabela', function () {
  var b = g('speTir').modelo.blocos[2];
  assert.strictEqual(b.tabela, null);
  assert.ok(b.aviso && b.aviso.length > 20, 'aviso: ' + b.aviso);
});

t('botao — "Baixar PDF" logo depois de "Copiar link"', function () {
  assert.ok(DOM.padrao, 'DOM padrão ausente');
  assert.ok(/id="share">Copiar link<\/button>\s*<button[^>]*id="pdf"[^>]*>Baixar PDF<\/button>/.test(DOM.padrao), 'botão #pdf depois de #share');
});

t('clique_duplo — uma geração só, botão desabilitado enquanto gera', function () {
  var r = JSON.parse(saida(pagina('', DUPLO)));
  assert.strictEqual(r.n, 1, 'chamadas: ' + r.n);
  assert.strictEqual(r.disabled, true);
});

t('clique_logo_depois_de_digitar — o PDF vê a tela já recalculada', function () {
  var r = JSON.parse(saida(pagina('#visao=fii', DIGITA)));
  assert.ok(r.visto !== null, 'gerar não foi chamado');
  assert.strictEqual(r.visto, r.depois, 'tela no clique (' + r.visto + ') ≠ tela recalculada (' + r.depois + ')');
  assert.notStrictEqual(r.depois, '10,46%', 'o aluguel digitado não mudou o yield');
});

t('falha_de_carga — aviso e botão de volta', function () {
  var r = JSON.parse(saida(pagina('', FALHA)));
  assert.ok(/Não foi possível gerar o PDF/.test(r.toast), 'toast: ' + r.toast);
  assert.strictEqual(r.disabled, false);
});

console.log('\n' + (total - falhas) + '/' + total + ' passaram');
process.exit(falhas ? 1 : 0);
