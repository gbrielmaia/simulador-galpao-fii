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
function url(f) { return 'file:///' + f.replace(/\\/g, '/'); }
function copia(script) {
  var html = original.replace('<head>', '<head><base href="' + baseHref + '">' + CALCO)
    .replace('</body>', '<script>' + script + '</script></body>');
  var f = path.join(tmp, 'p' + (n++) + '.html');
  fs.writeFileSync(f, html);
  return f;
}
function chrome(alvo) {
  var perfil = fs.mkdtempSync(path.join(tmp, 'perfil-'));
  try {
    return cp.execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking',
      '--allow-file-access-from-files', '--user-data-dir=' + perfil, '--virtual-time-budget=8000', '--window-size=1280,900',
      '--dump-dom', alvo], { encoding: 'utf8', timeout: 120000, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  } finally { fs.rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}
function pagina(hash, script) { return chrome(url(copia(script)) + hash); }
// a página dentro de iframes de larguras dadas (o headless não desce a janela abaixo de ~484 px); cada iframe manda
// a medida do cabeçalho do painel por postMessage
var MEDE = "window.addEventListener('load', function () { setTimeout(function () {"
  + "  var a = document.getElementById('inputs').getBoundingClientRect(), h = document.querySelector('.inputs-head');"
  + "  var t = document.querySelector('.inputs-head h2').getBoundingClientRect();"
  + "  var bs = [].map.call(document.querySelectorAll('.btns button'), function (b) { var r = b.getBoundingClientRect();"
  + "    return { top: Math.round(r.top), h: Math.round(r.height), l: Math.round(r.left), r: Math.round(r.right) }; });"
  + "  parent.postMessage(JSON.stringify({ w: innerWidth, aL: Math.round(a.left), aR: Math.round(a.right), sw: h.scrollWidth, cw: h.clientWidth,"
  + "    tTop: Math.round(t.top), tH: Math.round(t.height), bs: bs }), '*');"
  + "}, 300); });";
function larguras(ws) {
  var f = copia(MEDE);
  var html = '<!DOCTYPE html><html><body style="margin:0"><pre id="teste-pdf"></pre>'
    + ws.map(function (w) { return '<iframe style="width:' + w + 'px;height:700px;border:0;display:block" src="' + url(f) + '"></iframe>'; }).join('')
    + '<script>window.addEventListener("message", function (e) { document.getElementById("teste-pdf").textContent += e.data + "\\n"; });</script></body></html>';
  var o = path.join(tmp, 'p' + (n++) + '.html');
  fs.writeFileSync(o, html);
  return saida(chrome(url(o))).trim().split('\n').filter(Boolean).map(function (l) { return JSON.parse(l); });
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
  + "    var o = { modelo: r.modelo, nome: r.nome, layout: r.layout, pdf: r.doc.output('datauristring'), base: b ? b.textContent : null,"
  + "      hero: document.querySelector('#kpis .kpi.hero .v').textContent, telaKpis: document.querySelectorAll('#kpis .kpi').length,"
  + "      paginas: r.doc.getNumberOfPages() };"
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

function grava(obj) { return "var pre = document.createElement('pre'); pre.id = 'teste-pdf'; pre.textContent = JSON.stringify(" + obj + "); document.body.appendChild(pre);"; }
// clica em Baixar PDF e troca de visão no mesmo instante (antes de a biblioteca carregar)
var CORRIDA = "window.addEventListener('load', function () {"
  + "  var orig = SimPDF.gerar; SimPDF.gerar = function (ctx) { var p = orig(ctx, { salvar: false });"
  + "    p.then(function (r) { var m = r.modelo; " + grava("{ visao: m.visaoRotulo, kpi: m.kpis[0].rotulo, bloco: m.blocos[0].titulo, nome: r.nome }") + " },"
  + "      function (e) { " + grava("{ erro: String(e) }") + " }); return p; };"
  + "  document.getElementById('pdf').click();"
  + "  document.querySelector('nav.visoes button[data-visao=\"spe\"]').click();"
  + "});";
// o recálculo do clique lança erro
var RENDER_LANCA = "window.addEventListener('load', function () {"
  + "  Engine.simulate = function () { throw new Error('teste'); };"
  + "  var b = document.getElementById('pdf'); try { b.click(); } catch (e) {}"
  + "  setTimeout(function () { " + grava("{ toast: document.getElementById('toast').textContent, disabled: b.disabled }") + " }, 500);"
  + "});";
// a geração falha 1,5 s depois do clique: o aviso de erro tem de continuar visível um tempo
var TOAST = "window.addEventListener('load', function () {"
  + "  SimPDF.gerar = function () { return new Promise(function (ok, falha) { setTimeout(function () { falha(new Error('x')); }, 1500); }); };"
  + "  document.getElementById('pdf').click();"
  + "  setTimeout(function () { var el = document.getElementById('toast');"
  + "    " + grava("{ toast: el.textContent, on: el.classList.contains('on') }") + " }, 2300);"
  + "});";
// falha de carga e nova tentativa com o caminho certo
var RETENTA = "window.addEventListener('load', function () {"
  + "  var c = SimPDF._caminhos, certo = c.jspdf; c.jspdf = 'vendor/nao-existe.js';"
  + "  SimPDF.gerar(Simulador.contextoPDF(), { salvar: false }).then(function () { " + grava("{ erro: 'a 1a tentativa devia falhar' }") + " },"
  + "    function () { c.jspdf = certo; return SimPDF.gerar(Simulador.contextoPDF(), { salvar: false }).then(function (r) {"
  + "      " + grava("{ ok: true, paginas: r.doc.getNumberOfPages() }") + " }, function (e) { " + grava("{ erro: String(e) }") + " }); });"
  + "});";

var falhas = 0, total = 0;
function t(nome, fn) {
  total++;
  try { fn(); console.log('ok   ' + nome); }
  catch (e) { falhas++; console.log('FAIL ' + nome + '\n     ' + e.message); }
}

var HASHES = { fii: '#visao=fii', comp32: '#visao=comp&aluguel=32', speTir: '#visao=spe&sens=tir', padrao: '',
  obra: '#visao=fii&custoObra=2300&sens=moic' };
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
// o PDF de anexo de proposta: visão FII sem a meta de yield ({ semMeta: true })
try {
  DOM.fiiSemMeta = pagina('#visao=fii', GERA.replace('{ salvar: false }', '{ salvar: false, semMeta: true }'));
  G.fiiSemMeta = JSON.parse(Buffer.from(saida(DOM.fiiSemMeta), 'base64').toString('utf8'));
  G.fiiSemMeta.bytes = Buffer.from(G.fiiSemMeta.pdf.split(',').pop(), 'base64');
  if (process.env.PDF_SAIDA) fs.writeFileSync(path.join(process.env.PDF_SAIDA, 'fiiSemMeta.pdf'), G.fiiSemMeta.bytes);
} catch (e) { G.fiiSemMeta = { erro: e.message }; }
function g(k) { assert.ok(!G[k].erro, 'geração falhou em ' + k + ': ' + G[k].erro); return G[k]; }
function itens(m) { return [].concat.apply([], m.premissas.map(function (gr) { return gr.itens; })); }

t('visao_fii — nome, indicadores, premissas da visão e blocos da tela', function () {
  var o = g('fii'), m = o.modelo;
  assert.ok(/^cenario-galpao-fii_fii_\d{4}-\d{2}-\d{2}\.pdf$/.test(o.nome), 'nome: ' + o.nome);
  assert.strictEqual(m.visaoRotulo, 'FII');
  assert.strictEqual(m.kpis.length, 5, 'cinco indicadores: a tela tem seis, sai o espaço para fee');
  assert.strictEqual(o.telaKpis, 6, 'a tela continua com seis');
  assert.strictEqual(m.kpis[0].valor, o.hero, 'yield do PDF igual ao destaque da tela');
  assert.deepStrictEqual(m.premissas.map(function (gr) { return gr.grupo; }),
    ['Imóvel e obra', 'Locação', 'Taxas do fundo', 'Investidor', 'Venda — TIR e MOIC']);
  assert.ok(!itens(m).some(function (i) { return i.alterada; }), 'nenhuma premissa alterada no caso-base');
  assert.deepStrictEqual(m.blocos.map(function (b) { return b.titulo; }), ['Ano estabilizado — fundo (FII)',
    'Yield líquido meta — qual cap bruto o fundo precisa', 'Abertura do capital integralizado'], 'a matriz sai do fluxo e vai para a página de sensibilidades');
  assert.strictEqual(centro(m.sensibilidades[0]), o.base, 'centro da matriz de yield igual ao da tela');
});

t('sem_meta — anexo de proposta: sem indicador, premissa, bloco nem cor de meta; o resto igual ao FII', function () {
  var o = g('fiiSemMeta'), m = o.modelo, f = g('fii').modelo, META = /\bmeta\b/i;
  assert.deepStrictEqual(m.kpis.map(function (k) { return k.rotulo; }),
    ['Yield líquido on cost — fundo', 'Cap rate bruto', 'Capital integralizado', 'Custo do veículo ÷ receita']);
  assert.strictEqual(m.kpis[0].valor, f.kpis[0].valor, 'mesmo yield');
  assert.strictEqual(m.kpis[0].detalhe, 'resultado do investidor ÷ capital');
  assert.ok(!itens(m).some(function (i) { return META.test(i.rotulo); }), 'premissa da meta saiu');
  assert.strictEqual(itens(m).length, itens(f).length - 1, 'só a premissa da meta saiu');
  assert.deepStrictEqual(m.blocos.map(function (b) { return b.titulo; }),
    ['Ano estabilizado — fundo (FII)', 'Abertura do capital integralizado']);
  m.sensibilidades.forEach(function (s) {
    assert.ok(!s.cor, s.estudo + ': sem cor de meta');
    s.tabela.linhas.forEach(function (l) { l.marcas.forEach(function (mc) { assert.ok(!/\b(ok|mid)\b/.test(mc), s.estudo + ': ' + mc); }); });
  });
  assert.deepStrictEqual(m.sensibilidades.map(centro), f.sensibilidades.map(centro), 'mesmos centros');
  var tudo = JSON.stringify([m.kpis, m.premissas, m.blocos, m.sensibilidades.map(function (s) { return [s.titulo, s.eixos, s.venda]; }), m.notaMetodo]);
  assert.ok(!META.test(tudo), 'sobrou "meta" no modelo: ' + (tudo.match(/.{40}\bmeta\b.{40}/i) || [''])[0]);
  // sem o bloco da meta, a abertura do capital fica só na p. 2 e as sensibilidades sobem para ela
  var L = sens(o);
  assert.strictEqual(o.paginas, 2, 'duas páginas: ' + o.paginas);
  assert.ok(L && L.pagIni === 2 && L.pagFim === 2, 'sensibilidades inteiras na p. 2: ' + JSON.stringify(L));
  assert.strictEqual(g('fii').paginas, 3, 'com a meta, seguem em página própria (3 páginas)');
});

// a célula do cenário atual (marca "base") de um estudo
function centro(s) {
  var base = null;
  s.tabela.linhas.forEach(function (l) { l.marcas.forEach(function (mc, j) { if (/\bbase\b/.test(mc)) base = l.celulas[j]; }); });
  return base;
}
function sens(o) { return o.layout.filter(function (b) { return b.titulo === 'Sensibilidades'; })[0]; }

t('sensibilidades_fii — os cinco estudos dos botões, todos com matriz, numa página só (2 × 3, o sexto é a venda)', function () {
  var o = g('fii'), ss = o.modelo.sensibilidades;
  assert.deepStrictEqual(ss.map(function (s) { return s.estudo; }), ['yield', 'm2', 'cap', 'tir', 'moic']);
  ss.forEach(function (s) { assert.ok(!s.pendente && s.tabela && s.tabela.linhas.length === 7 && s.tabela.cabecalho.length === 8, s.estudo + ': matriz 7 × 7'); });
  assert.deepStrictEqual(ss.map(function (s) { return s.titulo; }), ['Yield líquido on cost do fundo',
    'Custo por m² do investidor do fundo (R$/m²)', 'Cap rate bruto do fundo', 'TIR real do investidor no fundo', 'MOIC do investidor no fundo']);
  assert.deepStrictEqual(ss.map(centro), ['9,86%', '3.348', '11,95%', '10,98%', '1,64x'], 'centros = caso-base do motor');
  var L = sens(o);
  assert.ok(L, 'página de sensibilidades ausente');
  assert.strictEqual(L.pagIni, L.pagFim, 'sensibilidades em mais de uma página');
  assert.strictEqual(L.pagIni, o.paginas, 'a página de sensibilidades é a última');
  assert.deepStrictEqual(L.quadrantes, ['Yield líquido on cost do fundo', 'Custo por m² do investidor do fundo (R$/m²)',
    'Cap rate bruto do fundo', 'TIR real do investidor no fundo', 'MOIC do investidor no fundo', 'Venda no caso-base']);
  assert.ok(L.colunas[0] === L.colunas[2] && L.colunas[1] === L.colunas[3] && L.colunas[0] < L.colunas[1], 'duas colunas: ' + L.colunas);
});

t('sensibilidades_independem_do_botao — com MOIC escolhido na tela, o PDF traz os cinco estudos', function () {
  var o = g('obra'), ss = o.modelo.sensibilidades;
  assert.deepStrictEqual(ss.map(function (s) { return s.estudo; }), ['yield', 'm2', 'cap', 'tir', 'moic']);
  assert.strictEqual(centro(ss[4]), o.base, 'MOIC do PDF igual ao centro da tela');
});

t('obra_total — linha calculada logo depois de extras e contingência; negrito só se a obra mudou', function () {
  ['fii', 'obra'].forEach(function (k) {
    var gr = g(k).modelo.premissas[0], i = gr.itens.map(function (x) { return x.rotulo; }).indexOf('Extras e contingência');
    var it = gr.itens[i + 1];
    assert.ok(it && /^\(=\) Obra total com extras e contingência/.test(it.rotulo), k + ': linha da obra total ausente');
    assert.strictEqual(it.calculada, true);
    assert.strictEqual(it.unidade, 'R$');
    assert.strictEqual(it.valor, k === 'fii' ? '72.065.000' : '73.088.526', k);
    assert.strictEqual(it.alterada, k === 'obra', k + ': negrito');
  });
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
    assert.ok(Array.isArray(o.layout) && o.layout.length === o.modelo.blocos.length + 1, k + ': layout ausente (blocos + sensibilidades)');
    o.layout.forEach(function (b) {
      assert.strictEqual(b.pagFim, b.pagIni, k + ': "' + b.titulo + '" começa na p. ' + b.pagIni + ' e termina na p. ' + b.pagFim);
    });
  });
});

