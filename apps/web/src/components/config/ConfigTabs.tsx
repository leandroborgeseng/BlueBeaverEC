"use client";

import { usePathname, useRouter } from "next/navigation";
import { BbTabs } from "@/components/ws/BbTabs";

export type ConfigSection = "org" | "users" | "perfis" | "logs" | "feriados";

const ITEMS: Array<{ id: ConfigSection; label: string; href?: string }> = [
  { id: "org", label: "Organização" },
  { id: "users", label: "Usuários" },
  { id: "perfis", label: "Perfis" },
  { id: "logs", label: "Logs" },
  { id: "feriados", label: "Feriados", href: "/config/feriados" },
];

export function ConfigTabs({
  value,
  onChange,
}: {
  value: ConfigSection;
  onChange?: (id: Exclude<ConfigSection, "feriados">) => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const atual: ConfigSection =
    pathname?.startsWith("/config/feriados") ? "feriados" : value;

  return (
    <div style={{ marginBottom: 14 }}>
      <BbTabs
        aria-label="Seções de configuração"
        items={ITEMS.map((it) => ({ id: it.id, label: it.label }))}
        value={atual}
        onChange={(id) => {
          const section = id as ConfigSection;
          if (section === "feriados") {
            router.push("/config/feriados");
            return;
          }
          if (pathname?.startsWith("/config/feriados")) {
            router.push(`/config?tab=${section}`);
            return;
          }
          onChange?.(section);
        }}
      />
    </div>
  );
}
