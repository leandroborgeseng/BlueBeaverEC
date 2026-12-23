/**
 * Gera PDF sintético ZZTESTE do layout Effort + PNGs via pdftoppm.
 * Uso: pnpm exec tsx scripts/gerar-laudo-pdf-effort-demo.ts [outdir]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { buildCertificadoLaudoPdf } from "../src/laudos/certificado-laudo-pdf";

async function main() {
  const outDir = resolve(process.argv[2] || "/opt/cursor/artifacts");
  mkdirSync(outDir, { recursive: true });

  const pdf = await buildCertificadoLaudoPdf(
    {
      instituicao: {
        nome: "Hospital ZZTESTE Unidade Central",
        cnpj: "00.000.000/0001-91",
        endereco: "Rua ZZTESTE, 100 — Bairro Demo — Cidade ZZ — SP, CEP 00000-000",
        telefone: "(00) 0000-0000",
        website: "https://zzteste.aion.local",
      },
      numero: "202600003",
      revisaoNumero: 0,
      tipo: "CALIBRACAO",
      titulo: "CERTIFICADO DE CALIBRAÇÃO",
      statusDocumento: "FINAL",
      statusAnalise: "APROVADO",
      resultado: "CONFORME",
      dataExecucao: "2026-10-14",
      validadeAte: "2027-10-14",
      analisadoPorNome: "Eng. Responsável ZZTESTE",
      analisadoEm: "2026-10-15",
      tecnicoNome: "Técnico Executor ZZTESTE",
      responsavelTecnico: { nome: "Eng. Responsável ZZTESTE", registro: "ZZ-000000" },
      equipamento: {
        tag: "ZZTESTE-03019",
        nome: "Termômetro infravermelho DET-3018 (G-TECH)",
        fabricante: "G-TECH",
        modelo: "DET-3018",
        patrimonio: "21821",
        nSerie: "80275319027",
        setor: "Hemodiálise / Hospital Rim - 91",
      },
      procedimento: {
        nome: "POP Calibração Termômetro ZZTESTE",
        codigo: "POP-CAL-ZZ",
        versao: 2,
      },
      padroes: [
        {
          nome: "Calibrador de temperatura ZZTESTE CA-01",
          nSerie: "SN-ZZ-001",
          certificadoNumero: "CERT-ZZ-7788",
          dataEmissao: "2026-01-10",
          dataValidade: "2027-01-10",
          rastreabilidade: "RBC/INMETRO ZZ",
        },
      ],
      condicoesAmbientais: [
        { ponto: "TEMPERATURA (ºC)", leitura: "24,200" },
        { ponto: "UMIDADE RELATIVA (UR (%))", leitura: "62,000" },
      ],
      checklist: [
        { item: "Integridade física", ok: true },
        { item: "Ausência de pixels queimados no display", ok: true },
        { item: "Função do botão liga/desliga", ok: true },
        { item: "Função do sensor de temperatura", ok: true },
        { item: "Limpeza", ok: true },
      ],
      medicoes: [
        {
          titulo: "Temperatura 20 °C",
          unidade: "ºC",
          vn: 20,
          leituras: [20.0, 20.01, 19.99],
          media: 20,
          desvioPadrao: 0.01,
          uA: 0.0058,
          uResolucao: 0.0029,
          uPadrao: 0.05,
          uc: 0.0504,
          fatorK: 2,
          uk: 0.1008,
          erro: 0,
          erroRelativoPct: 0,
          limiteMin: 19.5,
          limiteMax: 20.5,
          conformidade: "CONFORME",
          memoria: { n: 3, k: 2, s: 0.01, uEquipamento: 0.0065 },
        },
        {
          titulo: "Temperatura 37 °C",
          unidade: "ºC",
          vn: 37,
          leituras: [36.98, 37.01, 36.99],
          media: 36.993,
          desvioPadrao: 0.015,
          uA: 0.0087,
          uResolucao: 0.0029,
          uPadrao: 0.05,
          uc: 0.0508,
          fatorK: 2,
          uk: 0.1016,
          erro: -0.007,
          erroRelativoPct: -0.019,
          limiteMin: 36.5,
          limiteMax: 37.5,
          conformidade: "CONFORME",
          memoria: { n: 3, k: 2, s: 0.015, uEquipamento: 0.0092 },
        },
      ],
      idCurto: "zztest01",
    },
    { incluirCalculos: true, incluirAssinaturaDigital: true },
  );

  const pdfPath = resolve(outDir, "laudo-pdf-effort-demo.pdf");
  writeFileSync(pdfPath, pdf);
  console.log("PDF:", pdfPath, pdf.length, "bytes");

  const pdfTse = await buildCertificadoLaudoPdf(
    {
      instituicao: {
        nome: "Hospital ZZTESTE Unidade Central",
        cnpj: "00.000.000/0001-91",
        endereco: "Rua ZZTESTE, 100 — Bairro Demo — Cidade ZZ — SP, CEP 00000-000",
        telefone: "(00) 0000-0000",
        website: "https://zzteste.aion.local",
      },
      numero: "202600010",
      tipo: "TSE",
      titulo: "CERTIFICADO DE SEGURANÇA ELÉTRICA",
      statusDocumento: "FINAL",
      statusAnalise: "APROVADO",
      resultado: "CONFORME",
      dataExecucao: "2026-10-14",
      validadeAte: "2027-10-14",
      analisadoPorNome: "Eng. Responsável ZZTESTE",
      analisadoEm: "2026-10-15",
      tecnicoNome: "Técnico Executor ZZTESTE",
      responsavelTecnico: { nome: "Eng. Responsável ZZTESTE", registro: "CREA-ZZ-000000" },
      equipamento: {
        tag: "ZZTESTE-TSE-01",
        nome: "Monitor multiparamétrico ZZTESTE",
        fabricante: "ZZFAB",
        modelo: "MM-100",
        patrimonio: "99001",
        nSerie: "SN-TSE-ZZ-01",
        setor: "UTI ZZTESTE",
      },
      procedimento: { nome: "POP TSE ZZTESTE", codigo: "POP-TSE-ZZ", versao: 1 },
      padroes: [
        {
          nome: "Analisador elétrico ZZTESTE",
          nSerie: "SN-AE-ZZ",
          certificadoNumero: "CERT-TSE-ZZ",
          dataEmissao: "2026-01-10",
          dataValidade: "2027-01-10",
          rastreabilidade: "RBC/INMETRO ZZ",
        },
      ],
      condicoesAmbientais: [
        { ponto: "TEMPERATURA (ºC)", leitura: "23,000" },
        { ponto: "UMIDADE RELATIVA (UR (%))", leitura: "50,000" },
      ],
      checklist: [
        { item: "Integridade física", ok: true },
        { item: "Cabo de alimentação íntegro", ok: true },
      ],
      medicoes: [
        {
          titulo: "Corrente de fuga para terra",
          unidade: "µA",
          vn: 500,
          leituras: [480, 490, 500],
          media: 490,
          desvioPadrao: 10,
          uA: 5.8,
          uResolucao: 1,
          uPadrao: 10,
          uc: 11.6,
          fatorK: 2,
          uk: 23.2,
          erro: -10,
          erroRelativoPct: -2,
          conformidade: "CONFORME",
          memoria: { n: 3, k: 2, s: 10 },
        },
      ],
      idCurto: "zztse01",
    },
    { incluirCalculos: true, incluirAssinaturaDigital: true },
  );
  const tsePath = resolve(outDir, "laudo-pdf-effort-tse-demo.pdf");
  writeFileSync(tsePath, pdfTse);
  console.log("PDF TSE:", tsePath, pdfTse.length, "bytes");

  const pdftoppm =
    process.env.PDFTOPPM ||
    ["/tmp/poppler-env/bin/pdftoppm", "pdftoppm"].find((bin) => {
      const r = spawnSync(bin, ["-v"], { encoding: "utf8" });
      return r.status === 0 || (r.stderr || r.stdout || "").includes("pdftoppm");
    });
  if (!pdftoppm) {
    console.warn("pdftoppm não encontrado — PNGs não gerados");
    return;
  }
  for (const [src, prefix] of [
    [pdfPath, resolve(outDir, "laudo-pdf-effort-pag")],
    [tsePath, resolve(outDir, "laudo-pdf-effort-tse-pag")],
  ] as const) {
    const r = spawnSync(pdftoppm, ["-png", "-r", "150", src, prefix], { encoding: "utf8" });
    if (r.status !== 0) {
      console.error(r.stderr || r.stdout);
      process.exit(r.status ?? 1);
    }
    console.log("PNGs gerados com prefixo", prefix);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
