// Recursos do PDF: node tests/recursos.js
// Biblioteca (vendor/), fontes da casa e logo (assets/pdf-recursos.js, gerado por tools/gerar_recursos_pdf.js).
'use strict';
var assert = require('assert'), fs = require('fs'), path = require('path');

var falhas = 0, total = 0;
function t(nome, fn) {
  total++;
  try { fn(); console.log('ok   ' + nome); }
  catch (e) { falhas++; console.log('FAIL ' + nome + '\n     ' + e.message); }
}
var raiz = path.resolve(__dirname, '..');
var R = null;
try { R = require('../assets/pdf-recursos.js'); } catch (e) { R = null; }

t('fontes — Hanken Regular, SemiBold e Bold e Syne Bold, em TTF', function () {
  assert.ok(R, 'assets/pdf-recursos.js ausente');
  ['HankenGrotesk-Regular', 'HankenGrotesk-SemiBold', 'HankenGrotesk-Bold', 'Syne-Bold'].forEach(function (k) {
    assert.ok(typeof R.fontes[k] === 'string', 'fonte ' + k);
    var b = Buffer.from(R.fontes[k], 'base64');
    assert.ok(b.length > 50000, k + ' pequena demais: ' + b.length);
    assert.strictEqual(b.readUInt32BE(0), 0x00010000, k + ' não é TTF');
  });
});

t('logo — lockup branco em PNG, 458 × 120', function () {
  assert.ok(R, 'assets/pdf-recursos.js ausente');
  assert.ok(/^data:image\/png;base64,/.test(R.logoBranco), 'data URI PNG');
  var b = Buffer.from(R.logoBranco.split(',')[1], 'base64');
  assert.strictEqual(b.readUInt32BE(0), 0x89504E47, 'assinatura PNG');
  assert.strictEqual(R.logoW, 458);
  assert.strictEqual(R.logoH, 120);
});

t('biblioteca — jsPDF e autotable em vendor/', function () {
  var a = path.join(raiz, 'vendor', 'jspdf.umd.min.js'), b = path.join(raiz, 'vendor', 'jspdf.plugin.autotable.min.js');
  assert.ok(fs.existsSync(a), 'vendor/jspdf.umd.min.js');
  assert.ok(fs.existsSync(b), 'vendor/jspdf.plugin.autotable.min.js');
  assert.ok(/jsPDF/.test(fs.readFileSync(a, 'utf8')), 'jsPDF no arquivo');
  assert.ok(/autoTable/.test(fs.readFileSync(b, 'utf8')), 'autoTable no arquivo');
  assert.ok(fs.existsSync(path.join(raiz, 'vendor', 'LICENSE-jspdf.txt')), 'licença do jsPDF');
  assert.ok(fs.existsSync(path.join(raiz, 'vendor', 'LICENSE-jspdf-autotable.txt')), 'licença do autotable');
});

console.log('\n' + (total - falhas) + '/' + total + ' passaram');
process.exit(falhas ? 1 : 0);