t('sem_espaco_no_kpi — o indicador de espaço para fee fica só na tela', function () {
  Object.keys(HASHES).forEach(function (k) {
    var ks = g(k).modelo.kpis;
    assert.strictEqual(ks.length, 5, k + ': ' + ks.length + ' indicadores');
    assert.ok(!ks.some(function (x) { return /espaço para fee/i.test(x.rotulo) || /espaço/i.test(x.detalhe); }), k + ': espaço para fee nos indicadores');
  });
});

t('canto_da_matriz — sem setas, com ×, nos cinco estudos', function () {
  g('fii').modelo.sensibilidades.forEach(function (s) {
    var c = s.tabela.cabecalho[0];
    assert.ok(!/[↓→]/.test(c), s.estudo + ': seta no canto: ' + c);
    assert.ok(/×/.test(c), s.estudo + ': sem ×: ' + c);
  });
});

t('alterada_negrito — só o aluguel do link vem marcado; comparativo com taxas e SPE', function () {
  var o = g('comp32'), m = o.modelo;
  var alt = itens(m).filter(function (i) { return i.alterada; });
  assert.deepStrictEqual(alt.map(function (i) { return i.rotulo; }), ['Aluguel']);
  var grupos = m.premissas.map(function (gr) { return gr.grupo; });
  assert.ok(grupos.indexOf('Taxas do fundo') >= 0 && grupos.indexOf('SPE — lucro presumido') >= 0, grupos.join(', '));
  assert.ok(/_spe-x-fii_\d{4}-\d{2}-\d{2}\.pdf$/.test(o.nome), 'nome: ' + o.nome);
});

