import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const PAGE = [595.28, 841.89]; // A4
const MARGIN = 50;
const INK = rgb(0.11, 0.17, 0.2);
const MUTED = rgb(0.35, 0.41, 0.45);

const hexColor = (hex) => rgb(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255));

// Hoja con la marca del broker. Se usa agregando bloques de arriba hacia abajo.
export async function createPdf(profile, { title, subtitle, footer }) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setAuthor(profile.nombre);
  pdf.setLanguage('es-AR');
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const brand = hexColor(profile.colores.principal);
  const width = PAGE[0] - MARGIN * 2;
  const charset = new Set(regular.getCharacterSet());
  // La letra del PDF no tiene emojis: se sacan en vez de romper el informe.
  const clean = (value) => [...String(value)].filter((c) => c === '\n' || charset.has(c.codePointAt(0))).join('');

  let page;
  let y;
  const newPage = () => {
    page = pdf.addPage(PAGE);
    page.drawRectangle({ x: 0, y: PAGE[1] - 12, width: PAGE[0], height: 12, color: brand });
    y = PAGE[1] - MARGIN;
  };
  const room = (height) => { if (y - height < MARGIN + 40) newPage(); };

  function wrap(value, font, size, max) {
    const lines = [];
    for (const paragraph of clean(value).split('\n')) {
      let line = '';
      for (let word of paragraph.split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(next, size) <= max) {
          line = next;
          continue;
        }
        if (line) lines.push(line);
        while (font.widthOfTextAtSize(word, size) > max) {
          let cut = word.length - 1;
          while (cut > 1 && font.widthOfTextAtSize(word.slice(0, cut), size) > max) cut -= 1;
          lines.push(word.slice(0, cut));
          word = word.slice(cut);
        }
        line = word;
      }
      lines.push(line);
    }
    return lines;
  }

  function write(value, { font = regular, size = 11, color = INK, gap = 6, max = width } = {}) {
    for (const line of wrap(value, font, size, max)) {
      room(size * 1.4);
      y -= size * 1.4;
      page.drawText(line, { x: MARGIN, y, size, font, color });
    }
    y -= gap;
  }

  newPage();
  const logo = /^data:image\/(png|jpeg);base64,(.+)$/.exec(profile.logo ?? '');
  let logoWidth = 0;
  if (logo) {
    const image = await (logo[1] === 'png' ? pdf.embedPng(logo[2]) : pdf.embedJpg(logo[2])).catch(() => null);
    if (image) {
      const size = image.scaleToFit(110, 60);
      page.drawImage(image, { x: PAGE[0] - MARGIN - size.width, y: PAGE[1] - 36 - size.height, ...size });
      logoWidth = size.width + 20;
    }
  }
  write(title, { font: bold, size: 20, max: width - logoWidth, gap: 2 });
  write(subtitle, { color: MUTED, max: width - logoWidth, gap: 0 });
  y = Math.min(y, PAGE[1] - 110);

  return {
    heading(value) {
      room(60);
      y -= 10;
      write(value, { font: bold, size: 14, gap: 4 });
    },
    text: (value) => write(value),
    // Filas de columnas; `columns` son los anchos como fracción de la hoja.
    table(head, rows, columns) {
      for (const [index, row] of [head, ...rows].entries()) {
        const font = index ? regular : bold;
        const cells = row.map((cell, i) => wrap(cell, font, 10, width * columns[i] - 8));
        const height = Math.max(...cells.map((lines) => lines.length)) * 14 + 8;
        room(height);
        let x = MARGIN;
        cells.forEach((lines, i) => {
          lines.forEach((line, n) => page.drawText(line, { x, y: y - 14 * (n + 1), size: 10, font, color: INK }));
          x += width * columns[i];
        });
        y -= height;
        page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE[0] - MARGIN, y }, thickness: index ? 0.5 : 1.5, color: index ? MUTED : brand });
      }
      y -= 10;
    },
    async finish() {
      const sign = `${profile.nombre} | Matrícula ${profile.matricula} | WhatsApp +${profile.whatsapp}`;
      const pages = pdf.getPages();
      pages.forEach((sheet, index) => {
        const lines = [...wrap(footer ?? '', bold, 9, width), ...wrap(sign, regular, 9, width - 40)].filter(Boolean);
        lines.forEach((line, n) => sheet.drawText(line, {
          x: MARGIN, y: 28 + (lines.length - 1 - n) * 12, size: 9, font: footer && n === 0 ? bold : regular, color: MUTED,
        }));
        sheet.drawText(`${index + 1}/${pages.length}`, { x: PAGE[0] - MARGIN - 20, y: 28, size: 9, font: regular, color: MUTED });
      });
      return pdf.save();
    },
  };
}

export const pdfResponse = (bytes, name) => new Response(bytes, {
  headers: {
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${name}.pdf"`,
    'Cache-Control': 'no-store',
  },
});
