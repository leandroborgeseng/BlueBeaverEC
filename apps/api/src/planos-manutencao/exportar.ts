import PDFDocument from "pdfkit";

export async function tabelaXlsx(titulo: string, colunas: string[], linhas: string[][]): Promise<Buffer> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(titulo.slice(0, 31));
  ws.addRow(colunas);
  for (const linha of linhas) ws.addRow(linha);
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

export function tabelaPdf(titulo: string, colunas: string[], linhas: string[][]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 36, size: "A4", layout: "landscape" });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.fontSize(14).text(titulo);
    doc.moveDown(0.4);
    doc.fontSize(8).text(colunas.join("  |  "));
    doc.moveDown(0.2);
    for (const linha of linhas.slice(0, 500)) {
      doc.text(linha.join("  |  "), { width: 760 });
    }
    doc.end();
  });
}
