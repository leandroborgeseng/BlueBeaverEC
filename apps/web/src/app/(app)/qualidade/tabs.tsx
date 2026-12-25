"use client";

import { usePathname, useRouter } from "next/navigation";
import { BbSegmented } from "@/components/ws/BbSegmented";

const TABS = [
  { id: "/qualidade", label: "Busca" },
  { id: "/qualidade/documentos", label: "Documentos" },
  { id: "/qualidade/treinamentos", label: "Treinamentos" },
  { id: "/qualidade/ocorrencias", label: "Ocorrências" },
  { id: "/qualidade/alertas", label: "Alertas de campo" },
];

export function QualidadeTabs() {
  const pathname = usePathname();
  const router = useRouter();
  const value =
    TABS.find((t) => (t.id === "/qualidade" ? pathname === t.id : pathname.startsWith(t.id)))?.id ??
    "/qualidade";
  return (
    <div style={{ marginBottom: 16 }}>
      <BbSegmented
        aria-label="Qualidade"
        items={TABS}
        value={value}
        onChange={(id) => router.push(id)}
      />
    </div>
  );
}

export async function fileToDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("Falha ao ler arquivo"));
    r.readAsDataURL(file);
  });
}

export function fmtData(v?: string | Date | null) {
  if (!v) return "—";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("pt-BR");
}
