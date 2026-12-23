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
  medicoes?: Array<{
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
  }>;
  idCurto?: string;
};

function fmt(n: number | null | undefined, casas = 3): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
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

export function buildCertificadoLaudoPdf(
  payload: CertificadoLaudoPdfPayload,
  opts: CertificadoLaudoPdfOpts = {},
): Promise<Buffer> {
  const selo = seloLaudo(payload);
  const texto = textoSelo(selo);
  const rev = payload.revisaoNumero && payload.revisaoNumero > 0 ? ` · Rev. ${payload.revisaoNumero}` : "";

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 40, bufferPages: true });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c as Buffer));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const titulo = payload.titulo?.trim() || "CERTIFICADO DE CALIBRAÇÃO";
    doc.fontSize(11).fillColor("#101828").text(payload.instituicao.nome, { continued: false });
    doc.fontSize(9).fillColor("#667085").text(payload.instituicao.cnpj ? `CNPJ ${payload.instituicao.cnpj}` : "");
    doc.moveDown(0.4);
    doc.fontSize(14).fillColor("#101828").text(titulo, { align: "center" });
    doc.fontSize(11).text(`Nº ${payload.numero}${rev}`, { align: "center" });
    doc.moveDown(0.3);

    // Selo
    doc.save();
    doc.rotate(-18, { origin: [480, 90] });
    doc.fontSize(16).fillColor(corSelo(selo)).text(texto, 400, 70, { width: 160, align: "center" });
    doc.restore();
    doc.fillColor("#101828");

    if (selo === "RASCUNHO") {
      doc.save();
      doc.opacity(0.12);
      doc.fontSize(64).fillColor("#667085").text("RASCUNHO", 80, 320, { align: "center", width: 430 });
      doc.restore();
      doc.opacity(1);
    }

    doc.moveDown(0.6);
    doc.fontSize(10).fillColor("#101828").text("Cliente", { underline: true });
    doc.fontSize(9).fillColor("#344054")
      .text(`Nome: ${payload.instituicao.nome}`)
      .text(`CNPJ: ${payload.instituicao.cnpj ?? "—"}`)
      .text(`Endereço: ${payload.instituicao.endereco ?? "—"}`);
    doc.moveDown(0.4);

    doc.fontSize(10).fillColor("#101828").text("Equipamento", { underline: true });
    const eq = payload.equipamento;
    doc.fontSize(9).fillColor("#344054")
      .text(`Descrição: ${eq.nome}`)
      .text(`Marca: ${eq.fabricante ?? "—"}  ·  Modelo: ${eq.modelo ?? "—"}`)
      .text(`Série: ${eq.nSerie ?? "—"}  ·  Patrimônio: ${eq.patrimonio ?? "—"}  ·  TAG: ${eq.tag}`)
      .text(`Localização: ${eq.setor ?? "—"}`)
      .text(
        `Procedimento: ${payload.procedimento?.codigo ?? payload.procedimento?.nome ?? "—"}${
          payload.procedimento?.versao != null ? ` v${payload.procedimento.versao}` : ""
        }`,
      );
    doc.moveDown(0.4);

    if (!payload.ocultarPadroes) {
      doc.fontSize(10).fillColor("#101828").text("Padrões Utilizados", { underline: true });
      doc.fontSize(8).fillColor("#344054");
      for (const p of payload.padroes ?? []) {
        doc.text(
          `${p.nome} · NS ${p.nSerie ?? "—"} · Cert. ${p.certificadoNumero ?? "—"} · Em. ${dataTxt(p.dataEmissao)} · Val. ${dataTxt(p.dataValidade)}${
            p.rastreabilidade ? ` · ${p.rastreabilidade}` : ""
          }`,
        );
      }
      if (!(payload.padroes ?? []).length) doc.text("—");
      doc.moveDown(0.4);
    }

    if (selo === "APROVADO" && payload.fraseLiberacao !== false) {
      doc.fontSize(9).fillColor("#101828").text(
        "Conclusão: o equipamento encontra-se conforme os critérios do procedimento e liberado para uso.",
      );
      doc.moveDown(0.3);
    }

    doc.fontSize(9).fillColor("#344054")
      .text(`Data de execução: ${dataTxt(payload.dataExecucao)}`)
      .text(`Validade: ${dataTxt(payload.validadeAte)}`);
    if (payload.analisadoPorNome) {
      doc.text(`Análise: ${payload.analisadoPorNome} em ${dataTxt(payload.analisadoEm)}`);
    }
    doc.moveDown(0.5);

    if (payload.condicoesAmbientais?.length) {
      doc.fontSize(10).fillColor("#101828").text("Condições Ambientais", { underline: true });
      doc.fontSize(8).fillColor("#344054");
      for (const c of payload.condicoesAmbientais) doc.text(`${c.ponto}: ${c.leitura}`);
      doc.moveDown(0.3);
    }

    const meds = payload.medicoes ?? [];
    if (meds.length) {
      doc.fontSize(10).fillColor("#101828").text("Leituras / Calibração", { underline: true });
      doc.fontSize(8).fillColor("#344054");
      for (const m of meds) {
        const leit = (m.leituras ?? []).map((x) => fmt(x)).join("; ");
        doc.text(
          `${m.titulo ?? "Ponto"} · VN ${fmt(m.vn)} ${m.unidade ?? ""} · L: ${leit || "—"} · Média ${fmt(m.media)} · s ${fmt(m.desvioPadrao)} · k ${fmt(m.fatorK, 2)} · Uk ${fmt(m.uk)}`,
        );
      }
      doc.moveDown(0.3);

      doc.fontSize(10).fillColor("#101828").text("Resultados", { underline: true });
      doc.fontSize(8).fillColor("#344054");
      for (const m of meds) {
        const uEq = Math.sqrt((m.uA ?? 0) ** 2 + (m.uResolucao ?? 0) ** 2);
        doc.text(
          `${m.titulo ?? "Ponto"} · Uequip ${fmt(uEq)} · Ucal ${fmt(m.uPadrao)} · Uc ${fmt(m.uc)} · k ${fmt(m.fatorK, 2)} · Uk ${fmt(m.uk)} · Erro ${fmt(m.erro)} (${fmt(m.erroRelativoPct, 2)} %)`,
        );
      }
      doc.moveDown(0.3);

      doc.fontSize(10).fillColor("#101828").text("Análise de Conformidade", { underline: true });
      doc.fontSize(8).fillColor("#344054");
      for (const m of meds) {
        const media = m.mediaCorrigida ?? m.media;
        const uk = m.uk ?? 0;
        const lo = media != null ? media - uk : null;
        const hi = media != null ? media + uk : null;
        doc.fillColor(m.conformidade === "NAO_CONFORME" ? "#b42318" : "#101828");
        doc.text(
          `VN ${fmt(m.vn)} · Média ${fmt(media)} · Uk ${fmt(m.uk)} · [${fmt(lo)}; ${fmt(hi)}] · Min ${fmt(m.limiteMin)} · Max ${fmt(m.limiteMax)} · ${m.conformidade ?? "—"}`,
        );
      }
      doc.fillColor("#101828");
      doc.moveDown(0.3);

      if (opts.incluirCalculos) {
        doc.fontSize(10).fillColor("#101828").text("Memória de cálculo", { underline: true });
        doc.fontSize(7).fillColor("#475467");
        for (const m of meds) {
          if (!m.memoria) continue;
          const mem = m.memoria as Record<string, unknown>;
          const partes: string[] = [];
          if (mem.uA != null) partes.push(`uA ${fmt(Number(mem.uA))}`);
          if (m.uPadrao != null) partes.push(`uPadrao ${fmt(m.uPadrao)}`);
          if (m.uResolucao != null) partes.push(`uRes ${fmt(m.uResolucao)}`);
          if (m.uc != null) partes.push(`uc ${fmt(m.uc)}`);
          if (m.fatorK != null) partes.push(`k ${fmt(m.fatorK, 2)}`);
          if (m.uk != null) partes.push(`Uk ${fmt(m.uk)}`);
          if (mem.zonaIncerteza) partes.push("zona de incerteza = NÃO CONFORME");
          const avisos = Array.isArray(mem.avisos) ? (mem.avisos as string[]).filter(Boolean) : [];
          doc.text(`${m.titulo ?? "Ponto"}: ${partes.join(" · ") || "—"}${avisos.length ? ` · ${avisos.join("; ")}` : ""}`);
        }
        doc.moveDown(0.3);
      }
    }

    doc.moveDown(0.6);
    doc.fontSize(9).fillColor("#101828");
    doc.text(`Técnico executor: ${payload.tecnicoNome ?? "—"}`);
    doc.text(
      `Responsável técnico: ${payload.responsavelTecnico?.nome ?? "—"}${
        payload.responsavelTecnico?.registro ? ` (CREA ${payload.responsavelTecnico.registro})` : ""
      }`,
    );
    doc.text(`Aprovação final: ${payload.analisadoPorNome ?? "—"} · ${dataTxt(payload.analisadoEm)}`);
    if (opts.incluirAssinaturaDigital) {
      doc.moveDown(0.2);
      doc.fontSize(8).fillColor("#667085").text(
        "Identificação eletrônica de autoria. Não constitui assinatura digital certificada (ICP-Brasil).",
      );
    }

    const pages = doc.bufferedPageRange();
    for (let i = 0; i < pages.count; i++) {
      doc.switchToPage(i);
      doc.fontSize(7).fillColor("#98a2b3").text(
        `${payload.instituicao.nome} · Pág. ${i + 1} de ${pages.count} · ${payload.procedimento?.nome ?? ""} · ${payload.idCurto ?? payload.numero}${rev}`,
        40,
        doc.page.height - 30,
        { width: doc.page.width - 80, align: "center" },
      );
    }

    doc.end();
  });
}

// referência tipada para consumidores
export type { SeloLaudo };
