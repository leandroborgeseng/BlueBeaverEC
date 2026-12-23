/**
 * PDF do certificado/laudo no layout Effort + selo de situação (RN-L42/L43, D16).
 */
import PDFDocument from "pdfkit";
import { formatarDataCivil } from "@aion/shared";
import { seloLaudo, textoSelo, type SeloLaudo } from "./laudo-ciclo";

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

export type CertificadoLaudoPdfPayload = {
  instituicao: { nome: string; cnpj?: string | null; endereco?: string | null };
  numero: string;
  revisaoNumero?: number | null;
  tipo: string;
  titulo?: string | null;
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
  condicoesAmbientais?: Array<{ ponto: string; leitura: string }>;
  medicoes?: MedicaoPdfLinha[];
  idCurto?: string;
};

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
    (uA != null || uRes != null
      ? Math.sqrt((uA ?? 0) ** 2 + (uRes ?? 0) ** 2)
      : null);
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

export function buildCertificadoLaudoPdf(
  payload: CertificadoLaudoPdfPayload,
  opts: CertificadoLaudoPdfOpts = {},
): Promise<Buffer> {
  const selo = seloLaudo(payload);
  const texto = textoSelo(selo);
  const rev = payload.revisaoNumero && payload.revisaoNumero > 0 ? ` · Rev. ${payload.revisaoNumero}` : "";

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 40, bufferPages: true, autoFirstPage: true });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c as Buffer));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const left = doc.page.margins.left;
    const right = doc.page.margins.right;
    const contentWidth = doc.page.width - left - right;

    const write = (str: string, style: PDFKit.Mixins.TextOptions & { size?: number; color?: string } = {}) => {
      const { size, color, ...rest } = style;
      if (size != null) doc.fontSize(size);
      if (color != null) doc.fillColor(color);
      doc.x = left;
      doc.text(str, left, doc.y, { width: contentWidth, ...rest });
    };

    const titulo = payload.titulo?.trim() || "CERTIFICADO DE CALIBRAÇÃO";
    write(payload.instituicao.nome, { size: 11, color: "#101828" });
    write(payload.instituicao.cnpj ? `CNPJ ${payload.instituicao.cnpj}` : "", { size: 9, color: "#667085" });
    doc.moveDown(0.4);
    write(titulo, { size: 14, color: "#101828", align: "center" });
    write(`Nº ${payload.numero}${rev}`, { size: 11, color: "#101828", align: "center" });

    // Selo rotacionado: save/restore + reposiciona o cursor na margem esquerda.
    const yAposTitulo = doc.y + 8;
    doc.save();
    doc.rotate(-18, { origin: [480, 90] });
    doc.fontSize(16).fillColor(corSelo(selo)).text(texto, 400, 70, { width: 160, align: "center", lineBreak: false });
    doc.restore();
    doc.x = left;
    doc.y = yAposTitulo;
    doc.fillColor("#101828");

    if (selo === "RASCUNHO") {
      const yAntes = doc.y;
      doc.save();
      doc.opacity(0.12);
      doc.fontSize(64).fillColor("#667085").text("RASCUNHO", left, 320, {
        align: "center",
        width: contentWidth,
        lineBreak: false,
      });
      doc.restore();
      doc.opacity(1);
      doc.x = left;
      doc.y = yAntes;
    }

    doc.moveDown(0.4);
    write("Cliente", { size: 10, color: "#101828", underline: true });
    write(`Nome: ${payload.instituicao.nome}`, { size: 9, color: "#344054" });
    write(`CNPJ: ${payload.instituicao.cnpj ?? "—"}`, { size: 9, color: "#344054" });
    write(`Endereço: ${payload.instituicao.endereco ?? "—"}`, { size: 9, color: "#344054" });
    doc.moveDown(0.35);

    write("Equipamento", { size: 10, color: "#101828", underline: true });
    const eq = payload.equipamento;
    write(`Descrição: ${eq.nome}`, { size: 9, color: "#344054" });
    write(`Marca: ${eq.fabricante ?? "—"}  ·  Modelo: ${eq.modelo ?? "—"}`, { size: 9, color: "#344054" });
    write(
      `Série: ${eq.nSerie ?? "—"}  ·  Patrimônio: ${eq.patrimonio ?? "—"}  ·  TAG: ${eq.tag}`,
      { size: 9, color: "#344054" },
    );
    write(`Localização: ${eq.setor ?? "—"}`, { size: 9, color: "#344054" });
    write(
      `Procedimento: ${payload.procedimento?.codigo ?? payload.procedimento?.nome ?? "—"}${
        payload.procedimento?.versao != null ? ` v${payload.procedimento.versao}` : ""
      }`,
      { size: 9, color: "#344054" },
    );
    doc.moveDown(0.35);

    if (!payload.ocultarPadroes) {
      write("Padrões Utilizados", { size: 10, color: "#101828", underline: true });
      for (const p of payload.padroes ?? []) {
        write(
          `${p.nome} · NS ${p.nSerie ?? "—"} · Cert. ${p.certificadoNumero ?? "—"} · Em. ${dataTxt(p.dataEmissao)} · Val. ${dataTxt(p.dataValidade)}${
            p.rastreabilidade ? ` · ${p.rastreabilidade}` : ""
          }`,
          { size: 8, color: "#344054" },
        );
      }
      if (!(payload.padroes ?? []).length) write("—", { size: 8, color: "#344054" });
      doc.moveDown(0.35);
    }

    if (selo === "APROVADO" && payload.fraseLiberacao !== false) {
      write(
        "Conclusão: o equipamento encontra-se conforme os critérios do procedimento e liberado para uso.",
        { size: 9, color: "#101828" },
      );
      doc.moveDown(0.25);
    }

    write(`Data de execução: ${dataTxt(payload.dataExecucao)}`, { size: 9, color: "#344054" });
    write(`Validade: ${dataTxt(payload.validadeAte)}`, { size: 9, color: "#344054" });
    if (payload.analisadoPorNome) {
      write(`Análise: ${payload.analisadoPorNome} em ${dataTxt(payload.analisadoEm)}`, {
        size: 9,
        color: "#344054",
      });
    }
    doc.moveDown(0.4);

    if (payload.condicoesAmbientais?.length) {
      write("Condições Ambientais", { size: 10, color: "#101828", underline: true });
      for (const c of payload.condicoesAmbientais) {
        write(`${c.ponto}: ${c.leitura}`, { size: 8, color: "#344054" });
      }
      doc.moveDown(0.25);
    }

    const meds = payload.medicoes ?? [];
    if (meds.length) {
      write("Leituras / Calibração", { size: 10, color: "#101828", underline: true });
      for (const m of meds) {
        const leit = (m.leituras ?? []).map((x) => fmt(x)).join("; ");
        write(
          `${m.titulo ?? "Ponto"} · VN ${fmt(m.vn)} ${m.unidade ?? ""} · L: ${leit || "—"} · Média ${fmt(m.media)} · s ${fmt(m.desvioPadrao)} · k ${fmt(m.fatorK, 2)} · Uk ${fmt(m.uk)}`,
          { size: 8, color: "#344054" },
        );
      }
      doc.moveDown(0.25);

      write("Resultados", { size: 10, color: "#101828", underline: true });
      for (const m of meds) {
        const uEq = Math.sqrt((m.uA ?? 0) ** 2 + (m.uResolucao ?? 0) ** 2);
        write(
          `${m.titulo ?? "Ponto"} · Uequip ${fmt(uEq)} · Ucal ${fmt(m.uPadrao)} · Uc ${fmt(m.uc)} · k ${fmt(m.fatorK, 2)} · Uk ${fmt(m.uk)} · Erro ${fmt(m.erro)} (${fmt(m.erroRelativoPct, 2)} %)`,
          { size: 8, color: "#344054" },
        );
      }
      doc.moveDown(0.25);

      write("Análise de Conformidade", { size: 10, color: "#101828", underline: true });
      for (const m of meds) {
        const media = m.mediaCorrigida ?? m.media;
        const uk = m.uk ?? 0;
        const lo = media != null ? media - uk : null;
        const hi = media != null ? media + uk : null;
        write(
          `VN ${fmt(m.vn)} · Média ${fmt(media)} · Uk ${fmt(m.uk)} · [${fmt(lo)}; ${fmt(hi)}] · Min ${fmt(m.limiteMin)} · Max ${fmt(m.limiteMax)} · ${m.conformidade ?? "—"}`,
          { size: 8, color: m.conformidade === "NAO_CONFORME" ? "#b42318" : "#101828" },
        );
      }
      doc.moveDown(0.25);

      if (opts.incluirCalculos) {
        write("Memória de cálculo", { size: 10, color: "#101828", underline: true });
        for (const m of meds) {
          write(formatarMemoriaCalculo(m), { size: 8, color: "#475467" });
        }
        doc.moveDown(0.25);
      }
    }

    doc.moveDown(0.5);
    write(`Técnico executor: ${payload.tecnicoNome ?? "—"}`, { size: 9, color: "#101828" });
    write(
      `Responsável técnico: ${payload.responsavelTecnico?.nome ?? "—"}${
        payload.responsavelTecnico?.registro ? ` (CREA ${payload.responsavelTecnico.registro})` : ""
      }`,
      { size: 9, color: "#101828" },
    );
    write(`Aprovação final: ${payload.analisadoPorNome ?? "—"} · ${dataTxt(payload.analisadoEm)}`, {
      size: 9,
      color: "#101828",
    });
    if (opts.incluirAssinaturaDigital) {
      doc.moveDown(0.2);
      write(
        "Identificação eletrônica de autoria. Não constitui assinatura digital certificada (ICP-Brasil).",
        { size: 8, color: "#667085" },
      );
    }

    // Rodapé dentro da margem inferior — y abaixo de (height - margins.bottom)
    // faz o PDFKit abrir página vazia (bug da página 2 em branco).
    const range = doc.bufferedPageRange();
    const footerY = doc.page.height - doc.page.margins.bottom + 16;
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      const bottomAntes = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      doc.fontSize(7).fillColor("#98a2b3");
      doc.text(
        `${payload.instituicao.nome} · Pág. ${i + 1} de ${range.count} · ${payload.procedimento?.nome ?? ""} · ${payload.idCurto ?? payload.numero}${rev}`,
        left,
        footerY,
        { width: contentWidth, align: "center", lineBreak: false },
      );
      doc.page.margins.bottom = bottomAntes;
    }

    doc.end();
  });
}

export type { SeloLaudo };
