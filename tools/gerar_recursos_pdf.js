// Gera assets/pdf-recursos.js: as fontes da casa (Hanken Grotesk e Syne, licença OFL) e o lockup branco, em base64.
// Uso: node tools/gerar_recursos_pdf.js <pasta-das-fontes>
//      (ex.: node tools/gerar_recursos_pdf.js C:/dev/chess-design-skills/brand/fonts)
// O arquivo gerado carrega só quando alguém clica em "Baixar PDF".
'use strict';
var fs = require('fs'), path = require('path');

var pasta = process.argv[2];
if (!pasta) { console.error('uso: node tools/gerar_recursos_pdf.js <pasta-das-fontes>'); process.exit(2); }
var raiz = path.resolve(__dirname, '..');
var FONTES = ['HankenGrotesk-Regular', 'HankenGrotesk-SemiBold', 'HankenGrotesk-Bold', 'Syne-Bold'];

var fontes = {};
FONTES.forEach(function (k) { fontes[k] = fs.readFileSync(path.join(pasta, k + '.ttf')).toString('base64'); });
var png = fs.readFileSync(path.join(raiz, 'assets', 'chess-lockup-branco.png'));
var R = { fontes: fontes, logoBranco: 'data:image/png;base64,' + png.toString('base64'),
  logoW: png.readUInt32BE(16), logoH: png.readUInt32BE(20) };

var js = '// gerado por tools/gerar_recursos_pdf.js — não editar\n'
  + '(function (root) {\n  var R = ' + JSON.stringify(R) + ';\n'
  + '  if (typeof module !== \'undefined\' && module.exports) module.exports = R;\n'
  + '  else root.SimPDFRecursos = R;\n})(this);\n';
fs.writeFileSync(path.join(raiz, 'assets', 'pdf-recursos.js'), js);
console.log('assets/pdf-recursos.js: ' + Math.round(js.length / 1024) + ' kB');