t('matriz_pendente — SPE: três matrizes e, no quarto quadrante, o aviso de TIR e MOIC', function () {
  var o = g('speTir'), ss = o.modelo.sensibilidades;
  assert.deepStrictEqual(ss.map(function (s) { return s.pendente; }), [false, false, false, true, true]);
  ss.forEach(function (s) { assert.strictEqual(!s.tabela, s.pendente, s.estudo); });
  assert.ok(o.modelo.avisoSens && /regra de tributação da venda/.test(o.modelo.avisoSens), 'aviso: ' + o.modelo.avisoSens);
  var L = sens(o);
  assert.deepStrictEqual(L.quadrantes.slice(3), ['TIR e MOIC']);
  assert.strictEqual(L.quadrantes.length, 4);
  assert.strictEqual(L.pagIni, L.pagFim);
});

t('comparativo — três matrizes da diferença SPE − FII, sem cor de meta', function () {
  var ss = g('comp32').modelo.sensibilidades.filter(function (s) { return !s.pendente; });
  assert.deepStrictEqual(ss.map(function (s) { return s.estudo; }), ['yield', 'm2', 'cap']);
  ss.forEach(function (s) {
    assert.ok(s.dif && !s.cor && /SPE − FII/.test(s.titulo), s.estudo + ': ' + s.titulo);
    assert.ok(!s.tabela.linhas.some(function (l) { return l.marcas.some(function (mc) { return /\b(ok|mid)\b/.test(mc); }); }), s.estudo + ': cor de meta');
  });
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
  assert.notStrictEqual(r.depois, '9,86%', 'o aluguel digitado não mudou o yield');
});

