"use client";

import { usePathname, useRouter } from "next/navigation";
import { BbTabs } from "@/components/ws/BbTabs";

const TABS: Array<{ href: string; label: string; hint: string }> = [
  {
    href: "/os/area",
    label: "Área de trabalho",
    hint: "Fila do dia: assumir, atribuir e filtrar",
  },
  {
    href: "/os/filas",
    label: "Visão geral",
    hint: "Quando usar cada fila",
  },
  {
    href: "/os/quadro-processos",
    label: "Quadro",
    hint: "Acompanhar status em colunas",
  },
  {
    href: "/os/triagem-solicitacoes",
    label: "Triagem",
    hint: "Aprovar ou recusar solicitações",
  },
  {
    href: "/os/nao-atribuidas",
    label: "Não atribuídas",
    hint: "Distribuir OS sem responsável",
  },
];

const FILA_PATHS = new Set(TABS.map((t) => t.href));

export function isOsFilaPath(pathname: string) {
  return FILA_PATHS.has(pathname);
}

export function OsFilasNav() {
  const pathname = usePathname();
  const router = useRouter();
  const value = TABS.find((t) => t.href === pathname)?.href ?? TABS[0].href;

  return (
    <div style={{ marginBottom: 18 }}>
      <BbTabs
        aria-label="Filas de ordens de serviço"
        items={TABS.map((t) => ({ id: t.href, label: t.label }))}
        value={value}
        onChange={(id) => router.push(id)}
      />
    </div>
  );
}
