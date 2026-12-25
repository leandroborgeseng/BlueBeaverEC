"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { labelResponsavel } from "@/lib/session";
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
}

export default function OsRapidaPage() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [cols, setCols] = useState<Colaborador[]>([]);
  const [pecas, setPecas] = useState<EstoqueItem[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tag, setTag] = useState("");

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
          ? `Já existe OS #${ativas.map((a) => a.numero).join(", ")} em aberto`
          : null,
      );
    } catch {
      setAviso(null);
    }
  }

  async function submit(fechar: boolean) {
    const form = formRef.current;
    if (!form || busy) return;
    setErro(null);
    setBusy(true);
    const fd = new FormData(form);
    const pecaCodigo = String(fd.get("pecaCodigo") || "");
    const body: Record<string, unknown> = {
      equipamentoTag: String(fd.get("equipamentoTag")),
      tipo: String(fd.get("tipo")),
      prioridade: String(fd.get("prioridade")),
      oficina: String(fd.get("oficina") || "") || undefined,
      observacaoRequisicao: String(fd.get("ocorrencia") || "") || undefined,
      responsavelId: String(fd.get("responsavelId") || "") || undefined,
      servicoExecutado: String(fd.get("servicoExecutado") || "") || undefined,
      resultadoAtendimento: String(fd.get("resultadoAtendimento") || "") || undefined,
      condicaoFinal: String(fd.get("condicaoFinal") || "") || undefined,
      deslocamentoKm: Number(fd.get("deslocamentoKm") || 0) || undefined,
      fechar,
    };
    const horas = Number(fd.get("horas") || 0);
    if (horas > 0) {
      body.maoDeObra = {
        descricao: String(fd.get("maoDeObraDesc") || "Mão de obra"),
        horas,
      };
    }
    if (pecaCodigo) {
      body.pecas = [{ itemCodigo: pecaCodigo, qtd: Number(fd.get("pecaQtd") || 1) }];
    }
    try {
      const res = await api<{ codigo: string; fechada?: boolean }>("/os/rapida", {
        method: "POST",
        body: JSON.stringify(body),
      });
      window.alert(`${res.codigo} ${res.fechada ? "criada e fechada" : "criada (aberta)"}`);
      router.push("/os");
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível gravar. Tente de novo — o duplo clique não abre duas OS.");
      setBusy(false);
    }
  }

  return (
    <TelaWs
      titulo="OS rápida"
      onAtualizar={recarregar}
      acoes={<TBtn onClick={() => router.push("/os/nova")}>Formulário completo</TBtn>}
    >
      <div className="bb-form-page">
        <h1 className="bb-screen-title">OS rápida</h1>
        <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--bb-text-muted)" }}>
          Abertura + execução em um passo
        </p>
        {aviso && <div style={{ marginBottom: 8, color: "var(--bb-warning-text)", fontWeight: 600, fontSize: 13 }}>{aviso}</div>}
        {erro && <Err>{erro}</Err>}
        <form
          ref={formRef}
          noValidate
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void submit(false);
          }}
          className="bb-form-grid"
        >
          <div className="bb-field-stack bb-span-6">
            <FieldLabel required>TAG do equipamento</FieldLabel>
            <EquipLookup
              codigo={tag}
              required
              onCodigo={(codigo, item) => {
                setTag(codigo);
                if (item) void onTagBlur(item.codigo);
              }}
            />
          </div>
          <div className="bb-field-stack bb-span-3">
            <FieldLabel htmlFor="rap-tipo">Tipo</FieldLabel>
            <select id="rap-tipo" name="tipo" aria-label="Tipo" defaultValue="CORRETIVA" className="bb-field" style={fieldStyle}>
              <option value="CORRETIVA">Corretiva</option>
              <option value="PREVENTIVA">Preventiva</option>
              <option value="CALIBRACAO">Calibração</option>
              <option value="TSE">TSE</option>
              <option value="QUALIFICACAO">Qualificação</option>
            </select>
          </div>
          <div className="bb-field-stack bb-span-3">
            <FieldLabel htmlFor="rap-prio">Prioridade</FieldLabel>
            <select id="rap-prio" name="prioridade" aria-label="Prioridade" defaultValue="MEDIA" className="bb-field" style={fieldStyle}>
              <option value="BAIXA">Baixa</option>
              <option value="MEDIA">Média</option>
              <option value="ALTA">Alta</option>
              <option value="URGENTE">Urgente</option>
            </select>
          </div>
          <div className="bb-field-stack bb-span-4">
            <FieldLabel htmlFor="rap-resp">Responsável</FieldLabel>
            <select id="rap-resp" name="responsavelId" aria-label="Responsável" className="bb-field" style={fieldStyle}>
              <option value="">Sem responsável</option>
              {cols.map((c) => (
                <option key={c.id} value={c.id}>
                  {labelResponsavel(c)}
                </option>
              ))}
            </select>
          </div>
          <div className="bb-field-stack bb-span-4">
            <FieldLabel htmlFor="rap-oficina">Setor</FieldLabel>
            <input id="rap-oficina" name="oficina" aria-label="Setor" placeholder="Ex.: Oficina Central" className="bb-field" style={fieldStyle} />
          </div>
          <div className="bb-os-split">
            <div style={{ display: "grid", gap: 8 }}>
              <div className="bb-field-stack">
                <FieldLabel htmlFor="rap-ocorrencia">Ocorrência</FieldLabel>
                <textarea id="rap-ocorrencia" name="ocorrencia" aria-label="Ocorrência" placeholder="Descreva o problema relatado" rows={2} className="bb-field" style={fieldStyle} />
              </div>
              <div className="bb-field-stack">
                <FieldLabel htmlFor="rap-servico">Serviço executado</FieldLabel>
                <textarea id="rap-servico" name="servicoExecutado" aria-label="Serviço executado" placeholder="Ex.: troca do fusível e teste" rows={2} className="bb-field" style={fieldStyle} />
              </div>
              <div className="bb-field-stack">
                <FieldLabel htmlFor="rap-resultado">Resultado do atendimento</FieldLabel>
                <textarea id="rap-resultado" name="resultadoAtendimento" aria-label="Resultado do atendimento" placeholder="O que ficou resolvido ou pendente" rows={2} className="bb-field" style={fieldStyle} />
              </div>
            </div>
            <section style={{ display: "grid", gap: 8 }}>
              <h2 className="bb-section-title" style={{ margin: 0 }}>Fechamento</h2>
              <div className="bb-field-stack">
                <FieldLabel htmlFor="rap-condicao">Condição final do equipamento</FieldLabel>
                <select id="rap-condicao" name="condicaoFinal" aria-label="Condição final do equipamento" defaultValue="" className="bb-field" style={fieldStyle}>
                  <option value="">Selecione se for fechar a OS…</option>
                  <option value="APTO">Apto para uso</option>
                  <option value="RESTRITO">Uso restrito</option>
                  <option value="PARADO">Parado</option>
                </select>
                <div style={{ marginTop: 4, fontSize: 12, color: "var(--bb-text-muted)" }}>
                  Fechar a OS não marca o equipamento como apto sozinho. Escolha a condição.
                </div>
              </div>
              <div className="bb-field-stack">
                <FieldLabel htmlFor="rap-mo">Mão de obra</FieldLabel>
                <input id="rap-mo" name="maoDeObraDesc" aria-label="Mão de obra" placeholder="Ex.: Mão de obra técnica" defaultValue="Mão de obra técnica" className="bb-field" style={fieldStyle} />
              </div>
              <div className="bb-field-stack">
                <FieldLabel htmlFor="rap-horas">Horas</FieldLabel>
                <input id="rap-horas" name="horas" aria-label="Horas" type="number" step="0.25" min="0" placeholder="Ex.: 1,5" className="bb-field" style={fieldStyle} />
              </div>
              <div style={{ fontSize: 12, color: "var(--bb-text-muted)" }}>
                O R$/h só entra se estiver configurado na organização e você tiver acesso financeiro.
              </div>
              <div className="bb-field-stack">
                <FieldLabel htmlFor="rap-km">Deslocamento (km)</FieldLabel>
                <input id="rap-km" name="deslocamentoKm" aria-label="Deslocamento em quilômetros" type="number" min="0" step="0.1" placeholder="Ex.: 12" className="bb-field" style={fieldStyle} />
              </div>
              <div className="bb-field-stack">
                <FieldLabel htmlFor="rap-peca">Peça</FieldLabel>
                <select id="rap-peca" name="pecaCodigo" aria-label="Peça" className="bb-field" style={fieldStyle}>
                  <option value="">Nenhuma</option>
                  {pecas.map((p) => (
                    <option key={p.codigo} value={p.codigo}>
                      {p.codigo} — {p.descricao}
                    </option>
                  ))}
                </select>
              </div>
              <div className="bb-field-stack">
                <FieldLabel htmlFor="rap-qtd">Quantidade</FieldLabel>
                <input id="rap-qtd" name="pecaQtd" aria-label="Quantidade da peça" type="number" min="0.01" step="0.01" defaultValue={1} className="bb-field" style={fieldStyle} />
              </div>
            </section>
          </div>
          <div className="bb-form-actions">
            <Btn type="submit" variant="ghost" disabled={busy}>
              {busy ? "Aguarde…" : "Deixar OS aberta"}
            </Btn>
            <Btn type="button" disabled={busy} onClick={() => void submit(true)}>
              {busy ? "Aguarde — gravando…" : "Fechar OS"}
            </Btn>
          </div>
        </form>
      </div>
    </TelaWs>
  );
}