t('falha_de_carga — aviso e botão de volta', function () {
  var r = JSON.parse(saida(pagina('', FALHA)));
  assert.ok(/Não foi possível gerar o PDF/.test(r.toast), 'toast: ' + r.toast);
  assert.strictEqual(r.disabled, false);
});

t('corrida_de_visao — trocar de visão durante a carga não mistura o PDF', function () {
  var r = JSON.parse(saida(pagina('#visao=fii', CORRIDA)));
  assert.ok(!r.erro, r.erro);
  assert.strictEqual(r.visao, 'FII');
  assert.ok(/fundo/.test(r.kpi) && !/SPE/.test(r.kpi), 'indicador de outra visão: ' + r.kpi);
  assert.strictEqual(r.bloco, 'Ano estabilizado — fundo (FII)');
  assert.ok(/_fii_/.test(r.nome), r.nome);
});

// "Premissas" + três botões não cabem numa linha do painel (380 px menos a barra de rolagem do Windows): a fileira
// de botões desce inteira para baixo do título; só a 320 px "Baixar PDF" vai para uma segunda fileira.
t('cabecalho_do_painel — botões inteiros, sem quebrar o texto, dentro do painel', function () {
  larguras([320, 375, 390, 1280]).forEach(function (m) {
    var top = m.bs[0].top;
    m.bs.forEach(function (b, i) {
      assert.ok(b.h <= 32, m.w + ' px: botão ' + i + ' quebrou o texto (altura ' + b.h + ')');
      if (m.w >= 375) assert.strictEqual(b.top, top, m.w + ' px: botões em linhas diferentes');
      assert.ok(b.l >= m.aL && b.r <= m.aR, m.w + ' px: botão ' + i + ' passa da borda do painel');
    });
    assert.ok(m.sw <= m.cw, m.w + ' px: cabeçalho transborda (' + m.sw + ' > ' + m.cw + ')');
  });
});

t('render_que_lanca — o botão não trava e o aviso aparece', function () {
  var r = JSON.parse(saida(pagina('', RENDER_LANCA)));
  assert.ok(/Não foi possível gerar o PDF/.test(r.toast), 'toast: ' + r.toast);
  assert.strictEqual(r.disabled, false);
});

t('aviso_de_erro_visivel — o toast de "Gerando PDF…" não apaga o aviso de erro', function () {
  var r = JSON.parse(saida(pagina('', TOAST)));
  assert.ok(/Não foi possível gerar o PDF/.test(r.toast), 'toast: ' + r.toast);
  assert.strictEqual(r.on, true, 'aviso de erro sumiu 0,8 s depois de aparecer');
});

t('nova_tentativa — depois de uma falha de carga, o próximo clique gera', function () {
  var r = JSON.parse(saida(pagina('#visao=fii', RETENTA)));
  assert.ok(!r.erro, r.erro);
  assert.ok(r.ok && r.paginas >= 1);
});

fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
console.log('\n' + (total - falhas) + '/' + total + ' passaram');
process.exit(falhas ? 1 : 0);
