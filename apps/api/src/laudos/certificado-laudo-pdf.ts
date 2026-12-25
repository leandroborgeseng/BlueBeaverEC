/**
 * PDF do certificado/laudo no layout Effort A4 multipágina (RN-L42/L43, D16).
 * Cabeçalho/rodapé em todas as páginas; folha de rosto + LEITURAS/RESULTADOS.
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import PDFDocument from "pdfkit";
import { formatarDataCivil } from "@aion/shared";
import { seloLaudo, textoSelo, type SeloLaudo } from "./laudo-ciclo";
import { formatarCreaRegistro } from "./certificado-laudo-payload";

export type CertificadoLaudoPdfOpts = {
  incluirCalculos?: boolean;
  incluirAssinaturaDigital?: boolean;
};

export type MedicaoPdfLinha = {
  titulo?: string;
  unidade?: string | null;
  vn?: number | null;
  leituras?: number[];
  media?: number | null;
  mediaCorrigida?: number | null;
  desvioPadrao?: number | null;
  fatorK?: number | null;
  uk?: number | null;
  uA?: number | null;
  uResolucao?: number | null;
  uPadrao?: number | null;
  uc?: number | null;
  erro?: number | null;
  erroRelativoPct?: number | null;
  limiteMin?: number | null;
  limiteMax?: number | null;
  conformidade?: string | null;
  memoria?: Record<string, unknown> | null;
};

export type ChecklistPdfItem = {
  item: string;
  ok?: boolean | null;
  observacao?: string | null;
};

export type CertificadoLaudoPdfPayload = {
  instituicao: {
    nome: string;
    cnpj?: string | null;
    endereco?: string | null;
    telefone?: string | null;
    website?: string | null;
  };
  numero: string;
  revisaoNumero?: number | null;
  tipo: string;
  /** Obrigatório: vem de `resolverTituloDocumentoOficial` (@aion/shared). */
  titulo: string;
  statusDocumento: string;
  statusAnalise?: string | null;
  resultado?: string | null;
  dataExecucao?: string | Date | null;
  validadeAte?: string | Date | null;
  analisadoPorNome?: string | null;
  analisadoEm?: string | Date | null;
  tecnicoNome?: string | null;
  responsavelTecnico?: { nome: string; registro?: string | null } | null;
  equipamento: {
    tag: string;
    nome: string;
    setor?: string | null;
    fabricante?: string | null;
    modelo?: string | null;
    nSerie?: string | null;
    patrimonio?: string | null;
  };
  procedimento?: { nome: string; versao?: number | null; codigo?: string | null } | null;
  padroes?: Array<{
    nome: string;
    nSerie?: string | null;
    certificadoNumero?: string | null;
    dataEmissao?: string | Date | null;
    dataValidade?: string | Date | null;
    rastreabilidade?: string | null;
  }>;
  ocultarPadroes?: boolean;
  fraseLiberacao?: boolean;
  condicoesAmbientais?: Array<{ ponto: string; leituras?: string[]; leitura?: string }>;
  checklist?: ChecklistPdfItem[];
  medicoes?: MedicaoPdfLinha[];
  idCurto?: string;
};

const SECTION = "#6B7C8C";
const INK = "#111111";
const MUTED = "#333333";
const LINE = "#222222";
const MARGIN = 42;
const HEADER_H = 62;
const FOOTER_H = 52;
/** Reserva horizontal do logo (694×132 @ h=28 → ~147pt) + folga à direita. */
const LOGO_RESERVE = 168;
const DECLARACAO =
  "Este documento certifica que os equipamentos contidos na lista Padrões Utilizados foram utilizados para avaliar o equipamento acima, de acordo com padrões adotados em procedimentos específicos.";

function fmt(n: number | null | undefined, casas = 3): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

function num(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() && Number.isFinite(Number(v))) return Number(v);
  return null;
}

function dataTxt(v?: string | Date | null): string {
  if (!v) return "—";
  return formatarDataCivil(v) ?? "—";
}

function corSelo(selo: SeloLaudo): string {
  if (selo === "APROVADO") return "#1a7f37";
  if (selo === "REPROVADO") return "#b42318";
  if (selo === "EM ANÁLISE" || selo === "RETIFICADO") return "#b54708";
  return "#667085";
}

function uEquipamento(m: MedicaoPdfLinha): number | null {
  const mem = (m.memoria ?? {}) as Record<string, unknown>;
  const direto = num(mem.uEquipamento);
  if (direto != null) return direto;
  if (m.uA == null && m.uResolucao == null) return null;
  return Math.sqrt((m.uA ?? 0) ** 2 + (m.uResolucao ?? 0) ** 2);
}

