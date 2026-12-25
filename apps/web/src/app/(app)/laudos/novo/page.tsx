"use client";

import { useEffect } from "react";
import { useWindowStore } from "@/store/windows";
import { Loading } from "@/components/ui/aion-ui";
import { TelaWs } from "@/components/ws/tela";

/**
 * Abre o LaudoEditor direto em modo NOVO (N07), sem tela intermediária em Consultar.
 * Query: tipo, tag; auto=1 (e o padrão desta rota) abre a janela e volta para /laudos.
 */
export default function NovoLaudoPage() {
  const openWindow = useWindowStore((s) => s.open);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const t = sp.get("tipo") ?? "PREVENTIVA";
    const tagQ = sp.get("tag");
    openWindow({
      kind: "laudo",
      title: `Novo Laudo · ${t}`,
      payload: {
        tipo: t,
        ...(tagQ ? { equipamentoTag: tagQ } : {}),
      },
      mode: "alterar",
    });
    window.history.replaceState({}, "", "/laudos");
  }, [openWindow]);

  return (
    <TelaWs titulo="Novo Laudo">
      <Loading text="Abrindo editor de laudo…" />
    </TelaWs>
  );
}
