// Botão "Baixar PDF": o cenário da tela num PDF limpo (A4 em pé, identidade da casa, sem link).
// Os números vêm do que o render() já montou no DOM; as premissas da visão e os estudos de sensibilidade (todos os
// dos botões, montados pela mesma função da tela) vêm do index.html (Simulador.contextoPDF). Os estudos vão numa
// página própria, em quadrantes. A biblioteca (vendor/), as fontes e o logo (assets/pdf-recursos.js) carregam no 1º clique.
(function (root) {
  'use strict';
  var D = root.document;
  var ROTULO = { spe: 'SPE', fii: 'FII', comp: 'SPE x FII' };
  var ARQ = { spe: 'spe', fii: 'fii', comp: 'spe-x-fii' };
  var CARTOES = ['card-res', 'card-meta', 'card-ab'];   // a matriz da tela (card-mx) vira a página de sensibilidades
  var CURTO = { yield: 'Yield', m2: 'Custo/m²', cap: 'Cap bruto', tir: 'TIR', moic: 'MOIC' };
  var COR = { ink: [20, 19, 16], corpo: [69, 66, 61], soft: [107, 104, 98], mute: [154, 149, 141], filete: [203, 198, 189],
    paper2: [228, 224, 217], destaque: [244, 243, 241], branco: [255, 255, 255] };
  // A4 em mm
  var PW = 210, PH = 297, M = 14, W = PW - 2 * M, TOPO2 = 16, LIMITE = PH - 18;

  function dois(n) { return (n < 10 ? '0' : '') + n; }
  function nomeArquivo(visao, data) {
    return 'cenario-galpao-fii_' + ARQ[visao] + '_' + data.getFullYear() + '-' + dois(data.getMonth() + 1) + '-' + dois(data.getDate()) + '.pdf';
  }
  // valor + unidade como texto corrido: "R$ 20.000.000", "0,6% a.a.", "1 mês", "ano 6", "sim"
  function valorComUnidade(v, u) {
    if (!u) return v;
    if (u === '0 ou 1') return v === '1' ? 'sim' : v === '0' ? 'não' : v;   // o motor usa a chave como multiplicador
    if (u === 'ano') return 'ano ' + v;
    if (/^R\$/.test(u)) return 'R$ ' + v + u.slice(2);
    if (u.charAt(0) === '%') return v + u;
    if (v === '1') u = { meses: 'mês', 'aluguéis': 'aluguel' }[u] || u;
    return v + ' ' + u;
  }
  function txt(el) { return el ? el.textContent.replace(/ /g, ' ').replace(/\s+/g, ' ').trim() : ''; }
  function visivel(el) { for (; el && el !== D.body; el = el.parentNode) if (el.hidden) return false; return !!el; }

  // ---------- modelo: o que a tela mostra, em texto
  function tabela(t) {
    if (!t) return null;
    var tr = t.querySelector('thead tr');
    var cab = tr ? [].map.call(tr.children, txt) : null;
    if (cab && cab.length) cab[0] = canto(cab[0]);
    var linhas = [].map.call(t.querySelectorAll('tbody tr'), function (r) {
      var tds = [].slice.call(r.children);
      return { celulas: tds.map(txt), classe: r.className || '', marcas: tds.map(function (td) { return td.className || ''; }),
        recuo: tds.length > 0 && /^ /.test(tds[0].textContent) };
    });
    return { cabecalho: cab, linhas: linhas };
  }
  // a fonte não tem a seta para baixo: o canto da matriz vira "linhas × colunas"
  function canto(c) { return c.replace(/\s*↓\s*/, ' × ').replace(/\s*→\s*$/, ''); }
  // um estudo de sensibilidade (montarSens do index.html) em texto, para um quadrante
  function estudo(s) {
    return { estudo: s.estudo, titulo: s.nome.charAt(0).toUpperCase() + s.nome.slice(1), eixos: s.eixos, venda: s.venda || '',
      pendente: s.pendente, cor: s.cor, dif: s.dif,
      tabela: s.pendente ? null : { cabecalho: [canto(s.cabecalho[0])].concat(s.cabecalho.slice(1)),
        linhas: s.linhas.map(function (l) { return { celulas: l.celulas.slice(), classe: '', marcas: l.marcas.slice(), recuo: false }; }) } };
  }
  function bloco(s) {
    var wrap = s.querySelector('.tbl-wrap'), aviso = s.querySelector('#mx-aviso'), leg = s.querySelector('.legend');
    var nota = s.querySelector('p.note:not(#mx-aviso)');
    var pendente = !visivel(wrap);
    return {
      titulo: txt(s.querySelector('h2')), sub: txt(s.querySelector('p.sub')),
      tabela: pendente ? null : tabela(wrap.querySelector('table')),
      aviso: pendente && visivel(aviso) ? txt(aviso) : null,
      legenda: leg && visivel(leg) ? [].map.call(leg.querySelectorAll('span'), txt) : [],
      nota: nota && visivel(nota) ? (txt(nota) || null) : null
    };
  }
  function modelo(ctx) {
    var d = ctx.data;
    return {
      visaoRotulo: ROTULO[ctx.visao],
      data: dois(d.getDate()) + '/' + dois(d.getMonth() + 1) + '/' + d.getFullYear(),
      eyebrow: txt(D.querySelector('header .eyebrow')),
      titulo: txt(D.querySelector('header h1')),
      // o indicador de espaço para fee até a meta fica só na tela (o valor segue na tabela da meta)
      kpis: [].filter.call(D.querySelectorAll('#kpis .kpi'), function (k) {
        return !/^Espaço para fee/i.test(txt(k.querySelector('.l')));
      }).map(function (k) {
        return { rotulo: txt(k.querySelector('.l')), valor: txt(k.querySelector('.v')), detalhe: txt(k.querySelector('.d')) };
      }),
      premissas: ctx.premissas,
      blocos: CARTOES.map(function (id) { return D.getElementById(id); }).filter(visivel).map(bloco),
      sensibilidades: (ctx.sensibilidades || []).map(estudo),
      avisoSens: txt(D.getElementById('mx-aviso')),
      notaMetodo: txt(D.querySelector('footer'))
    };
  }

  // { semMeta: true }: o PDF sai sem a meta de yield do investidor — sem o indicador e a premissa da meta, sem o bloco
  // "Yield líquido meta" e sem a cor de meta nas matrizes. É o PDF que vai de anexo em proposta; a tela e o botão
  // "Baixar PDF" seguem com a meta. ("metade" do terreno não casa: \bmeta\b.)
  var META = /\bmeta\b/i;
  function semMeta(m) {
    m.kpis = m.kpis.filter(function (k) { return !META.test(k.rotulo); }).map(function (k) {
      if (!META.test(k.detalhe)) return k;
      var carga = (k.detalhe.match(/\(carga \d{4}\)/) || [''])[0];
      return { rotulo: k.rotulo, valor: k.valor, detalhe: 'resultado do investidor ÷ capital' + (carga ? ' ' + carga : '') };
    });
    m.premissas = m.premissas.map(function (g) {
      return { grupo: g.grupo, itens: g.itens.filter(function (i) { return !META.test(i.rotulo); }) };
    }).filter(function (g) { return g.itens.length; });
    m.blocos = m.blocos.filter(function (b) { return !META.test(b.titulo); });
    m.sensibilidades.forEach(function (s) {
      s.cor = false;
      if (s.tabela) s.tabela.linhas.forEach(function (l) {
        l.marcas = l.marcas.map(function (mc) { return mc.replace(/\b(ok|mid)\b/g, '').trim(); });
      });
    });
    return m;
  }

  // ---------- carga da biblioteca, das fontes e do logo (uma vez; se falhar, tenta de novo no próximo clique)
  var carga = null;
  function script(src) {
    return new Promise(function (ok, falha) {
      var s = D.createElement('script'); s.src = src;
      s.onload = ok; s.onerror = function () { falha(new Error('não carregou ' + src)); };
      D.head.appendChild(s);
    });
  }
  function carregar() {
    var c = SimPDF._caminhos;
    if (!carga) carga = script(c.jspdf).then(function () { return script(c.autotable); })
      .then(function () { return script(c.recursos); })
      .then(function () {
        if (!root.jspdf || !root.jspdf.jsPDF || !root.jspdf.jsPDF.API.autoTable || !root.SimPDFRecursos) throw new Error('recursos do PDF ausentes');
      })
      .catch(function (e) { carga = null; throw e; });
    return carga;
  }

  // ---------- desenho
  function desenhar(m) {
    var R = root.SimPDFRecursos, doc = new root.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    [['HankenGrotesk-Regular', 'Hanken', 'normal'], ['HankenGrotesk-Bold', 'Hanken', 'bold'],
     ['HankenGrotesk-SemiBold', 'HankenSemi', 'normal'], ['Syne-Bold', 'Syne', 'bold']].forEach(function (f) {
      doc.addFileToVFS(f[0] + '.ttf', R.fontes[f[0]]); doc.addFont(f[0] + '.ttf', f[1], f[2]);
    });
    doc.setProperties({ title: 'Cenário — FII de desenvolvimento de galpão logístico', author: 'Chess Capital' });
    function fonte(nome, estilo, tam, cor) { doc.setFont(nome, estilo); doc.setFontSize(tam); doc.setTextColor.apply(doc, cor); }
    function linha(x1, y1, x2, y2, larg, cor) { doc.setLineWidth(larg); doc.setDrawColor.apply(doc, cor); doc.line(x1, y1, x2, y2); }
    function paragrafo(texto, y, tam, cor) {
      fonte('Hanken', 'normal', tam, cor);
      var ls = doc.splitTextToSize(texto, W), alt = tam * 0.3528 * 1.35;
      ls.forEach(function (l) { if (y + alt > LIMITE) { doc.addPage(); y = TOPO2; } doc.text(l, M, y + alt * 0.8); y += alt; });
      return y;
    }
    function cabe(y, alt) { if (y + alt > LIMITE) { doc.addPage(); return TOPO2; } return y; }

    // topo: faixa preta só com o logo; eyebrow, título e visão em branco; filete preto
    doc.setFillColor.apply(doc, COR.ink); doc.rect(0, 0, PW, 18, 'F');
    var lh = 6.5; doc.addImage(R.logoBranco, 'PNG', M, (18 - lh) / 2, lh * R.logoW / R.logoH, lh);
    fonte('HankenSemi', 'normal', 7, COR.mute); doc.setCharSpace(0.35); doc.text(m.eyebrow.toUpperCase(), M, 26.5); doc.setCharSpace(0);
    fonte('Syne', 'bold', 15, COR.ink);
    var tl = doc.splitTextToSize(m.titulo, W), y = 33;
    tl.forEach(function (l) { doc.text(l, M, y); y += 6.2; });
    fonte('Hanken', 'normal', 9, COR.soft); doc.text('Visão: ' + m.visaoRotulo + ' · cenário de ' + m.data, M, y);
    y += 4; linha(M, y, PW - M, y, 0.4, COR.ink); y += 6;

    // indicadores: até 3 por linha, com filetes; a linha incompleta divide a largura entre as suas células (3 + 2).
    // Quatro saem 2 + 2 (sem a meta), para não sobrar um indicador sozinho na largura toda.
    var ch = 18, nK = m.kpis.length, pl = nK === 4 ? 2 : 3, linhasK = Math.ceil(nK / pl);
    doc.setLineWidth(0.2); doc.setDrawColor.apply(doc, COR.filete);
    m.kpis.forEach(function (k, i) {
      var lin = Math.floor(i / pl), cw = W / Math.min(pl, nK - lin * pl), x = M + (i % pl) * cw, yy = y + lin * ch;
      doc.rect(x, yy, cw, ch);
      fonte('HankenSemi', 'normal', 6.3, COR.mute);
      doc.splitTextToSize(k.rotulo.toUpperCase(), cw - 6).slice(0, 2).forEach(function (l, j) { doc.text(l, x + 3, yy + 4.3 + j * 2.5); });
      fonte('Syne', 'bold', 13, COR.ink); doc.text(k.valor, x + 3, yy + 11.9);
      fonte('Hanken', 'normal', 7, COR.soft); doc.text(doc.splitTextToSize(k.detalhe, cw - 6)[0] || '', x + 3, yy + 15.8);
    });
    y += linhasK * ch + 7;

    // premissas: duas colunas de grupos, com o número de linhas mais parecido possível
    var alt = m.premissas.some(function (g) { return g.itens.some(function (i) { return i.alterada; }); });
    var tam = m.premissas.map(function (g) { return g.itens.length + 1; }), tot = tam.reduce(function (a, b) { return a + b; }, 0);
    var corte = 0, melhor = Infinity, acc = 0;
    for (var k = 0; k <= tam.length; k++) { var dif = Math.abs(tot - 2 * acc); if (dif < melhor) { melhor = dif; corte = k; } acc += tam[k] || 0; }
    var colunas = [m.premissas.slice(0, corte), m.premissas.slice(corte)];
    var est = Math.max.apply(null, colunas.map(function (gs) { return gs.reduce(function (a, g) { return a + 4.9 + 3.9 * g.itens.length; }, 0); }));
    y = cabe(y, 10 + est);
    fonte('Syne', 'bold', 10.5, COR.ink); doc.text('Premissas', M, y + 3.5);
    if (alt) { fonte('Hanken', 'normal', 7.5, COR.soft); doc.text('Em negrito, as premissas diferentes do caso-base do simulador.', PW - M, y + 3.5, { align: 'right' }); }
    y += 6;
    var pw = (W - 8) / 2, fim = y;
    colunas.forEach(function (gs, ci) {
      var body = [];
      gs.forEach(function (g) {
        body.push([{ content: g.grupo.toUpperCase(), colSpan: 2,
          styles: { font: 'HankenSemi', fontSize: 6.6, textColor: COR.ink, cellPadding: { top: 2.0, bottom: 0.7, left: 0, right: 0 }, lineWidth: 0 } }]);
        g.itens.forEach(function (it) {
          var st = it.alterada ? { fontStyle: 'bold', textColor: COR.ink } : {};
          if (it.calculada) st.textColor = COR.ink;   // conta feita com as premissas acima, não premissa
          body.push([{ content: it.rotulo, styles: st }, { content: valorComUnidade(it.valor, it.unidade), styles: st }]);
        });
      });
      doc.autoTable({ startY: y, margin: { left: M + ci * (pw + 8), right: PW - (M + ci * (pw + 8) + pw), top: TOPO2, bottom: PH - LIMITE },
        tableWidth: pw, body: body, theme: 'plain', showHead: false,
        styles: { font: 'Hanken', fontStyle: 'normal', fontSize: 7.5, textColor: COR.corpo, cellPadding: { top: 0.7, bottom: 0.7, left: 0, right: 0 },
          lineColor: COR.paper2, lineWidth: { bottom: 0.1 }, overflow: 'linebreak' },
        columnStyles: { 1: { halign: 'right', cellWidth: 33 } } });
      fim = Math.max(fim, doc.lastAutoTable.finalY);
    });
    y = fim + 8;

    // blocos da tela: título, subtítulo, tabela (ou aviso), legenda e nota. Um bloco que cabe numa página
    // inteira não se parte: se não cabe no que sobra desta, começa na próxima.
    var layout = [];
    m.blocos.forEach(function (b) {
      var est = alturaBloco(b);
      if (y + est > LIMITE && est <= LIMITE - TOPO2) { doc.addPage(); y = TOPO2; }
      else y = cabe(y, 5.5 + linhasDe(b.sub, 7.5) * 3.6 + 14);
      var pagIni = doc.getCurrentPageInfo().pageNumber;
      fonte('Syne', 'bold', 10.5, COR.ink); doc.text(b.titulo, M, y + 3.5); y += 5.5;
      if (b.sub) y = paragrafo(b.sub, y, 7.5, COR.soft) + 1.5;
      if (b.tabela) y = tabelaPDF(b.tabela, y) + 2;
      if (b.aviso) y = paragrafo(b.aviso, y, 8, COR.corpo) + 1;
      if (b.legenda.length) y = legenda(b.legenda, y);
      if (b.nota) y = paragrafo(b.nota, y + 1, 7, COR.mute);
      layout.push({ titulo: b.titulo, pagIni: pagIni, pagFim: doc.getCurrentPageInfo().pageNumber });
      y += 7;
    });
    // as sensibilidades abrem página própria; se cabem (com a nota de método) no que sobra da página corrente, sobem
    // para ela — desenha na página nova, mede, apaga e redesenha embaixo (o desenho é determinístico).
    if (m.sensibilidades.length) {
      var pagAntes = doc.getNumberOfPages(), yAntes = y;
      y = sensibilidades(m, layout, null);
      fonte('Hanken', 'normal', 6.8, COR.mute);
      var altNota = doc.splitTextToSize(m.notaMetodo, W).length * 6.8 * 0.3528 * 1.35;
      if (doc.getNumberOfPages() === pagAntes + 1 && yAntes + (y - TOPO2) + altNota <= LIMITE) {
        doc.deletePage(pagAntes + 1); layout.pop(); doc.setPage(pagAntes);
        y = sensibilidades(m, layout, yAntes);
      }
    }
    y = paragrafo(m.notaMetodo, y, 6.8, COR.mute);

    // rodapé de toda página
    var n = doc.getNumberOfPages();
    for (var p = 1; p <= n; p++) {
      doc.setPage(p);
      linha(M, PH - 12, PW - M, PH - 12, 0.15, COR.filete);
      fonte('Hanken', 'normal', 6.8, COR.mute);
      doc.text('Não é oferta nem recomendação de investimento.', M, PH - 8);
      doc.text('p. ' + p + '/' + n, PW - M, PH - 8, { align: 'right' });
    }
    return { doc: doc, layout: layout };

    // altura estimada (mm), com folga: linha de tabela ~4,7 mm medida no PDF; parágrafo pela quebra real do texto
    function linhasDe(texto, tam) { if (!texto) return 0; fonte('Hanken', 'normal', tam, COR.corpo); return doc.splitTextToSize(texto, W).length; }
    function alturaBloco(b) {
      var h = 5.5 + (b.sub ? linhasDe(b.sub, 7.5) * 3.6 + 1.5 : 0);
      if (b.tabela) h += (b.tabela.cabecalho ? 5.6 : 0) + b.tabela.linhas.length * 5.0 + 2;
      if (b.aviso) h += linhasDe(b.aviso, 8) * 3.85 + 1;
      if (b.legenda.length) h += 5.5;
      if (b.nota) h += 1 + linhasDe(b.nota, 7) * 3.35;
      return h;
    }
    // o = { x, w (largura; sem ela, a página inteira), tam, cab (corpo do cabeçalho), c0 (1ª coluna da matriz), pad, padX }
    function tabelaPDF(t, y0, o) {
      o = o || {};
      var x = o.x || M, tam = o.tam || 7.5, pad = o.pad || 0.9, padX = o.padX || 1.5;
      var mx = t.linhas.some(function (l) { return l.marcas.some(function (mc) { return /\b(ok|mid|base)\b/.test(mc); }); })
        || (t.cabecalho && /×/.test(t.cabecalho[0] || ''));
      var body = t.linhas.map(function (l) { return l.celulas; });
      doc.autoTable({ startY: y0, margin: { left: x, right: o.w ? PW - x - o.w : M, top: TOPO2, bottom: PH - LIMITE }, theme: 'plain',
        tableWidth: o.w || 'auto',
        head: t.cabecalho ? [t.cabecalho.map(function (h) { return h.toUpperCase(); })] : undefined, body: body,
        showHead: 'everyPage', rowPageBreak: 'avoid',
        styles: { font: 'Hanken', fontStyle: 'normal', fontSize: tam, textColor: COR.corpo, cellPadding: { top: pad, bottom: pad, left: padX, right: padX },
          lineColor: COR.paper2, lineWidth: { bottom: 0.1 }, halign: mx ? 'center' : 'right', valign: 'middle' },
        headStyles: { font: 'HankenSemi', fontStyle: 'normal', fontSize: o.cab || 6.3, textColor: COR.mute, lineColor: COR.ink, lineWidth: { bottom: 0.35 }, valign: 'bottom' },
        columnStyles: { 0: { halign: mx ? 'center' : 'left', cellWidth: mx ? (o.c0 || 26) : 'auto' } },
        didParseCell: function (h) {
          if (h.section !== 'body') return;
          var l = t.linhas[h.row.index], mc = l.marcas[h.column.index] || '', s = h.cell.styles;
          if (l.classe === 'tot') { s.fontStyle = 'bold'; s.textColor = COR.ink; s.lineWidth = { top: 0.15, bottom: 0.1 }; s.lineColor = COR.filete; }
          if (l.classe === 'hl') { s.fontStyle = 'bold'; s.textColor = COR.ink; s.fillColor = COR.destaque; s.fontSize = tam + 0.5; }
          if (l.classe === 'sub') { s.textColor = COR.soft; s.fontSize = tam - 0.5; }
          if (l.recuo && h.column.index === 0) s.cellPadding = { top: pad, bottom: pad, left: 5, right: padX };
          if (mx && h.column.index === 0) s.fontStyle = 'bold';
          if (/\bok\b/.test(mc)) { s.fillColor = COR.ink; s.textColor = COR.branco; }
          if (/\bmid\b/.test(mc)) s.fillColor = COR.paper2;
          if (/\bbase\b/.test(mc)) s.fontStyle = 'bold';
        },
        didDrawCell: function (h) {
          if (h.section !== 'body' || !/\bbase\b/.test(t.linhas[h.row.index].marcas[h.column.index] || '')) return;
          doc.setLineWidth(0.5); doc.setDrawColor.apply(doc, COR.ink);
          doc.rect(h.cell.x + 0.25, h.cell.y + 0.25, h.cell.width - 0.5, h.cell.height - 0.5);
        } });
      return doc.lastAutoTable.finalY;
    }
    // página de sensibilidades: os estudos da visão em quadrantes, duas colunas, numa página só (com y0, embaixo do que já está na página). O quadrante que sobra
    // leva a venda do caso-base (FII) ou o aviso de TIR e MOIC (SPE e comparativo). Fecha com a nota de método.
    function sensibilidades(m, layout, y0) {
      if (y0 == null) doc.addPage();
      var y = y0 == null ? TOPO2 : y0, pag = doc.getCurrentPageInfo().pageNumber;
      var ativos = m.sensibilidades.filter(function (s) { return !s.pendente; }), pend = m.sensibilidades.filter(function (s) { return s.pendente; });
      fonte('Syne', 'bold', 10.5, COR.ink); doc.text('Sensibilidades', M, y + 3.5); y += 5.5;
      y = paragrafo('Cada matriz varia duas premissas (linhas × colunas); as demais são as do cenário.'
        + (ativos.some(function (s) { return s.dif; }) ? ' Cada célula é a SPE menos o FII.' : ''), y, 7.5, COR.soft) + 1.5;
      y = legenda((ativos.some(function (s) { return s.cor; }) ? ['atinge a meta', 'a menos de 0,5 p.p. da meta'] : []).concat(['premissas atuais']), y) + 1;
      var quads = ativos.map(function (s) { return { titulo: s.titulo, sub: s.eixos, tabela: s.tabela }; });
      var venda = ativos.filter(function (s) { return s.venda; })[0];
      if (pend.length) quads.push({ titulo: pend.map(function (s) { return CURTO[s.estudo]; }).join(' e '), texto: m.avisoSens });
      else if (venda) quads.push({ titulo: 'Venda no caso-base', texto: venda.venda });
      var gw = (W - 8) / 2, xs = [];
      for (var i = 0; i < quads.length; i += 2) {
        var fim = y;
        for (var c = 0; c < 2 && quads[i + c]; c++) { var x = M + c * (gw + 8); xs.push(x); fim = Math.max(fim, quadrante(quads[i + c], x, y, gw)); }
        y = fim + 6;
      }
      layout.push({ titulo: 'Sensibilidades', pagIni: pag, pagFim: doc.getCurrentPageInfo().pageNumber,
        quadrantes: quads.map(function (q) { return q.titulo; }), colunas: xs });
      return y + 1;
    }
    function quadrante(q, x, y, w) {
      fonte('Syne', 'bold', 8.5, COR.ink);
      doc.splitTextToSize(q.titulo, w).forEach(function (l) { doc.text(l, x, y + 3); y += 3.8; });
      y += 0.4;
      if (q.sub) { fonte('Hanken', 'normal', 6.8, COR.soft); doc.splitTextToSize(q.sub, w).forEach(function (l) { doc.text(l, x, y + 2.4); y += 3.0; }); y += 0.8; }
      if (q.tabela) y = tabelaPDF(q.tabela, y, { x: x, w: w, tam: 6.8, cab: 5.4, c0: 16, pad: 0.8, padX: 0.5 });
      if (q.texto) { fonte('Hanken', 'normal', 7.2, COR.corpo); doc.splitTextToSize(q.texto, w).forEach(function (l) { doc.text(l, x, y + 2.7); y += 3.5; }); }
      return y;
    }
    function legenda(itens, y0) {
      y0 = cabe(y0, 6);
      var x = M; fonte('Hanken', 'normal', 7, COR.soft);
      itens.forEach(function (t) {
        doc.setLineWidth(0.2); doc.setDrawColor.apply(doc, COR.filete);
        if (/atinge/.test(t)) { doc.setFillColor.apply(doc, COR.ink); doc.rect(x, y0 + 0.6, 2.6, 2.6, 'FD'); }
        else if (/menos de/.test(t)) { doc.setFillColor.apply(doc, COR.paper2); doc.rect(x, y0 + 0.6, 2.6, 2.6, 'FD'); }
        else { doc.setFillColor.apply(doc, COR.branco); doc.setLineWidth(0.45); doc.setDrawColor.apply(doc, COR.ink); doc.rect(x, y0 + 0.6, 2.6, 2.6, 'FD'); }
        doc.text(t, x + 4, y0 + 2.8); x += 4 + doc.getTextWidth(t) + 6;
      });
      return y0 + 5.5;
    }
  }

  function gerar(ctx, opts) {
    // o modelo sai da tela no instante do clique: trocar de visão ou digitar durante a carga não mistura o PDF
    var m = modelo(ctx);
    if (opts && opts.semMeta) m = semMeta(m);
    return carregar().then(function () {
      var d = desenhar(m), nome = nomeArquivo(ctx.visao, ctx.data);
      if (opts && opts.salvar === true) d.doc.save(nome);
      return { doc: d.doc, nome: nome, modelo: m, layout: d.layout };
    });
  }

  var SimPDF = { modelo: modelo, nomeArquivo: nomeArquivo, valorComUnidade: valorComUnidade, gerar: gerar,
    _caminhos: { jspdf: 'vendor/jspdf.umd.min.js', autotable: 'vendor/jspdf.plugin.autotable.min.js', recursos: 'assets/pdf-recursos.js' } };
  if (typeof module !== 'undefined' && module.exports) module.exports = SimPDF;
  else root.SimPDF = SimPDF;
})(this);
