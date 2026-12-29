const sharp = require('sharp');

// Build a valid, one-page PDF with only synthetic content. A suffix gives
// independent uploads different SHA-256 digests in the owner browser checks.
function syntheticPdf(suffix = '') {
  if (!/^[A-Za-z0-9 -]{0,40}$/.test(suffix)) throw new Error('Invalid synthetic PDF label');
  const stream = [
    'BT /F1 18 Tf 72 720 Td',
    ...Array.from({ length: 18 }, (_, index) => `(Synthetic browser test resume ${suffix} line ${index + 1}) Tj 0 -24 Td`),
    'ET',
  ].join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let output = '%PDF-1.4\n';
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(output));
    output += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const startXref = Buffer.byteLength(output);
  output += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) output += `${String(offset).padStart(10, '0')} 00000 n \n`;
  output += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${startXref}\n%%EOF\n`;
  return Buffer.from(output);
}

function syntheticPreview(format = 'webp') {
  return sharp({ create: { width: 900, height: 1200, channels: 3, background: '#dce8de' } }).toFormat(format, { quality: 78 }).toBuffer();
}

module.exports = { syntheticPdf, syntheticPreview };
