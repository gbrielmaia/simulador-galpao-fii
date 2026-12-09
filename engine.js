// Motor do simulador — FII de desenvolvimento de galpão logístico (build-to-suit).
// Reproduz a planilha do modelo: fluxo mensal do fundo até o fim do ano estabilizado,
// depois a conta do ano estabilizado e a comparação FUNDO × SPE.
// O caso-base do site (DEFAULTS) difere da planilha em seis premissas (fee de desenvolvimento, gestão,
// mínimo da gestão, administração, mínimo da administração e consultoria); os testes de paridade rodam com as
// premissas da planilha.
// Custo por m²: capital ÷ (ABL × participação). O investidor paga o capital todo e fica só com a parte dele.
(function (root) {
  'use strict';

  var CVM = [[0, 3162.29], [5031489.21, 4743.42], [10062978.41, 7115.15], [20125956.81, 9486.88],
    [40251913.61, 12649.14], [80503827.21, 20238.66], [161007654.41, 30357.96], [322015308.81, 40477.29],
    [644030617.61, 50596.62], [1288061215.21, 56921.21]];
  var ANBIMA = [[0, 390], [2500000.01, 588], [5000000.01, 870], [10000000.01, 1176], [20000000.01, 1560],
    [40000000.01, 2508], [80000000.01, 3768], [160000000.01, 4416], [320000000.01, 5502], [640000000.01, 6216]];
  var IBS_CBS = { 2027: 0.0264, 2028: 0.0264, 2029: 0.03171, 2030: 0.03702, 2031: 0.04233, 2032: 0.04764, 2033: 0.0795 };

  var DEFAULTS = {
    // imóvel e obra
    abl: 31308,              // m² construídos = ABL locada
    custoObra: 2267.790979941229,  // R$/m² — turn-key da contraparte; com a contingência, R$ 2.300/m² (Fase 1, C25)
    contingencia: 0.015,     // extras e contingência, % da obra
    feeDev: 0,               // fee de desenvolvimento, % da obra, nos 3 primeiros meses de obra (planilha: 2%)
    terreno: 20000000,       // R$, à vista
    itbi: 0.025,
    iptuTerreno: 0.006,      // % a.a. do preço, até a entrega
    incc: 0,                 // % a.a.
    inicioFundo: '2027-02',  // compra do terreno
    inicioObraMeses: 0,      // meses depois do início do fundo
    prazoObra: 12,           // meses
    // locação
    aluguel: 30,             // R$/m²/mês
    carencia: 0,
    vacancia: 0,
    corretagem: 1,           // nº de aluguéis ao corretor
    defasagem: 1,            // meses entre faturar e receber
    // fundo
    gestao: 0.0065, gestaoMin: 20000,  // planilha: 0,3%, mínimo de R$ 18 mil
    adm: 0.002, admMin: 20000,         // planilha: 0,13%, mínimo de R$ 15 mil
    consultoria: 0,                    // planilha: 1%
    auditoria: 40000, laudo: 20000,
    estrGestora: 0, estrAdm: 50000, legais: 500000,       // estrGestora = "Estruturação Chess"
    caixaMin: 300000,
    meta: 0.105,
    participacao: 0.9,       // parte do investidor no resultado; o desenvolvedor fica com o resto sem aportar
    // venda (TIR e MOIC do FII) — PREMISSAS seção 4 da planilha
    anoVenda: 6,             // ano do fundo (1 = o ano de início); a venda cai em dezembro
    capSaida: 0.09,          // sobre o aluguel recebido nos 12 meses seguintes à venda
    custoVenda: 0.025,       // % do preço
    // SPE
    speRepasse: 0, spePresuncao: 0.32, speAcrescimo: 0.2, speLimAcrescimo: 5000000,
    speIrpj: 0.15, speAdicional: 0.10, speLimAdicional: 240000, speCsll: 0.09,
    speContab: 5000, speAuditoria: 20000, speIrDividendos: 0
  };

  function lookup(table, x) {
    var v = table[0][1];
    for (var i = 0; i < table.length; i++) if (x >= table[i][0]) v = table[i][1];
    return v;
  }
  function round2(x) { return Math.round(x * 100) / 100; }
  // TIR mensal de um fluxo mês a mês (bissecção); null sem troca de sinal. O piso de −50% a.m. (−99,98% a.a.)
  // evita que o desconto zere em horizontes longos (0,01^t some depois de ~160 meses e o VPL vira NaN).
  function tirMensal(cf) {
    function vpl(r) { var s = 0, d = 1; for (var i = 0; i < cf.length; i++) { s += cf[i] / d; d *= (1 + r); } return s; }
    var lo = -0.5, hi = 1, flo = vpl(lo), fhi = vpl(hi);
    if (!(flo * fhi < 0)) return null;
    for (var it = 0; it < 200 && hi - lo > 1e-16; it++) {
      var mid = (lo + hi) / 2, fm = vpl(mid);
      if ((fm < 0) === (flo < 0)) { lo = mid; flo = fm; } else { hi = mid; }
    }
    return (lo + hi) / 2;
  }
  // IRPJ + CSLL do lucro presumido sobre um ano de receita R (com o IBS/CBS do ano, negativo), em valor positivo
  function irCsllAnual(p, R, ibs) {
    var liq = Math.max(0, R + ibs);
    var base = p.spePresuncao * (1 + p.speAcrescimo * Math.max(0, 1 - p.speLimAcrescimo / Math.max(1, R + ibs))) * liq;
    return p.speIrpj * base + p.speAdicional * Math.max(0, base - p.speLimAdicional) + p.speCsll * base;
  }
  function ibsRate(year) {
    var y = Math.min(Math.max(year, 2027), 2033);
    return IBS_CBS[y];
  }

  function simulate(inp) {
    var p = {};
    for (var k in DEFAULTS) p[k] = (inp && inp[k] !== undefined && inp[k] !== '') ? inp[k] : DEFAULTS[k];
    var parts = String(p.inicioFundo).split('-');
    var y0 = +parts[0], m0 = +parts[1];
    var idx0 = y0 * 12 + m0;                       // índice do mês (ano×12+mês)
    var obraIni = idx0 + Math.round(p.inicioObraMeses);
    var prazo = Math.max(1, Math.round(p.prazoObra));
    var entrega = obraIni + prazo;
    var custoObraTotal = p.abl * p.custoObra * (1 + p.contingencia);
    var aluguelMes = p.abl * p.aluguel * (1 - p.vacancia);
    var rentStart = entrega + Math.round(p.carencia);          // primeiro mês faturado
    var recvStart = rentStart + Math.round(p.defasagem);       // primeiro mês recebido
    var stabStart = entrega + Math.round(p.carencia) + Math.ceil(p.corretagem) + Math.round(p.defasagem);
    var stabEnd = stabStart + 11;
    // venda (só no FII): dezembro do ano da venda; vale só se cair depois do ano estabilizado (trava da planilha)
    var anoV = Math.round(p.anoVenda);
    var idxVenda = (y0 + anoV - 1) * 12 + 12;
    var vendaOk = anoV >= 1 && idxVenda > stabEnd && p.capSaida > 0;

    // Fluxo mensal de um veículo, do início do fundo ao fim do ano estabilizado. Mesma obra, mesma regra de
    // chamada (caixa mínimo) e de distribuição nos dois veículos.
    //   'fii': taxas do fundo (gestão, administração, consultoria, auditoria, laudo, CVM, ANBIMA) e estruturações.
    //   'spe': sem taxas de fundo; contabilidade todo mês, auditoria em dezembro e tributos do presumido sobre o
    //          aluguel bruto recebido. Nos meses do corretor ele recebe o aluguel líquido desses tributos.
    // No FII com venda válida, o fluxo segue até o mês da venda só para a TIR e o MOIC: capital, abertura e ano
    // estabilizado continuam contados até o fim do ano estabilizado.
    function fluxo(veiculo) {
      var fii = veiculo === 'fii';
      var caixa = 0, pl = 0, chamadas = 0, ultimaChamada = null;
      var stab = { receita: 0, iptu: 0, gestao: 0, adm: 0, consultoria: 0, auditoria: 0, cvm: 0, anbima: 0 };
      var mensal = [];
      var comVenda = fii && vendaOk, fim = comVenda ? idxVenda : stabEnd;
      var inv = [], chamadasTot = 0, recebeInv = 0, venda = 0, custoV = 0;

      for (var idx = idx0; idx <= fim; idx++) {
        var year = Math.floor((idx - 1) / 12), month = ((idx - 1) % 12) + 1;
        var opera = 1;
        // receita
        var recebido = (idx >= recvStart) ? aluguelMes : 0;
        var k = idx - recvStart;
        var frac = (idx >= recvStart) ? Math.min(1, Math.max(0, p.corretagem - k)) : 0;
        var tributos = 0;
        if (!fii && recebido > 0) {
          var ibsM = -(1 - p.speRepasse) * recebido * ibsRate(year);
          tributos = ibsM - irCsllAnual(p, 12 * recebido, 12 * ibsM) / 12;
        }
        var corret = -(recebido + tributos) * frac;   // o corretor leva o aluguel líquido dos tributos
        var receita = recebido + corret;
        // custos do projeto
        var terreno = (idx === idx0) ? p.terreno : 0;
        var itbi = (idx === idx0) ? p.terreno * p.itbi : 0;
        var curva = (idx >= obraIni && idx < obraIni + prazo) ? 1 / prazo : 0;
        var fInc = Math.pow(1 + p.incc, Math.floor(Math.max(0, idx - obraIni) / 12));
        var nFee = Math.min(3, prazo);
        var obra = custoObraTotal * curva * fInc;
        var fee = (idx >= obraIni && idx < obraIni + nFee) ? p.feeDev * custoObraTotal / nFee * fInc : 0;
        var iptu = -((idx >= idx0 && idx < entrega) ? p.terreno * p.iptuTerreno / 12 : 0);
        // taxas do fundo / custos da SPE
        var gestao = 0, adm = 0, consult = 0, audit = 0, cvm = 0, anbima = 0, custos = 0;
        if (fii) {
          gestao = -opera * Math.max(p.gestao / 12 * pl, p.gestaoMin);
          adm = -opera * Math.max(p.adm / 12 * pl, p.admMin);
          consult = -opera * p.consultoria / 12 * pl;
          audit = -opera * (month === 12 ? (p.auditoria + p.laudo) : 0);
          cvm = -((month === 5 && year > y0) ? 1 : 0) * opera * lookup(CVM, pl);
          anbima = -opera * (month % 2 === 0 ? 1 : 0) * lookup(ANBIMA, pl) / 6;
        } else {
          custos = -(p.speContab + (month === 12 ? p.speAuditoria : 0));
        }
        var taxas = gestao + adm + consult + audit + cvm + anbima;
        var resultado = receita + tributos + iptu + taxas + custos;
        var estr = (idx === idx0) ? (fii ? p.estrGestora + p.estrAdm + p.legais : p.legais) : 0;
        var fcl = resultado - estr - (terreno + itbi + obra + fee);
        if (comVenda && idx === idxVenda) {
          // valor = aluguel recebido nos 12 meses seguintes (− IPTU) ÷ cap de saída; o custo de venda sai do preço
          var res12 = 0;
          for (var j = idxVenda + 1; j <= idxVenda + 12; j++) {
            var rc = (j >= recvStart) ? aluguelMes : 0;
            var fr = (j >= recvStart) ? Math.min(1, Math.max(0, p.corretagem - (j - recvStart))) : 0;
            res12 += rc - rc * fr - ((j < entrega) ? p.terreno * p.iptuTerreno / 12 : 0);
          }
          venda = res12 / p.capSaida;
          custoV = -venda * p.custoVenda;
          fcl += venda + custoV;
        }
        var chamada = opera * round2(Math.max(0, p.caixaMin - (caixa + fcl)));
        var fator = (caixa + 1 >= p.caixaMin) ? 1 : 0.95;
        var dist = Math.max(0, Math.min(fator * resultado, caixa + fcl + chamada - p.caixaMin));
        var liq = (comVenda && idx === idxVenda) ? Math.max(0, caixa + fcl + chamada - dist) : 0;  // todo o caixa aos cotistas
        caixa = caixa + fcl + chamada - dist - liq;

        chamadasTot += chamada;
        recebeInv += dist + liq;
        inv.push(-chamada + p.participacao * (dist + liq));
        if (idx > stabEnd) { pl += chamada; continue; }   // depois do ano estabilizado, só TIR e MOIC

        if (chamada > 0) {
          ultimaChamada = idx;
        }
        chamadas += chamada;
        mensal.push({ idx: idx, terreno: terreno, itbi: itbi, obra: obra, fee: fee, estr: estr, iptu: iptu, taxas: taxas,
          custos: custos, tributos: tributos, corretagem: corret, receita: receita, dist: dist, chamada: chamada,
          caixa: caixa, pl: pl });

        if (idx >= stabStart && idx <= stabEnd) {
          stab.receita += receita; stab.iptu += iptu; stab.gestao += gestao; stab.adm += adm;
          stab.consultoria += consult; stab.auditoria += audit; stab.cvm += cvm; stab.anbima += anbima;
        }
        pl += chamada; // PL a custo do mês seguinte = capital integralizado até este mês
      }

      // abertura do capital até a última chamada
      var ult = ultimaChamada === null ? idx0 : ultimaChamada;
      var despesas = fii ? 'iptuTaxas' : 'iptuCustosTributos';
      var ab = { terreno: 0, itbi: 0, obra: 0, fee: 0, estruturacao: 0 };
      ab[despesas] = 0; ab.aluguelDist = 0; ab.caixaFim = 0;
      mensal.forEach(function (r) {
        if (r.idx > ult) return;
        ab.terreno += r.terreno; ab.itbi += r.itbi; ab.obra += r.obra; ab.fee += r.fee; ab.estruturacao += r.estr;
        ab[despesas] -= (r.iptu + r.taxas + r.custos + r.tributos); ab.aluguelDist -= (r.receita - r.dist);
        if (r.idx === ult) ab.caixaFim = r.caixa;
      });
      var saida = null;
      if (comVenda) {
        var tm = tirMensal(inv);
        saida = { idx: idxVenda, valor: venda, custo: custoV, tir: tm === null ? null : Math.pow(1 + tm, 12) - 1,
          moic: chamadasTot > 0 ? p.participacao * recebeInv / chamadasTot : 0 };
      }
      return { capital: chamadas, abertura: ab, ult: ult, stab: stab, mensal: mensal, venda: saida };
    }

    var F = fluxo('fii'), S = fluxo('spe');
    var stab = F.stab, ult = F.ult, KS = S.capital;
    var K = F.capital;
    var taxasFundo = stab.gestao + stab.adm + stab.consultoria + stab.auditoria + stab.cvm + stab.anbima;
    var R = stab.receita;
    var netFII = R + stab.iptu + taxasFundo;
    var marginal = p.gestao * ((-stab.gestao) > 12 * p.gestaoMin ? 1 : 0)
                 + p.adm * ((-stab.adm) > 12 * p.admMin ? 1 : 0) + p.consultoria;
    var part = p.participacao;
    var m2Inv = p.abl * part;   // m² que cabem ao investidor
    var devFII = -(1 - part) * netFII;
    var invFII = netFII + devFII;
    var espaco = K > 0 ? (part * netFII - p.meta * K) / (p.meta + part * marginal) : 0;

    function spe(yearIbs) {
      var ibs = -(1 - p.speRepasse) * R * ibsRate(yearIbs);
      var irCsll = -irCsllAnual(p, R, ibs);
      var custos = -(12 * p.speContab + p.speAuditoria);
      var distribuivel = R + stab.iptu + ibs + irCsll + custos;
      var dev = -(1 - part) * distribuivel;
      var irDiv = -p.speIrDividendos * (distribuivel + dev);
      var liquido = distribuivel + dev + irDiv;
      var Kmeta = p.meta > 0 ? liquido / p.meta : 0;
      // capital próprio da SPE (fluxo sem taxas de fundo); o mesmo nas duas cargas de IBS/CBS
      return { ano: yearIbs, ibs: ibs, irCsll: irCsll, custos: custos, distribuivel: distribuivel, dev: dev, irDiv: irDiv,
        liquido: liquido, capital: KS, capBruto: KS > 0 ? R / KS : 0, capBrutoInv: KS > 0 ? R * part / KS : 0,
        custoM2: m2Inv > 0 ? KS / m2Inv : 0,
        yield: KS > 0 ? liquido / KS : 0, custoVeiculo: R > 0 ? -(ibs + irCsll + custos + irDiv) / R : 0,
        capitalMeta: Kmeta, capMeta: Kmeta > 0 ? R / Kmeta : 0, espaco: Kmeta - KS };
    }
    var anoStab = Math.floor((stabEnd - 1) / 12);
    var KmetaFII = K + espaco;

    function ym(i) { var y = Math.floor((i - 1) / 12), m = ((i - 1) % 12) + 1; return { y: y, m: m }; }

    return {
      p: p,
      periodo: { inicio: ym(stabStart), fim: ym(stabEnd), entrega: ym(entrega), ultimaChamada: ym(ult),
        ultimaChamadaSPE: ym(S.ult) },
      custoObraTotal: custoObraTotal,
      capital: K,
      abertura: F.abertura,
      capitalSPE: KS,
      aberturaSPE: S.abertura,
      receita: R,
      iptu: stab.iptu,
      taxas: { gestao: stab.gestao, adm: stab.adm, consultoria: stab.consultoria, auditoria: stab.auditoria,
        cvm: stab.cvm, anbima: stab.anbima, total: taxasFundo },
      netFII: netFII,
      devFII: devFII,
      invFII: invFII,
      feeTotal: p.feeDev * custoObraTotal,
      capBruto: K > 0 ? R / K : 0,
      // cap bruto do investidor: a parte dele no aluguel ÷ capital — a mesma regra do custo/m² (ele integraliza o
      // capital todo e fica com a participação). O capBruto (aluguel inteiro ÷ capital) segue para a paridade.
      capBrutoInv: K > 0 ? R * part / K : 0,
      yieldFII: K > 0 ? invFII / K : 0,
      custoVeiculoFII: R > 0 ? -taxasFundo / R : 0,
      marginal: marginal,
      espaco: espaco,
      capitalMetaFII: KmetaFII,
      capMetaFII: KmetaFII > 0 ? R / KmetaFII : 0,
      custoM2: m2Inv > 0 ? K / m2Inv : 0,
      spe: spe(anoStab),
      spe2033: spe(2033),
      // TIR real e MOIC do investidor no FII; null se a venda não cai depois do ano estabilizado
      venda: F.venda ? { mes: ym(F.venda.idx), valor: F.venda.valor, custo: F.venda.custo, tir: F.venda.tir,
        moic: F.venda.moic } : null,
      mensal: F.mensal,
      mensalSPE: S.mensal
    };
  }

  var api = { simulate: simulate, DEFAULTS: DEFAULTS, IBS_CBS: IBS_CBS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Engine = api;
})(this);
