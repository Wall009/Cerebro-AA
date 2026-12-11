const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const config = require('./config');

const VERDE = '#00893B', CLARO = '#7AB42B', ESCURO = '#0B3D24', TEXTO = '#1A2A22', MUTED = '#5B6B62';
const dt = (d) => new Date(d).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

// Ajusta o tamanho da fonte para caber em uma linha
function linhaUnica(doc, texto, fonte, tamanho, largura, min = 14) {
  doc.font(fonte); let s = tamanho; doc.fontSize(s);
  while (s > min && doc.widthOfString(texto) > largura) { s -= 1; doc.fontSize(s); }
  return s;
}
function bloco(doc, cx, y, largura, nome, cargo, imagem) {
  const x = cx - largura / 2;
  try { doc.image(imagem, cx - 70, y - 52, { fit: [140, 48], align: 'center', valign: 'bottom' }); } catch { /* imagem inválida: fica só a linha */ }
  doc.moveTo(x, y).lineTo(x + largura, y).lineWidth(1).strokeColor(TEXTO).stroke();
  linhaUnica(doc, nome, 'Helvetica-Bold', 12, largura);
  doc.fillColor(TEXTO).text(nome, x, y + 6, { width: largura, align: 'center', lineBreak: false });
  linhaUnica(doc, cargo, 'Helvetica', 10, largura, 8);
  doc.fillColor(MUTED).text(cargo, x, y + 22, { width: largura, align: 'center', lineBreak: false });
}

// Certificado A4 paisagem. cert = linha de certificados (com imagens das assinaturas).
async function gerarPdf(cert) {
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0, info: { Title: `Certificado ${cert.codigo}`, Author: 'AA Alternativa' } });
  const partes = []; doc.on('data', (c) => partes.push(c));
  const fim = new Promise((r) => doc.on('end', r));
  const W = doc.page.width, H = doc.page.height, cx = W / 2;

  doc.rect(0, 0, W, H).fillColor('#FFFFFF').fill();
  doc.rect(5, 5, W - 10, H - 10).lineWidth(10).strokeColor(VERDE).stroke();
  doc.rect(26, 26, W - 52, H - 52).lineWidth(1).strokeColor(CLARO).stroke();

  // marca
  doc.circle(cx - 62, 72, 15).fillColor(VERDE).fill();
  doc.font('Helvetica-Bold').fontSize(12).fillColor('#FFFFFF').text('AA', cx - 77, 66, { width: 30, align: 'center', lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(18).fillColor(ESCURO).text('AA Alternativa', cx - 40, 63, { lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(10).fillColor(VERDE).text('C E R T I F I C A D O   D E   C O N C L U S Ã O', 0, 104, { width: W, align: 'center', lineBreak: false });

  // corpo
  doc.font('Helvetica').fontSize(12).fillColor(MUTED).text('Certificamos que', 0, 170, { width: W, align: 'center', lineBreak: false });
  linhaUnica(doc, cert.colaborador_nome, 'Helvetica-Bold', 34, W - 160, 18);
  doc.fillColor(ESCURO).text(cert.colaborador_nome, 80, 192, { width: W - 160, align: 'center', lineBreak: false });
  doc.font('Helvetica').fontSize(12).fillColor(MUTED).text('concluiu com aproveitamento a trilha de treinamento', 0, 244, { width: W, align: 'center', lineBreak: false });
  linhaUnica(doc, cert.trilha_titulo, 'Helvetica-Bold', 22, W - 160, 14);
  doc.fillColor(VERDE).text(cert.trilha_titulo, 80, 268, { width: W - 160, align: 'center', lineBreak: false });

  const dados = [];
  if (cert.nota != null) dados.push(['NOTA', cert.nota + '%']);
  dados.push(['CONCLUSÃO', dt(cert.emitido_em)]);
  if (cert.valido_ate) dados.push(['VÁLIDO ATÉ', dt(cert.valido_ate)]);
  const larg = 120, x0 = cx - (dados.length * larg) / 2;
  dados.forEach(([k, v], i) => {
    doc.font('Helvetica-Bold').fontSize(8).fillColor(MUTED).text(k.split('').join(' '), x0 + i * larg, 322, { width: larg, align: 'center', lineBreak: false });
    doc.font('Helvetica-Bold').fontSize(14).fillColor(TEXTO).text(v, x0 + i * larg, 336, { width: larg, align: 'center', lineBreak: false });
  });

  // assinaturas e QR
  const yLinha = 468;
  bloco(doc, 190, yLinha, 220, cert.rh_nome, cert.rh_cargo, cert.rh_imagem);
  bloco(doc, W - 190, yLinha, 220, cert.gestor_nome, cert.gestor_cargo + (cert.area_nome ? ' · ' + cert.area_nome : ''), cert.gestor_imagem);
  const url = `${config.appUrl().replace(/\/$/, '')}/validar/${cert.codigo}`;
  const qr = await QRCode.toBuffer(url, { margin: 0, width: 240, color: { dark: ESCURO, light: '#FFFFFF' } });
  doc.image(qr, cx - 32, 408, { width: 64 });
  doc.font('Helvetica-Bold').fontSize(9).fillColor(TEXTO).text(`Código ${cert.codigo}`, 0, 478, { width: W, align: 'center', lineBreak: false });
  doc.font('Helvetica').fontSize(7.5).fillColor(MUTED).text(`Valide em ${url.replace(/^https?:\/\//, '').replace(/\/validar\/.*/, '/validar')}`, 0, 491, { width: W, align: 'center', lineBreak: false });
  doc.end(); await fim;
  return Buffer.concat(partes);
}
module.exports = { gerarPdf };
