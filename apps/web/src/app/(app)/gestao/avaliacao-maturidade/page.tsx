"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { TelaWs } from "@/components/ws/tela";
import {
  FieldLabel,
  PageHeader,
  Surface,
  fieldStyle,
} from "@/components/ui/aion-ui";
import { BbDialog } from "@/components/ws/BbDialog";

interface Dom {
  id: string;
  codigo: string;
  nome: string;
  peso: number;
  avaliacao: { nivel: number; planoAcao?: string | null } | null;
}

export default function MaturidadePage() {
  const [dominios, setDominios] = useState<Dom[]>([]);
  const [sel, setSel] = useState<Dom | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [erroDlg, setErroDlg] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  async function load() {
    setDominios(await api<Dom[]>("/estrategico/maturidade/dominios"));
  }

  useEffect(() => {
    void load().catch((e) => setMsg(e.message));
  }, []);

  async function salvar() {
    if (!sel || !formRef.current) return;
    if (!formRef.current.reportValidity()) return;
    const fd = new FormData(formRef.current);
    setBusy(true);
    setErroDlg(null);
    try {
      await api(`/estrategico/maturidade/dominios/${sel.id}`, {
        method: "PUT",
        body: JSON.stringify({
          nivel: Number(fd.get("nivel")),
          planoAcao: String(fd.get("planoAcao") || "") || undefined,
          gaps: String(fd.get("gaps") || "")
            .split("\n")
            .filter(Boolean)
            .map((g) => ({ label: g, atendido: false })),
        }),
      });
      setMsg("Avaliação salva — índice recalculado automaticamente");
      setSel(null);
      await load();
    } catch (e) {
      setErroDlg(e instanceof Error ? e.message : "Erro ao salvar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <TelaWs titulo="Avaliação de Maturidade" onAtualizar={() => void load().catch(() => undefined)}>

    <div>
      <PageHeader title="Avaliação de Maturidade" subtitle="Domínios com nível 1–5 · gaps e plano de ação" />
      {msg && <div style={{ marginBottom: 12, fontSize: 13, fontWeight: 600 }}>{msg}</div>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 10 }}>
        {dominios.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => {
              setErroDlg(null);
              setSel(d);
            }}
            style={{ textAlign: "left", background: "none", border: "none", padding: 0, cursor: "pointer" }}
          >
            <Surface>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{d.nome}</div>
              <div style={{ fontSize: 12, color: "oklch(0.5 0.02 250)", marginTop: 4 }}>
                {d.avaliacao ? `Nível ${d.avaliacao.nivel}` : "Não avaliado"} · peso {d.peso}
              </div>
            </Surface>
          </button>
        ))}
      </div>

      <BbDialog
        open={Boolean(sel)}
        title={sel?.nome ?? "Avaliação"}
        onClose={() => setSel(null)}
        confirmLabel="Salvar"
        onConfirm={() => void salvar()}
        busy={busy}
        erro={erroDlg}
      >
        {sel && (
          <form ref={formRef} onSubmit={(e) => e.preventDefault()} style={{ display: "grid", gap: 10 }}>
            <div>
              <FieldLabel>Nível (1–5)</FieldLabel>
              <input
                name="nivel"
                type="number"
                min={1}
                max={5}
                defaultValue={sel.avaliacao?.nivel ?? 3}
                required
                style={fieldStyle}
              />
            </div>
            <div>
              <FieldLabel>Gaps (um por linha)</FieldLabel>
              <textarea name="gaps" rows={3} style={fieldStyle} placeholder={"Lacuna 1\nLacuna 2"} />
            </div>
            <div>
              <FieldLabel>Plano de ação</FieldLabel>
              <textarea
                name="planoAcao"
                rows={2}
                defaultValue={sel.avaliacao?.planoAcao ?? ""}
                style={fieldStyle}
              />
            </div>
          </form>
        )}
      </BbDialog>
    </div>
    </TelaWs>
  );
}