function conformidadeTxt(c?: string | null): string {
  if (!c) return "—";
  if (c === "CONFORME") return "Conforme";
  if (c === "NAO_CONFORME") return "Não conforme";
  return c.replace(/_/g, " ");
}

function logoCaminho(): string | null {
  const candidatos = [
    resolve(__dirname, "../../assets/bluebeaver-logo.png"),
    resolve(__dirname, "../../../assets/bluebeaver-logo.png"),
    resolve(process.cwd(), "assets/bluebeaver-logo.png"),
    resolve(process.cwd(), "apps/api/assets/bluebeaver-logo.png"),
  ];
  return candidatos.find((p) => existsSync(p)) ?? null;
}

/** Memória de cálculo legível (nunca JSON cru). */
export function formatarMemoriaCalculo(m: MedicaoPdfLinha): string {
  const mem = (m.memoria ?? {}) as Record<string, unknown>;
  const nLeituras = Array.isArray(m.leituras) ? m.leituras.length : num(mem.n);
  const media = m.mediaCorrigida ?? m.media ?? num(mem.media);
  const s = m.desvioPadrao ?? num(mem.s) ?? num(mem.desvioPadrao);
  const uA = m.uA ?? num(mem.uA);
  const uRes = m.uResolucao ?? num(mem.uResolucao);
  const uEq =
    num(mem.uEquipamento) ??
    (uA != null || uRes != null ? Math.sqrt((uA ?? 0) ** 2 + (uRes ?? 0) ** 2) : null);
  const uc = m.uc ?? num(mem.uc);
  const k = m.fatorK ?? num(mem.k) ?? num(mem.fatorK);
  const uk = m.uk ?? num(mem.uk);
  const rotuloVn =
    m.vn != null ? `${fmt(m.vn, m.vn % 1 === 0 ? 0 : 1)}${m.unidade ? ` ${m.unidade}` : ""}` : null;
  const tituloLimpo = m.titulo?.trim() ?? "";
  let ponto: string;
  if (/^ponto\b/i.test(tituloLimpo)) {
    ponto = tituloLimpo;
  } else if (rotuloVn) {
    ponto = `Ponto ${rotuloVn}`;
  } else if (tituloLimpo) {
    ponto = `Ponto ${tituloLimpo}${m.unidade ? ` ${m.unidade}` : ""}`;
  } else {
    ponto = "Ponto";
  }

  const partes: string[] = [];
  if (nLeituras != null) partes.push(`n = ${nLeituras}`);
  if (media != null) partes.push(`Média = ${fmt(media)}`);
  if (s != null) partes.push(`s = ${fmt(s)}`);
  if (uEq != null) partes.push(`Uequip = ${fmt(uEq)}`);
  if (m.uPadrao != null || num(mem.uPadrao) != null) {
    partes.push(`Ucal = ${fmt(m.uPadrao ?? num(mem.uPadrao))}`);
  }
  if (uc != null) partes.push(`Uc = ${fmt(uc)}`);
  if (k != null) partes.push(`k = ${fmt(k, 2)}`);
  if (uk != null) partes.push(`Uk = ${fmt(uk)}`);
  if (mem.zonaIncerteza === true) partes.push("zona de incerteza = NÃO CONFORME");

  const avisos = Array.isArray(mem.avisos)
    ? (mem.avisos as unknown[]).filter((a): a is string => typeof a === "string" && a.trim().length > 0)
    : [];
  const base = `${ponto} — ${partes.length ? partes.join(", ") : "sem componentes numéricos"}`;
  return avisos.length ? `${base}; ${avisos.join("; ")}` : base;
}

type Ctx = {
  doc: PDFKit.PDFDocument;
  left: number;
  width: number;
  contentTop: number;
  contentBottom: number;
  payload: CertificadoLaudoPdfPayload;
  selo: SeloLaudo;
  texto: string;
  rev: string;
  logo: string | null;
};

function ensure(ctx: Ctx, needed: number, onNewPage?: () => void) {
  if (ctx.doc.y + needed <= ctx.contentBottom) return;
  ctx.doc.addPage();
  drawHeader(ctx);
  ctx.doc.y = ctx.contentTop;
  onNewPage?.();
}

