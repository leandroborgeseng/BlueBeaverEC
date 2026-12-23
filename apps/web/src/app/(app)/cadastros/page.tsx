"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { CadastrosScreen, TAB_KEYS, type CadastroTab } from "@/components/screens/CadastrosScreen";
import { tabKey } from "@/components/ws/route-meta";

export default function CadastrosPage() {
  return (
    <Suspense fallback={<div className="bb-skel" aria-label="Carregando cadastros" />}>
      <CadastrosRoute />
    </Suspense>
  );
}

function CadastrosRoute() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const registroId = searchParams.get("id");
  const tab: CadastroTab = TAB_KEYS.includes(tabParam as CadastroTab) ? (tabParam as CadastroTab) : "fabricantes";
  const abaKey = tabKey("/cadastros", searchParams.toString());
  return <CadastrosScreen tab={tab} abaKey={abaKey} registroId={registroId} />;
}
