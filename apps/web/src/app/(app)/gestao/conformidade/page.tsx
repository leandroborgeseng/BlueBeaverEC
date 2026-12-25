"use client";

import { FormEvent, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { FormDialog } from "@/components/ui/FormDialog";
import { TelaWs } from "@/components/ws/tela";
import { BbSegmented } from "@/components/ws/BbSegmented";
import { StatusPill } from "@/components/ws/StatusPill";
import {
  Btn,
  FieldLabel,
  PageHeader,
  Panel,
  fieldStyle,
} from "@/components/ui/aion-ui";

interface Req {
  id: string;
  codigo: string;
  norma: string;
  texto: string;
  categoria: string;
  status?: string;
  evidencia?: { descricao?: string | null } | null;
}

export default function ConformidadePage() {
  const [itens, setItens] = useState<Req[]>([]);
  const [tab, setTab] = useState<"conf" | "req" | "pop">("conf");
  const [pops, setPops] = useState<Array<{ id: string; codigo: string; titulo: string; versao: string }>>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [evidDraft, setEvidDraft] = useState<{
    requisitoId: string;
    descricao: string;
    status: string;
  } | null>(null);

  async function load() {
    const [c, p] = await Promise.all([
      api<Req[]>("/estrategico/conformidade"),
      api<Array<{ id: string; codigo: string; titulo: string; versao: string }>>("/estrategico/pops"),
    ]);
    setItens(c);
    setPops(p);
  }

  useEffect(() => {
    void load().catch((e) => setMsg(e.message));
  }, []);

  async function evidenciar(requisitoId: string) {
    setEvidDraft({ requisitoId, descricao: "", status: "CONFORME" });
  }

  async function createPop(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await api("/estrategico/pops", {
      method: "POST",
      body: JSON.stringify({
        codigo: String(fd.get("codigo")),
        titulo: String(fd.get("titulo")),
        procedimentoLaudoId: String(fd.get("procedimentoLaudoId") || "") || undefined,
      }),
    });
    e.currentTarget.reset();
    setMsg("POP criado (vínculo 1:1 com procedimento, se informado)");
    await load();
  }

  return (
    <TelaWs titulo="Conformidade e POPs" onAtualizar={() => void load().catch(() => undefined)}>

    <div>
      <PageHeader title="Conformidade e POPs" subtitle="Catálogo de requisitos pré-cadastrado · evidências · biblioteca de POPs" />
      {msg && <div style={{ marginBottom: 10, fontSize: 13, fontWeight: 600 }}>{msg}</div>}
      <div style={{ marginBottom: 14 }}>
        <BbSegmented
          aria-label="Visão de conformidade"
          items={[
            { id: "conf", label: "Central" },
            { id: "req", label: "Catálogo" },
            { id: "pop", label: "POPs" },
          ]}
          value={tab}
          onChange={(id) => setTab(id as "conf" | "req" | "pop")}
        />
      </div>

      {tab !== "pop" && (
        <div style={{ display: "grid", gap: 10 }}>
          {itens.map((r) => (
            <Panel key={r.id} title={`${r.codigo} · ${r.norma}`} action={tab === "conf" ? <Btn variant="secondary" onClick={() => void evidenciar(r.id)}>Evidenciar</Btn> : undefined}>
              <div style={{ fontSize: 13, marginBottom: 8 }}>{r.texto}</div>
              <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12, color: "oklch(0.5 0.02 250)" }}>
                {r.categoria}
                <StatusPill value={r.status ?? "SEM_EVIDENCIA"} />
              </div>
            </Panel>
          ))}
        </div>
      )}

      {tab === "pop" && (
        <Panel title="Biblioteca de POPs">
          <form onSubmit={(e) => void createPop(e)} style={{ display: "grid", gridTemplateColumns: "1fr 2fr 1fr auto", gap: 10, alignItems: "end", marginBottom: 14 }}>
            <div>
              <FieldLabel>Código</FieldLabel>
              <input name="codigo" placeholder="Código" required style={fieldStyle} />
            </div>
            <div>
              <FieldLabel>Título</FieldLabel>
              <input name="titulo" aria-label="Título" placeholder="Ex.: Controle de padrões" required style={fieldStyle} />
            </div>
            <div>
              <FieldLabel>Procedimento</FieldLabel>
              <input name="procedimentoLaudoId" placeholder="ID (opcional)" style={fieldStyle} />
            </div>
            <Btn type="submit">Novo POP</Btn>
          </form>
          {pops.map((p) => (
            <div key={p.id} style={{ padding: "10px 0", borderBottom: "1px solid oklch(0.94 0.005 255)", fontSize: 13 }}>
              <strong>{p.codigo}</strong> · {p.titulo} · v{p.versao}
            </div>
          ))}
          <div style={{ marginTop: 12 }}>
            <a href="/biblioteca-pops" style={{ fontSize: 13, fontWeight: 600 }}>
              Abrir biblioteca completa com PDFs →
            </a>
          </div>
        </Panel>
      )}

      <FormDialog
        open={Boolean(evidDraft)}
        title="Registrar evidência"
        confirmLabel="Salvar"
        onCancel={() => setEvidDraft(null)}
        onConfirm={async () => {
          if (!evidDraft?.descricao.trim()) return;
          await api("/estrategico/evidencias", {
            method: "POST",
            body: JSON.stringify({
              requisitoId: evidDraft.requisitoId,
              tipo: "documento",
              descricao: evidDraft.descricao.trim(),
              status: evidDraft.status,
            }),
          });
          setEvidDraft(null);
          await load();
        }}
      >
        {evidDraft && (
          <>
            <div>
              <FieldLabel htmlFor="evid-desc">Descrição</FieldLabel>
              <input
                id="evid-desc"
                value={evidDraft.descricao}
                onChange={(e) => setEvidDraft({ ...evidDraft, descricao: e.target.value })}
                style={fieldStyle}
              />
            </div>
            <div>
              <FieldLabel htmlFor="evid-status">Status</FieldLabel>
              <select aria-label="Status"
                id="evid-status"
                value={evidDraft.status}
                onChange={(e) => setEvidDraft({ ...evidDraft, status: e.target.value })}
                style={fieldStyle}
              >
                <option value="CONFORME">CONFORME</option>
                <option value="PARCIAL">PARCIAL</option>
                <option value="NAO_CONFORME">NAO_CONFORME</option>
              </select>
            </div>
          </>
        )}
      </FormDialog>
    </div>
    </TelaWs>
  );
}
