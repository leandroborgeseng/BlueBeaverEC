"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useWorkspaceStore } from "@/store/windows";
import { labelResponsavel, useSession } from "@/lib/session";
import { Btn, Err, FieldLabel, fieldStyle } from "@/components/ui/aion-ui";
import { EquipLookup } from "@/components/ws/EquipLookup";
import { TBtn, TelaWs } from "@/components/ws/tela";

interface Colaborador {
  id: string;
  nome: string;
  funcao?: string | null;
  cargo?: string | null;
}

interface EstoqueItem {
  codigo: string;
  descricao: string;
  disponivel: number;
}

export default function NovaOsPage() {
  const router = useRouter();
  const eu = useSession();
  const [cols, setCols] = useState<Colaborador[]>([]);
  const [pecas, setPecas] = useState<EstoqueItem[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [tagInvalida, setTagInvalida] = useState(false);
  const [pecaCodigo, setPecaCodigo] = useState("");
  const [pecaQtd, setPecaQtd] = useState(1);
  const [busy, setBusy] = useState(false);
  const [tagInicial, setTagInicial] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const ERRO_ID = "os-nova-erro";
  const TAG_ID = "os-nova-tag";

  function focarTag() {
    requestAnimationFrame(() => document.getElementById(TAG_ID)?.focus());
  }

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tag");
    if (t) {
      setTagInicial(t);
      void onTagBlur(t);
    }
  }, []);

  useEffect(() => {
    const onSave = (ev: Event) => {
      const id = (ev as CustomEvent<{ id?: string }>).detail?.id;
      const st = useWorkspaceStore.getState();
      const win = st.windows.find((w) => w.id === id);
      const tab = st.tabs.find((t) => t.id === id);
      const noJanela = Boolean(formRef.current?.closest(".bb-win"));
      if (win?.key === "os:novo" && noJanela) formRef.current?.requestSubmit();
      if (tab?.key === "/os/nova" && !noJanela) formRef.current?.requestSubmit();
    };
    window.addEventListener("bb-ws-save", onSave);
    return () => window.removeEventListener("bb-ws-save", onSave);
  }, []);

  function recarregar() {
    void Promise.all([
      api<Colaborador[]>("/os/responsaveis"),
      api<{ items: EstoqueItem[] }>("/estoque/itens?pageSize=100"),
    ]).then(([c, e]) => {
      setCols(c);
      setPecas(e.items);
    });
  }

  useEffect(() => {
    recarregar();
  }, []);

  async function onTagBlur(tag: string) {
    if (!tag.trim()) return;
    try {
      const ativas = await api<Array<{ numero: number }>>(
        `/os/equipamento/${encodeURIComponent(tag.trim())}/ativas`,
      );
      setAviso(
        ativas.length
          ? `Já existe OS #${ativas.map((a) => a.numero).join(", ")} em aberto para este equipamento`
          : null,
      );
    } catch {
      setAviso(null);
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setErro(null);
    setTagInvalida(false);
    const form = e.currentTarget;
    const tag = tagInicial.trim();
    if (!tag) {
      setErro("Informe a TAG do equipamento.");
      setTagInvalida(true);
      focarTag();
      return;
    }
    setBusy(true);
    const fd = new FormData(form);
    const body: Record<string, unknown> = {
      equipamentoTag: tag,
      tipo: String(fd.get("tipo")),
      prioridade: String(fd.get("prioridade")),
      oficina: String(fd.get("oficina") || "") || undefined,
      observacaoRequisicao: String(fd.get("observacaoRequisicao") || "") || undefined,
      pendencia: String(fd.get("pendencia") || "") || undefined,
      responsavelId: String(fd.get("responsavelId") || "") || undefined,
    };
    if (pecaCodigo) {
      body.pecas = [{ itemCodigo: pecaCodigo, qtd: pecaQtd }];
    }
    try {
      const res = await api<{
        codigo: string;
        avisoDuplicidade?: string | null;
        alertaCriticoUrgente?: string | null;
      }>("/os", { method: "POST", body: JSON.stringify(body) });
      const notes = [res.avisoDuplicidade, res.alertaCriticoUrgente].filter(Boolean).join(" · ");
      window.alert(`${res.codigo} criada${notes ? `\n${notes}` : ""}`);
      router.push("/os");
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível abrir a OS. Tente de novo.");
      setTagInvalida(true);
      setBusy(false);
      focarTag();
    }
  }

  return (
    <TelaWs
      titulo="Nova OS"
      onAtualizar={recarregar}
      acoes={<TBtn onClick={() => router.push("/os/rapida")}>OS rápida</TBtn>}
    >
      <div className="bb-form-page">
        <h1 className="bb-screen-title">Nova OS</h1>
        <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--bb-text-muted)" }}>
          Duplicidade não bloqueia · peça reserva estoque até fechar/cancelar
        </p>
        <form ref={formRef} noValidate onSubmit={(e) => void onSubmit(e)} className="bb-form-grid">
          <div className="bb-field-stack bb-span-6">
            <FieldLabel required>TAG do equipamento</FieldLabel>
            <EquipLookup
              codeId={TAG_ID}
              codigo={tagInicial}
              required
              ariaInvalid={tagInvalida}
              ariaDescribedBy={tagInvalida && erro ? ERRO_ID : undefined}
              onCodigo={(codigo, item) => {
                setTagInicial(codigo);
                setTagInvalida(false);
                setErro(null);
                if (item) void onTagBlur(item.codigo);
              }}
            />
          </div>
          <div className="bb-field-stack bb-span-3">
            <FieldLabel htmlFor="os-tipo">Tipo</FieldLabel>
            <select id="os-tipo" name="tipo" aria-label="Tipo" defaultValue="CORRETIVA" className="bb-field" style={fieldStyle}>
              <option value="CORRETIVA">Corretiva</option>
              <option value="PREVENTIVA">Preventiva</option>
              <option value="CALIBRACAO">Calibração</option>
              <option value="TSE">TSE</option>
              <option value="QUALIFICACAO">Qualificação</option>
            </select>
          </div>
          <div className="bb-field-stack bb-span-3">
            <FieldLabel htmlFor="os-prio">Prioridade</FieldLabel>
            <select id="os-prio" name="prioridade" aria-label="Prioridade" defaultValue="MEDIA" className="bb-field" style={fieldStyle}>
              <option value="BAIXA">Baixa</option>
              <option value="MEDIA">Média</option>
              <option value="ALTA">Alta</option>
              <option value="URGENTE">Urgente</option>
            </select>
          </div>
          <div className="bb-field-stack bb-span-4">
            <FieldLabel htmlFor="os-resp">Responsável</FieldLabel>
            <select id="os-resp" name="responsavelId" aria-label="Responsável" defaultValue="" className="bb-field" style={fieldStyle}>
              <option value="">Sem responsável (Não Atribuída)</option>
              {cols.map((c) => (
                <option key={c.id} value={c.id}>
                  {labelResponsavel(c)}
                </option>
              ))}
            </select>
          </div>
          <div className="bb-field-stack bb-span-4">
            <FieldLabel htmlFor="os-oficina">Setor</FieldLabel>
            <input id="os-oficina" name="oficina" aria-label="Setor" placeholder="Ex.: Oficina Central" className="bb-field" style={fieldStyle} />
          </div>
          <div className="bb-field-stack bb-span-4">
            <FieldLabel htmlFor="os-solicitante">Solicitante</FieldLabel>
            <input id="os-solicitante" aria-label="Solicitante" value={eu?.nome ?? ""} readOnly className="bb-field" style={fieldStyle} />
          </div>
          {aviso && (
            <div className="bb-span-12" style={{ background: "var(--bb-warning-bg)", color: "var(--bb-warning-text)", borderRadius: 4, padding: 8, fontSize: 13 }}>
              {aviso}
            </div>
          )}
          <div className="bb-field-stack bb-span-12">
            <FieldLabel htmlFor="os-ocorrencia">Ocorrência</FieldLabel>
            <textarea id="os-ocorrencia" name="observacaoRequisicao" aria-label="Ocorrência" placeholder="Descreva o problema relatado" rows={3} className="bb-field" style={fieldStyle} />
          </div>
          <div className="bb-field-stack bb-span-6">
            <FieldLabel htmlFor="os-pendencia">Pendência</FieldLabel>
            <input id="os-pendencia" name="pendencia" aria-label="Pendência" placeholder="O que falta para concluir" className="bb-field" style={fieldStyle} />
          </div>
          <div className="bb-field-stack bb-span-4">
            <FieldLabel htmlFor="os-peca">Peça</FieldLabel>
            <select id="os-peca" aria-label="Peça" value={pecaCodigo} onChange={(e) => setPecaCodigo(e.target.value)} className="bb-field" style={fieldStyle}>
              <option value="">Nenhuma</option>
              {pecas.map((p) => (
                <option key={p.codigo} value={p.codigo}>
                  {p.codigo} — {p.descricao} (disp. {p.disponivel})
                </option>
              ))}
            </select>
          </div>
          <div className="bb-field-stack bb-span-2">
            <FieldLabel htmlFor="os-qtd">Quantidade</FieldLabel>
            <input id="os-qtd" aria-label="Quantidade" type="number" min={0.01} step={0.01} value={pecaQtd} onChange={(e) => setPecaQtd(Number(e.target.value))} className="bb-field" style={fieldStyle} />
          </div>
          {erro && (
            <div className="bb-span-12">
              <Err id={ERRO_ID}>{erro}</Err>
            </div>
          )}
          <div className="bb-form-actions">
            <Btn type="submit" disabled={busy}>
              {busy ? "Aguarde — já estamos abrindo…" : "Abrir OS"}
            </Btn>
          </div>
        </form>
      </div>
    </TelaWs>
  );
}
