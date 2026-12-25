"use client";

import { useEffect, useState } from "react";
import { PERMISSAO_NIVEL } from "@aion/shared";
import { api } from "@/lib/api";
import { useCan, useSession } from "@/lib/session";
import { podeProgramar } from "@/components/planos/programa";
import { Badge, Btn, DataTable, Empty, Err, FieldLabel, PageHeader, fieldStyle, td, th } from "@/components/ui/aion-ui";
import { TelaWs } from "@/components/ws/tela";
import { BbDate } from "@/components/ws/BbDate";
import { BbDialog } from "@/components/ws/BbDialog";
import { ConfigTabs } from "@/components/config/ConfigTabs";

type Feriado = { id: string; data: string; nome: string; repeteAnualmente: boolean; ativo: boolean };

export default function FeriadosPage() {
  const me = useSession();
  const podeAdministrar = useCan("os", PERMISSAO_NIVEL.EDICAO_APROVACAO);
  const administra = podeProgramar(me?.perfil) && podeAdministrar;
  const [rows, setRows] = useState<Feriado[]>([]);
  const [data, setData] = useState("");
  const [nome, setNome] = useState("");
  const [repete, setRepete] = useState(false);
  const [erro, setErro] = useState("");
  const [edit, setEdit] = useState<Feriado | null>(null);
  const [dlg, setDlg] = useState(false);
  const [busy, setBusy] = useState(false);

  async function load() {
    setRows(await api<Feriado[]>("/feriados"));
  }

  useEffect(() => {
    void load().catch((e: Error) => setErro(e.message));
  }, []);

  function abrirNovo() {
    setEdit(null);
    setNome("");
    setData("");
    setRepete(false);
    setDlg(true);
  }

  function abrirEditar(f: Feriado) {
    setEdit(f);
    setData(f.data);
    setNome(f.nome);
    setRepete(f.repeteAnualmente);
    setDlg(true);
  }

  async function salvar() {
    setBusy(true);
    setErro("");
    try {
      if (edit) {
        await api(`/feriados/${edit.id}`, {
          method: "PATCH",
          body: JSON.stringify({ data, nome, repeteAnualmente: repete }),
        });
      } else {
        await api("/feriados", {
          method: "POST",
          body: JSON.stringify({ data, nome, repeteAnualmente: repete }),
        });
      }
      setDlg(false);
      setEdit(null);
      setNome("");
      setData("");
      setRepete(false);
      await load();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro");
    } finally {
      setBusy(false);
    }
  }

  return (
    <TelaWs titulo="Feriados" onAtualizar={() => void load().catch(() => undefined)}>
      <div>
        <PageHeader
          title="Configurações"
          subtitle="Cadastro manual do estabelecimento. Um feriado anual vale pelo dia e mês em todos os anos. Não há carga inicial."
          primary={
            administra ? (
              <Btn variant="primary" onClick={abrirNovo}>
                Novo
              </Btn>
            ) : undefined
          }
        />
        <ConfigTabs value="feriados" />
        {erro && <Err>{erro}</Err>}
        <DataTable>
          <thead>
            <tr>
              <th style={th}>Data</th>
              <th style={th}>Nome</th>
              <th style={th}>Repete anualmente</th>
              <th style={th}>Ativo</th>
              {administra && <th style={th}></th>}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td style={td} colSpan={5}>
                  <Empty text="Nenhum feriado cadastrado." />
                </td>
              </tr>
            )}
            {rows.map((f) => (
              <tr key={f.id}>
                <td style={td}>{f.data}</td>
                <td style={td}>{f.nome}</td>
                <td style={td}>{f.repeteAnualmente ? "Sim" : "Não"}</td>
                <td style={td}>
                  <Badge tone={f.ativo ? "ok" : "muted"}>{f.ativo ? "Ativo" : "Inativo"}</Badge>
                </td>
                {administra && (
                  <td style={td}>
                    <Btn size="sm" variant="ghost" onClick={() => abrirEditar(f)}>
                      Alterar
                    </Btn>
                    <Btn
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void api(`/feriados/${f.id}`, {
                          method: "PATCH",
                          body: JSON.stringify({ ativo: !f.ativo }),
                        }).then(load)
                      }
                    >
                      {f.ativo ? "Desativar" : "Reativar"}
                    </Btn>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </DataTable>

        <BbDialog
          open={dlg}
          title={edit ? "Alterar feriado" : "Novo feriado"}
          onClose={() => setDlg(false)}
          confirmLabel={edit ? "Alterar" : "Salvar"}
          onConfirm={() => void salvar()}
          busy={busy}
          erro={erro}
        >
          <div style={{ display: "grid", gap: 10 }}>
            <div>
              <FieldLabel>Data</FieldLabel>
              <BbDate required value={data} onChange={(iso) => setData(iso)} style={{ width: "100%" }} />
            </div>
            <div>
              <FieldLabel htmlFor="feriado-nome">Nome</FieldLabel>
              <input id="feriado-nome" required value={nome} onChange={(e) => setNome(e.target.value)} style={fieldStyle} />
            </div>
            <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input type="checkbox" checked={repete} onChange={(e) => setRepete(e.target.checked)} /> Repete anualmente
            </label>
          </div>
        </BbDialog>
      </div>
    </TelaWs>
  );
}