function drawHeader(ctx: Ctx) {
  const { doc, left, width, payload, selo, texto, rev, logo } = ctx;
  const y0 = MARGIN - 8;
  if (logo) {
    try {
      doc.image(logo, left, y0, { height: 28 });
    } catch {
      doc.font("Helvetica-Bold").fontSize(9).fillColor(INK).text("BlueBeaver", left, y0 + 8, { lineBreak: false });
    }
  } else {
    doc.font("Helvetica-Bold").fontSize(9).fillColor(INK).text("BlueBeaver", left, y0 + 8, { lineBreak: false });
  }

  const numTxt = `Nº ${payload.numero}${rev}`;
  doc.font("Helvetica-Bold").fontSize(10);
  const numW = Math.max(doc.widthOfString(numTxt) + 6, 72);
  // Selo discreto (pílula) sob o número — reserva a mesma faixa à direita.
  const pill = texto;
  doc.font("Helvetica-Bold").fontSize(7);
  const pw = Math.min(118, doc.widthOfString(pill) + 14);
  const rightReserve = Math.max(numW, pw) + 10;

  const titleLeft = left + LOGO_RESERVE;
  const titleWidth = Math.max(80, width - LOGO_RESERVE - rightReserve);
  const titulo = payload.titulo.trim();
  let fontSize = 11;
  doc.font("Helvetica-Bold").fontSize(fontSize);
  while (fontSize > 7.5 && doc.widthOfString(titulo) > titleWidth) {
    fontSize -= 0.5;
    doc.fontSize(fontSize);
  }
  const titleH = doc.heightOfString(titulo, { width: titleWidth, align: "center" });
  const titleBand = 34;
  const titleY = y0 + Math.max(2, (titleBand - titleH) / 2);
  doc.fillColor(INK).text(titulo, titleLeft, titleY, {
    width: titleWidth,
    align: "center",
  });

  doc.font("Helvetica-Bold").fontSize(10).fillColor(INK).text(numTxt, left + width - rightReserve, y0 + 2, {
    width: rightReserve,
    align: "right",
    lineBreak: false,
  });

  const px = left + width - pw;
  const py = y0 + 18;
  doc.save();
  doc.roundedRect(px, py, pw, 13, 6).fillAndStroke(corSelo(selo), corSelo(selo));
  doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(7).text(pill, px, py + 2.5, {
    width: pw,
    align: "center",
    lineBreak: false,
  });
  doc.restore();

  doc.moveTo(left, y0 + 44).lineTo(left + width, y0 + 44).strokeColor("#cccccc").lineWidth(0.6).stroke();
  doc.y = ctx.contentTop;
  doc.fillColor(INK);
}

function drawFooterPlaceholder(_ctx: Ctx) {
  // Rodapé real é desenhado no final com Pág. X de Y.
}

function sectionBar(ctx: Ctx, title: string) {
  ensure(ctx, 28);
  const { doc, left, width } = ctx;
  const y = doc.y;
  doc.save();
  doc.rect(left, y, width, 16).fill(SECTION);
  doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(9).text(title, left + 8, y + 3.5, {
    width: width - 16,
    lineBreak: false,
  });
  doc.restore();
  doc.y = y + 20;
  doc.fillColor(INK);
}

function fieldPair(
  ctx: Ctx,
  x: number,
  y: number,
  maxW: number,
  label: string,
  value: string,
) {
  const { doc } = ctx;
  doc.font("Helvetica").fontSize(9).fillColor(MUTED);
  const labelTxt = `${label} `;
  const lw = doc.widthOfString(labelTxt);
  doc.text(labelTxt, x, y, { lineBreak: false });
  doc.font("Helvetica").fillColor(INK).text(value || "—", x + lw, y, {
    width: Math.max(20, maxW - lw),
    lineBreak: false,
    ellipsis: true,
  });
}

function fieldRow(
  ctx: Ctx,
  leftLabel: string,
  leftValue: string,
  rightLabel?: string,
  rightValue?: string,
) {
  ensure(ctx, 14);
  const { left, width } = ctx;
  const y = ctx.doc.y;
  const col = width / 2;
  if (rightLabel != null) {
    fieldPair(ctx, left, y, col - 8, leftLabel, leftValue);
    fieldPair(ctx, left + col, y, col - 8, rightLabel, rightValue ?? "—");
  } else {
    fieldPair(ctx, left, y, width, leftLabel, leftValue);
  }
  ctx.doc.y = y + 13;
  ctx.doc.fillColor(INK);
}

function drawCheck(doc: PDFKit.PDFDocument, x: number, y: number, ok: boolean) {
  doc.save();
  doc.lineWidth(1.2).strokeColor(INK);
  if (ok) {
    doc
      .moveTo(x, y + 4)
      .lineTo(x + 3, y + 7)
      .lineTo(x + 9, y + 1)
      .stroke();
  } else {
    doc.moveTo(x, y + 1).lineTo(x + 8, y + 9).stroke();
    doc.moveTo(x + 8, y + 1).lineTo(x, y + 9).stroke();
  }
  doc.restore();
}

function maxLeituras(meds: MedicaoPdfLinha[]): number {
  let n = 1;
  for (const m of meds) n = Math.max(n, (m.leituras ?? []).length, 1);
  return Math.min(n, 3);
}

