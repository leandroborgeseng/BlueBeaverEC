"use client";

export type VersaoArvore = {
  id: string;
  versao: number;
  status: string;
  rotulo: string;
};

export type NoProcedimento = {
  id: string;
  codigo: string | null;
  nome: string;
  ativo: boolean;
  versoes: VersaoArvore[];
  filhos: NoProcedimento[];
};

export function ArvoreProcedimentos({
  nos,
  selecionado,
  onSelect,
}: {
  nos: NoProcedimento[];
  selecionado: string | null;
  onSelect: (id: string) => void;
}) {
  if (!nos.length) {
    return <p style={{ padding: 16, color: "var(--bb-text-muted, #666)" }}>Nenhum procedimento neste filtro.</p>;
  }
  return (
    <ul className="bb-arvore" style={{ listStyle: "none", margin: 0, padding: 8 }}>
      {nos.map((n) => (
        <No key={n.id} no={n} selecionado={selecionado} onSelect={onSelect} nivel={0} />
      ))}
    </ul>
  );
}

function No({
  no,
  selecionado,
  onSelect,
  nivel,
}: {
  no: NoProcedimento;
  selecionado: string | null;
  onSelect: (id: string) => void;
  nivel: number;
}) {
  return (
    <li>
      <button
        type="button"
        id={`proc-row-${no.id}`}
        onClick={() => onSelect(no.id)}
        aria-current={selecionado === no.id ? "true" : undefined}
        style={{
          display: "block",
          width: "100%",
          textAlign: "left",
          border: 0,
          background: selecionado === no.id ? "var(--bb-sel, #fff3e6)" : "transparent",
          padding: "6px 8px",
          paddingLeft: 8 + nivel * 16,
          fontWeight: 650,
          cursor: "pointer",
        }}
      >
        {no.codigo ? `${no.codigo} — ` : ""}
        {no.nome}
        {!no.ativo ? " · inativo" : ""}
      </button>
      {no.versoes.length > 0 && (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {no.versoes.map((v) => (
            <li key={v.id} style={{ paddingLeft: 24 + nivel * 16, fontFamily: "ui-monospace, monospace", fontSize: 13, paddingBottom: 2 }}>
              {v.rotulo}
            </li>
          ))}
        </ul>
      )}
      {no.filhos.length > 0 && (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {no.filhos.map((f) => (
            <No key={f.id} no={f} selecionado={selecionado} onSelect={onSelect} nivel={nivel + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}

export function acharProcedimento(nos: NoProcedimento[], id: string): NoProcedimento | null {
  for (const n of nos) {
    if (n.id === id) return n;
    const f = acharProcedimento(n.filhos, id);
    if (f) return f;
  }
  return null;
}
