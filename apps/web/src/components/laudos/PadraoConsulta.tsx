"use client";

export type PontoGrade = {
  id: string;
  grandeza?: string | null;
  unidade: string;
  valorNominal?: number | null;
  valorConvencional?: number | null;
  indicacao?: number | null;
  correcao?: number | null;
  incertezaExpandida: number;
  fatorK?: number | null;
};

export type CertificadoGrade = {
  numero: string;
  dataEmissao?: string | null;
  dataValidade?: string | null;
  laboratorioEmissor?: string | null;
  rastreabilidade?: string | null;
  fatorAbrangencia?: number | null;
  pontos: PontoGrade[];
};

export type PadraoGrade = {
  nome: string;
  nSerie: string;
  fabricante?: string | null;
  modelo?: string | null;
  tipoAnalisador?: string | null;
  certificado: CertificadoGrade | null;
};

export function PadraoConsulta({ padrao }: { padrao: PadraoGrade }) {
  const c = padrao.certificado;
  return (
    <div className="bb-screen" data-testid="padrao-consulta">
      <h2 style={{ margin: "8px 12px", fontSize: 18 }}>
        {padrao.nome} <span style={{ fontWeight: 500 }}>NS {padrao.nSerie}</span>
      </h2>
      <dl style={{ display: "grid", gridTemplateColumns: "160px 1fr", gap: "4px 12px", margin: "0 12px 12px", fontSize: 14 }}>
        <dt>Fabricante</dt>
        <dd style={{ margin: 0 }}>{padrao.fabricante || "—"}</dd>
        <dt>Modelo</dt>
        <dd style={{ margin: 0 }}>{padrao.modelo || "—"}</dd>
        <dt>Tipo de analisador</dt>
        <dd style={{ margin: 0 }}>{padrao.tipoAnalisador || "—"}</dd>
        <dt>Certificado</dt>
        <dd style={{ margin: 0 }}>{c?.numero || "—"}</dd>
        <dt>Emissor</dt>
        <dd style={{ margin: 0 }}>{c?.laboratorioEmissor || "—"}</dd>
        <dt>Rastreabilidade</dt>
        <dd style={{ margin: 0 }}>{c?.rastreabilidade || "—"}</dd>
        <dt>Emissão</dt>
        <dd style={{ margin: 0 }}>{c?.dataEmissao || "—"}</dd>
        <dt>Validade</dt>
        <dd style={{ margin: 0 }}>{c?.dataValidade || "—"}</dd>
      </dl>
      <table className="bb-grid-log" style={{ width: "100%", borderCollapse: "collapse" }}>
        <caption style={{ textAlign: "left", fontWeight: 700, padding: "8px 12px" }}>Pontos do certificado</caption>
        <thead>
          <tr>
            <th>Grandeza</th>
            <th>Nominal</th>
            <th>Convencional</th>
            <th>Indicação</th>
            <th>Correção</th>
            <th>U</th>
            <th>k</th>
            <th>Unidade</th>
          </tr>
        </thead>
        <tbody>
          {!c || c.pontos.length === 0 ? (
            <tr>
              <td colSpan={8}>Certificado sem pontos metrológicos.</td>
            </tr>
          ) : (
            c.pontos.map((p) => (
              <tr key={p.id}>
                <td>{p.grandeza || "—"}</td>
                <td>{p.valorNominal ?? "—"}</td>
                <td>{p.valorConvencional ?? "—"}</td>
                <td>{p.indicacao ?? "—"}</td>
                <td>{p.correcao ?? "—"}</td>
                <td>{p.incertezaExpandida}</td>
                <td>{p.fatorK ?? c.fatorAbrangencia ?? "—"}</td>
                <td>{p.unidade}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