function ambientLeituras(c: NonNullable<CertificadoLaudoPdfPayload["condicoesAmbientais"]>[number]): string[] {
  if (c.leituras?.length) return c.leituras;
  if (c.leitura != null && c.leitura !== "") return [c.leitura];
  return ["—"];
}

export function buildCertificadoLaudoPdf(
  payload: CertificadoLaudoPdfPayload,
  opts: CertificadoLaudoPdfOpts = {},
): Promise<Buffer> {
  if (!payload.titulo?.trim()) {
    return Promise.reject(new Error("Título do documento ausente; não é possível emitir o PDF."));
  }
  const selo = seloLaudo(payload);
  const texto = textoSelo(selo);
  const rev = payload.revisaoNumero && payload.revisaoNumero > 0 ? ` · Rev. ${payload.revisaoNumero}` : "";
  const logo = logoCaminho();

  return new Promise((resolveBuf, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: MARGIN,
      bufferPages: true,
      autoFirstPage: true,
      info: {
        Title: `${payload.titulo.trim()} ${payload.numero}`,
        Author: "BlueBeaver / Aion Engenharia Clínica",
      },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c as Buffer));
    doc.on("end", () => resolveBuf(Buffer.concat(chunks)));
    doc.on("error", reject);

    const left = doc.page.margins.left;
    const width = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const contentTop = MARGIN + HEADER_H - 16;
    const contentBottom = doc.page.height - MARGIN - FOOTER_H + 8;

    const ctx: Ctx = {
      doc,
      left,
      width,
      contentTop,
      contentBottom,
      payload,
      selo,
      texto,
      rev,
      logo,
    };

    // ——— Página 1: folha de rosto ———
    drawHeader(ctx);
    doc.y = contentTop;

    sectionBar(ctx, "Cliente");
    fieldRow(ctx, "Nome:", payload.instituicao.nome, "CNPJ:", payload.instituicao.cnpj ?? "—");
    fieldRow(ctx, "Endereço:", payload.instituicao.endereco ?? "—");
    doc.moveDown(0.35);

    const eq = payload.equipamento;
    sectionBar(ctx, "Equipamento");
    fieldRow(ctx, "Descrição:", eq.nome);
    fieldRow(ctx, "Marca:", eq.fabricante ?? "—", "Modelo:", eq.modelo ?? "—");
    fieldRow(ctx, "Patrimônio:", eq.patrimonio ?? "—");
    fieldRow(ctx, "Nº de Série:", eq.nSerie ?? "—", "TAG:", eq.tag);
    fieldRow(ctx, "Localização:", eq.setor ?? "—");
    const procTxt = payload.procedimento
      ? `${payload.procedimento.codigo ? `${payload.procedimento.codigo} — ` : ""}${payload.procedimento.nome}${
          payload.procedimento.versao != null ? ` v${payload.procedimento.versao}` : ""
        }`
      : "—";
    fieldRow(ctx, "Procedimento:", procTxt);
    doc.moveDown(0.35);

    if (!payload.ocultarPadroes) {
      sectionBar(ctx, "Padrões Utilizados");
      const cols = [
        { key: "eq", label: "Equipamento", w: width * 0.26 },
        { key: "ns", label: "Nº de Série", w: width * 0.14 },
        { key: "cert", label: "Nº do Cert. Calib.", w: width * 0.16 },
        { key: "em", label: "Emissão", w: width * 0.12 },
        { key: "val", label: "Validade", w: width * 0.12 },
        { key: "ras", label: "Rastreabilidade", w: width * 0.2 },
      ];
      ensure(ctx, 28);
      let x = left;
      const hy = doc.y;
      doc.font("Helvetica-Bold").fontSize(7.5).fillColor(INK);
      for (const c of cols) {
        doc.text(c.label, x, hy, { width: c.w - 4, lineBreak: false });
        x += c.w;
      }
      doc
        .moveTo(left, hy + 11)
        .lineTo(left + width, hy + 11)
        .strokeColor(LINE)
        .lineWidth(0.7)
        .stroke();
      doc.y = hy + 14;
      const padroes = payload.padroes ?? [];
      if (!padroes.length) {
        doc.font("Helvetica").fontSize(8).fillColor(MUTED).text("—", left, doc.y);
        doc.y += 12;
      } else {
        for (const p of padroes) {
          ensure(ctx, 16);
          const y = doc.y;
          let cx = left;
          const vals = [
            p.nome || "—",
            p.nSerie || "—",
            p.certificadoNumero || "—",
            dataTxt(p.dataEmissao),
            dataTxt(p.dataValidade),
            p.rastreabilidade || "—",
          ];
          doc.font("Helvetica").fontSize(7.5).fillColor(MUTED);
          cols.forEach((c, i) => {
            doc.text(vals[i]!, cx, y, { width: c.w - 4, height: 12, ellipsis: true, lineBreak: false });
            cx += c.w;
          });
          doc.y = y + 12;
        }
      }
      doc.moveDown(0.4);
    }

    ensure(ctx, 70);
    doc.moveDown(0.6);
    doc.font("Helvetica").fontSize(9).fillColor(INK).text(DECLARACAO, left, doc.y, {
      width,
      align: "center",
    });
    doc.moveDown(0.45);

    if (selo === "APROVADO" && payload.fraseLiberacao !== false) {
      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor(INK)
        .text(
          "Conclusão: o equipamento encontra-se conforme os critérios do procedimento e liberado para uso.",
          left,
          doc.y,
          { width, align: "center" },
        );
      doc.moveDown(0.35);
    } else if (selo === "REPROVADO" || payload.resultado === "NAO_CONFORME") {
      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor("#b42318")
        .text("Conclusão: equipamento não conforme aos critérios do procedimento.", left, doc.y, {
          width,
          align: "center",
        });
      doc.moveDown(0.35);
    }

    ensure(ctx, 28);
    const datasY = doc.y;
    doc.font("Helvetica").fontSize(9).fillColor(INK);
    doc.text(`Data de Execução: ${dataTxt(payload.dataExecucao)}`, left + width * 0.12, datasY, {
      lineBreak: false,
    });
    doc.text(`Validade: ${dataTxt(payload.validadeAte)}`, left + width * 0.55, datasY, { lineBreak: false });
    doc.y = datasY + 28;

    ensure(ctx, 90);
    const sigY = doc.y + 24;
    const colW = width / 2;
    doc.font("Helvetica-Bold").fontSize(9).fillColor(INK);
    doc.text(payload.tecnicoNome?.trim() || "—", left, sigY, { width: colW - 12, align: "center" });
    doc.text(payload.responsavelTecnico?.nome?.trim() || "—", left + colW, sigY, {
      width: colW - 12,
      align: "center",
    });
    doc.font("Helvetica").fontSize(8).fillColor(MUTED);
    doc.text("Técnico Executor", left, sigY + 14, { width: colW - 12, align: "center" });
    const crea = formatarCreaRegistro(payload.responsavelTecnico?.registro);
    if (crea) {
      doc.text(crea, left + colW, sigY + 12, { width: colW - 12, align: "center" });
      doc.text("Responsável Técnico", left + colW, sigY + 24, { width: colW - 12, align: "center" });
    } else {
      doc.text("Responsável Técnico", left + colW, sigY + 14, { width: colW - 12, align: "center" });
    }

    doc.y = sigY + 52;
    ensure(ctx, 36);
    doc.font("Helvetica-Bold").fontSize(9).fillColor(INK).text("Aprovação Final", left, doc.y, {
      width,
      align: "center",
    });
    if (payload.analisadoPorNome) {
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor(MUTED)
        .text(`${payload.analisadoPorNome} · ${dataTxt(payload.analisadoEm)}`, left, doc.y + 2, {
          width,
          align: "center",
        });
    }
    if (opts.incluirAssinaturaDigital) {
      doc.moveDown(0.4);
      doc
        .font("Helvetica")
        .fontSize(7)
        .fillColor("#667085")
        .text(
          "Identificação eletrônica de autoria. Não constitui assinatura digital certificada (ICP-Brasil).",
          left,
          doc.y,
          { width, align: "center" },
        );
    }

    // ——— Página 2+: LEITURAS / RESULTADOS ———
    const meds = payload.medicoes ?? [];
    const amb = payload.condicoesAmbientais ?? [];
    const checklist = payload.checklist ?? [];
    const temLeituras = meds.length > 0 || amb.length > 0 || checklist.length > 0;

    if (temLeituras) {
      doc.addPage();
      drawHeader(ctx);
      doc.y = contentTop;
      doc.font("Helvetica-Bold").fontSize(12).fillColor(INK).text("LEITURAS", left, doc.y, {
        width,
        align: "center",
      });
      doc.moveDown(0.55);

      if (amb.length) {
        doc.font("Helvetica-Bold").fontSize(9).fillColor(INK).text("CONDIÇÕES AMBIENTAIS", left, doc.y);
        doc.moveDown(0.25);
        const nLeit = Math.max(1, ...amb.map((c) => ambientLeituras(c).length));
        const colPonto = width * 0.45;
        const colL = (width - colPonto) / nLeit;
        ensure(ctx, 22);
        const by = doc.y;
        const bh = 14;
        doc.lineWidth(0.8).strokeColor(LINE).rect(left, by, width, bh).stroke();
        doc.font("Helvetica-Bold").fontSize(8).fillColor(INK);
        doc.text("PONTO", left + 4, by + 3, { width: colPonto - 8, lineBreak: false });
        for (let i = 0; i < nLeit; i++) {
          doc.text(`LEITURA ${i + 1}`, left + colPonto + i * colL, by + 3, {
            width: colL,
            align: "center",
            lineBreak: false,
          });
        }
        doc.y = by + bh + 4;
        for (const c of amb) {
          ensure(ctx, 14);
          const y = doc.y;
          const vals = ambientLeituras(c);
          doc.font("Helvetica").fontSize(8).fillColor(MUTED).text(c.ponto, left + 4, y, {
            width: colPonto - 8,
            lineBreak: false,
          });
          for (let i = 0; i < nLeit; i++) {
            doc.text(vals[i] ?? "—", left + colPonto + i * colL, y, {
              width: colL,
              align: "center",
              lineBreak: false,
            });
          }
          doc.y = y + 13;
        }
        doc.moveDown(0.45);
      }

      if (checklist.length) {
        ensure(ctx, 40);
        doc.font("Helvetica-Bold").fontSize(9).fillColor(INK).text("VERIFICAÇÕES GERAIS", left, doc.y);
        doc.moveDown(0.25);
        const wItem = width * 0.55;
        const wOk = width * 0.08;
        const wNo = width * 0.08;
        const wObs = width * 0.29;
        const rowH = 16;
        const drawChecklistHeader = () => {
          let y = doc.y;
          doc.lineWidth(0.7).strokeColor(LINE);
          doc.rect(left, y, wItem, rowH).stroke();
          doc.rect(left + wItem, y, wOk, rowH).stroke();
          doc.rect(left + wItem + wOk, y, wNo, rowH).stroke();
          doc.rect(left + wItem + wOk + wNo, y, wObs, rowH).stroke();
          doc.font("Helvetica-Bold").fontSize(8).fillColor(INK);
          doc.text("Item", left + 4, y + 4, { width: wItem - 8, lineBreak: false });
          drawCheck(doc, left + wItem + wOk / 2 - 4, y + 3, true);
          drawCheck(doc, left + wItem + wOk + wNo / 2 - 4, y + 3, false);
          doc.text("Observação", left + wItem + wOk + wNo + 4, y + 4, {
            width: wObs - 8,
            lineBreak: false,
          });
          doc.y = y + rowH;
        };
        ensure(ctx, rowH + 4);
        drawChecklistHeader();
        for (const item of checklist) {
          ensure(ctx, rowH + 2, () => {
            doc.font("Helvetica-Bold").fontSize(9).fillColor(INK).text("VERIFICAÇÕES GERAIS (cont.)", left, doc.y);
            doc.moveDown(0.2);
            drawChecklistHeader();
          });
          const y = doc.y;
          doc.lineWidth(0.6).strokeColor(LINE);
          doc.rect(left, y, wItem, rowH).stroke();
          doc.rect(left + wItem, y, wOk, rowH).stroke();
          doc.rect(left + wItem + wOk, y, wNo, rowH).stroke();
          doc.rect(left + wItem + wOk + wNo, y, wObs, rowH).stroke();
          doc.font("Helvetica").fontSize(8).fillColor(MUTED).text(item.item, left + 4, y + 4, {
            width: wItem - 8,
            height: rowH - 6,
            ellipsis: true,
            lineBreak: false,
          });
          if (item.ok === true) drawCheck(doc, left + wItem + wOk / 2 - 4, y + 3, true);
          if (item.ok === false) drawCheck(doc, left + wItem + wOk + wNo / 2 - 4, y + 3, false);
          doc
            .font("Helvetica")
            .fontSize(7.5)
            .fillColor(MUTED)
            .text(item.observacao?.trim() || "", left + wItem + wOk + wNo + 4, y + 4, {
              width: wObs - 8,
              height: rowH - 6,
              ellipsis: true,
              lineBreak: false,
            });
          doc.y = y + rowH;
        }
        doc.moveDown(0.25);
        const legY = doc.y;
        doc.font("Helvetica").fontSize(7).fillColor(MUTED).text("Legenda:", left, legY, { lineBreak: false });
        drawCheck(doc, left + 42, legY - 1, true);
        doc.text("- Sim", left + 54, legY, { lineBreak: false });
        drawCheck(doc, left + 90, legY - 1, false);
        doc.text("- Não", left + 102, legY, { lineBreak: false });
        doc.y = legY + 12;
        doc.moveDown(0.35);
      }

      if (meds.length) {
        const nLeit = maxLeituras(meds);
        const grupos = new Map<string, MedicaoPdfLinha[]>();
        for (const m of meds) {
          const tituloUp = (m.titulo ?? "").toUpperCase();
          const key = tituloUp.includes("TEMPERATURA") || (m.unidade ?? "").includes("ºC") || (m.unidade ?? "").includes("°C")
            ? "CALIBRAÇÃO DA TEMPERATURA"
            : m.unidade
              ? `CALIBRAÇÃO (${m.unidade})`
              : "CALIBRAÇÃO";
          const list = grupos.get(key) ?? [];
          list.push(m);
          grupos.set(key, list);
        }

        for (const [tituloGrupo, linhas] of grupos) {
          ensure(ctx, 40);
          doc.font("Helvetica-Bold").fontSize(9).fillColor(INK).text(tituloGrupo, left, doc.y);
          doc.moveDown(0.2);
          const parts = [
            { label: "Item", w: width * 0.08 },
            { label: "Unidade", w: width * 0.1 },
            { label: "Valor Nominal", w: width * 0.14 },
            ...Array.from({ length: nLeit }, (_, i) => ({
              label: `Leitura ${i + 1}`,
              w: width * (0.28 / nLeit),
            })),
            { label: "Média", w: width * 0.14 },
            { label: "Desvio Padrão", w: width * 0.16 },
          ];
          const sumW = parts.reduce((a, p) => a + p.w, 0);
          parts.forEach((p) => {
            p.w = (p.w / sumW) * width;
          });

          const drawMedHeader = () => {
            let hx = left;
            const hy = doc.y;
            doc.font("Helvetica-Bold").fontSize(7.5).fillColor(INK);
            for (const p of parts) {
              doc.text(p.label, hx, hy, { width: p.w - 2, align: "center", lineBreak: false });
              hx += p.w;
            }
            doc.y = hy + 12;
          };

          ensure(ctx, 16);
          drawMedHeader();

          linhas.forEach((m, idx) => {
            ensure(ctx, 14, () => {
              doc.font("Helvetica-Bold").fontSize(9).fillColor(INK).text(`${tituloGrupo} (cont.)`, left, doc.y);
              doc.moveDown(0.15);
              drawMedHeader();
            });
            const y = doc.y;
            const leit = m.leituras ?? [];
            const vals = [
              String(idx + 1),
              m.unidade ?? "—",
              fmt(m.vn, 6),
              ...Array.from({ length: nLeit }, (_, i) => fmt(leit[i] ?? null, 3)),
              fmt(m.mediaCorrigida ?? m.media, 6),
              fmt(m.desvioPadrao, 6),
            ];
            let cx = left;
            doc.font("Helvetica").fontSize(7.5).fillColor(MUTED);
            parts.forEach((p, i) => {
              doc.text(vals[i]!, cx, y, { width: p.w - 2, align: "center", lineBreak: false });
              cx += p.w;
            });
            doc.y = y + 12;
          });
          doc.moveDown(0.4);
        }

        ensure(ctx, 30);
        doc
          .moveTo(left, doc.y)
          .lineTo(left + width, doc.y)
          .strokeColor(LINE)
          .lineWidth(0.7)
          .stroke();
        doc.moveDown(0.35);
        doc.font("Helvetica-Bold").fontSize(10).fillColor(INK).text("RESULTADOS", left, doc.y, {
          width,
          align: "center",
        });
        doc.moveDown(0.35);

        const rcols = [
          { label: "Item", w: width * 0.07 },
          { label: "Incerteza do Equipamento", w: width * 0.14 },
          { label: "Incerteza do Calibrador", w: width * 0.14 },
          { label: "Incerteza Combinada (Uc)", w: width * 0.14 },
          { label: "Fator K", w: width * 0.09 },
          { label: "Incerteza Expandida (Uk)", w: width * 0.14 },
          { label: "Erro (%)", w: width * 0.1 },
          { label: "Conformidade", w: width * 0.18 },
        ];
        doc.font("Helvetica-Bold").fontSize(6.5);
        const headerPadTop = 2;
        const headerPadBottom = 6;
        const dataPadTop = 8;
        let headerH = 0;
        for (const c of rcols) {
          headerH = Math.max(
            headerH,
            doc.heightOfString(c.label, { width: Math.max(8, c.w - 2), align: "center" }),
          );
        }
        headerH = Math.ceil(headerH) + 4;
        const drawResultadosHeader = () => {
          const ry = doc.y + headerPadTop;
          let rx = left;
          doc.font("Helvetica-Bold").fontSize(6.5).fillColor(INK);
          for (const c of rcols) {
            doc.text(c.label, rx, ry, {
              width: Math.max(8, c.w - 2),
              align: "center",
              lineBreak: true,
            });
            rx += c.w;
          }
          const lineY = ry + headerH + headerPadBottom;
          doc
            .moveTo(left, lineY)
            .lineTo(left + width, lineY)
            .strokeColor(LINE)
            .lineWidth(0.6)
            .stroke();
          doc.y = lineY + dataPadTop;
        };
        ensure(ctx, headerH + headerPadTop + headerPadBottom + dataPadTop + 14);
        drawResultadosHeader();

        meds.forEach((m, idx) => {
          ensure(ctx, 14, () => {
            doc.font("Helvetica-Bold").fontSize(10).fillColor(INK).text("RESULTADOS (cont.)", left, doc.y, {
              width,
              align: "center",
            });
            doc.moveDown(0.25);
            drawResultadosHeader();
          });
          const y = doc.y;
          const vals = [
            String(idx + 1),
            fmt(uEquipamento(m), 6),
            fmt(m.uPadrao, 6),
            fmt(m.uc, 6),
            fmt(m.fatorK, 6),
            fmt(m.uk, 6),
            fmt(m.erroRelativoPct ?? m.erro, 3),
            conformidadeTxt(m.conformidade),
          ];
          let cx = left;
          doc.font("Helvetica").fontSize(7).fillColor(MUTED);
          rcols.forEach((c, i) => {
            doc.text(vals[i]!, cx, y, { width: c.w - 2, align: "center", lineBreak: false });
            cx += c.w;
          });
          doc.y = y + 12;
        });

        doc.moveDown(0.45);
        ensure(ctx, 28);
        doc
          .font("Helvetica-Bold")
          .fontSize(9)
          .fillColor(INK)
          .text("ANÁLISE DE CONFORMIDADE", left, doc.y);
        doc.moveDown(0.2);
        for (const m of meds) {
          ensure(ctx, 16);
          const media = m.mediaCorrigida ?? m.media;
          const uk = m.uk ?? 0;
          const lo = media != null ? media - uk : null;
          const hi = media != null ? media + uk : null;
          const cor = m.conformidade === "NAO_CONFORME" ? "#b42318" : INK;
          doc
            .font("Helvetica")
            .fontSize(8)
            .fillColor(cor)
            .text(
              `${m.titulo ?? "Ponto"} · VN ${fmt(m.vn)} · Média ${fmt(media)} · Uk ${fmt(m.uk)} · intervalo [${fmt(lo)}; ${fmt(hi)}] · Limites [${fmt(m.limiteMin)}; ${fmt(m.limiteMax)}] · ${conformidadeTxt(m.conformidade)}`,
              left,
              doc.y,
              { width },
            );
        }

        if (opts.incluirCalculos) {
          doc.moveDown(0.35);
          ensure(ctx, 28);
          doc.font("Helvetica-Bold").fontSize(9).fillColor(INK).text("MEMÓRIA DE CÁLCULO", left, doc.y);
          doc.moveDown(0.2);
          for (const m of meds) {
            ensure(ctx, 16);
            doc.font("Helvetica").fontSize(8).fillColor("#475467").text(formatarMemoriaCalculo(m), left, doc.y, {
              width,
            });
          }
        }
      }
    }

    drawFooterPlaceholder(ctx);

    // Rodapé + cabeçalho em todas as páginas (Pág. X de Y real).
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      const bottomAntes = doc.page.margins.bottom;
      const topAntes = doc.page.margins.top;
      doc.page.margins.bottom = 0;
      doc.page.margins.top = 0;

      // Reaplica cabeçalho (já desenhado no fluxo; reforça número/selo se página gerada por ensure).
      // Rodapé:
      const fy = doc.page.height - MARGIN - 6;
      doc
        .moveTo(left, fy - 18)
        .lineTo(left + width, fy - 18)
        .strokeColor(LINE)
        .lineWidth(0.6)
        .stroke();
      doc.font("Helvetica-Bold").fontSize(7).fillColor(INK).text(payload.instituicao.nome, left, fy - 14, {
        width: width * 0.72,
        lineBreak: false,
      });
      const linha2 = [payload.instituicao.endereco].filter(Boolean).join(" · ");
      if (linha2) {
        doc.font("Helvetica").fontSize(6.5).fillColor(MUTED).text(linha2, left, fy - 4, {
          width: width * 0.72,
          lineBreak: false,
        });
      }
      const linha3 = [
        payload.instituicao.telefone ? `Tel. ${payload.instituicao.telefone}` : null,
        payload.instituicao.cnpj ? `CNPJ ${payload.instituicao.cnpj}` : null,
        payload.instituicao.website,
      ]
        .filter(Boolean)
        .join(" · ");
      if (linha3) {
        doc.font("Helvetica").fontSize(6.5).fillColor(MUTED).text(linha3, left, fy + 6, {
          width: width * 0.72,
          lineBreak: false,
        });
      }
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor(INK)
        .text(`Pág. ${i + 1} de ${range.count}`, left, fy - 8, {
          width,
          align: "right",
          lineBreak: false,
        });

      doc.page.margins.bottom = bottomAntes;
      doc.page.margins.top = topAntes;
    }

    doc.end();
  });
}

export type { SeloLaudo };
