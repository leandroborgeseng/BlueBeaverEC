"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { MobileFrame } from "@/components/mobile/MobileFrame";
import { useCampoCache } from "@/lib/mobile-cache";
import { useOfflineQueue } from "@/lib/offline-queue";
import { useSession } from "@/lib/session";
import { IconSearch } from "@/components/mobile/icons";
import {
  Banner,
  EmptyState,
  FieldLabel,
  PageTitle,
  PrimaryButton,
  Skeleton,
  StatusChip,
  cardStyle,
  fieldStyle,
} from "@/components/mobile/ui";

interface EquipRow {
  tag: string;
  nome: string;
  situacao: string;
  setor: string;
  fabricante: string;
  modelo: string;
  tipo: string;
  criticidade: string;
}

function eErroPermissao(msg: string | null) {
  if (!msg) return false;
  return /permiss|acesso|403|forbidden|não autoriz|nao autoriz/i.test(msg);
}

export default function MobileInventarioSetorPage() {
  const me = useSession();
  const { pending, online, flush } = useOfflineQueue();
  const cachedEq = useCampoCache((s) => s.equipamentos);
  const [q, setQ] = useState("");
  const [items, setItems] = useState<EquipRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    api<EquipRow[]>("/portal/inventario-setor")
      .then((rows) => {
        setItems(rows);
        setErro(null);
      })
      .catch((e) => {
        const msg = e instanceof Error ? e.message : "Erro ao carregar inventário";
        setErro(msg);
        if (!eErroPermissao(msg) && cachedEq.length) {
          setItems(
            cachedEq.map((eq) => ({
              tag: eq.tag,
              nome: eq.nome,
              situacao: eq.situacao ?? "",
              setor: eq.localizacao || eq.setor || "",
              fabricante: eq.fabricante ?? "",
              modelo: eq.modelo ?? "",
              tipo: eq.planoDescricao ?? "",
              criticidade: "",
            })),
          );
        } else if (eErroPermissao(msg)) {
          setItems([]);
        }
      })
      .finally(() => setLoading(false));
    // Cache local só como fallback na 1ª carga
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return items;
    return items.filter(
      (e) =>
        e.tag.toLowerCase().includes(s) ||
        e.nome.toLowerCase().includes(s) ||
        e.setor.toLowerCase().includes(s) ||
        e.fabricante.toLowerCase().includes(s) ||
        e.modelo.toLowerCase().includes(s),
    );
  }, [items, q]);

  const setorLabel = me?.setores?.map((s) => s.nome).join(" · ") || "setor não vinculado";
  const semPermissao = eErroPermissao(erro);

  return (
    <MobileFrame title="Inventário" online={online} pending={pending} onSync={() => void flush()}>
      {semPermissao ? (
        <EmptyState
          title="Sem permissão para ver o inventário do setor"
          hint="Seu perfil não libera a consulta dos equipamentos do setor. Peça ao engenheiro clínico ou ao gestor para liberar o acesso."
          action={<PrimaryButton href="/mobile">Voltar ao início</PrimaryButton>}
        />
      ) : (
        <>
          <PageTitle title="Inventário do setor" subtitle={`Consulta dos equipamentos de ${setorLabel}`} />

          <FieldLabel>Pesquisar</FieldLabel>
          <div style={{ position: "relative", marginBottom: 12 }}>
            <span style={{ position: "absolute", left: 12, top: 13, pointerEvents: "none" }}>
              <IconSearch size={16} color="oklch(0.55 0.02 250)" />
            </span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Nome, TAG, fabricante…"
              style={{ ...fieldStyle, paddingLeft: 36 }}
            />
          </div>

          {erro && (
            <div style={{ marginBottom: 12 }}>
              <Banner tone="danger">{erro}</Banner>
            </div>
          )}

          {loading ? (
            <Skeleton rows={4} />
          ) : filtered.length === 0 ? (
            <EmptyState title="Nenhum equipamento" hint="Confirme o vínculo do seu setor com a engenharia clínica." />
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              {filtered.map((eq) => (
                <Link
                  key={eq.tag}
                  href={`/mobile/equipamento/${encodeURIComponent(eq.tag)}`}
                  style={{ ...cardStyle, display: "block", textDecoration: "none", color: "inherit" }}
                >
                  <div style={{ fontWeight: 800 }}>{eq.nome}</div>
                  <div style={{ fontSize: 12, color: "oklch(0.5 0.02 250)", marginTop: 4 }}>
                    Setor: {eq.setor}
                  </div>
                  <div style={{ fontSize: 12, color: "oklch(0.5 0.02 250)" }}>
                    Fabricante: {eq.fabricante} · Modelo: {eq.modelo}
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, alignItems: "center" }}>
                    <span style={{ fontSize: 12, fontWeight: 700 }}>TAG: {eq.tag}</span>
                    <StatusChip value={eq.situacao} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </MobileFrame>
  );
}
