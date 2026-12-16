"use client";

import { useParams } from "next/navigation";
import { PlanoForm } from "@/components/planos/PlanoForm";
import { TelaWs } from "@/components/ws/tela";

export default function EditarPlanoPage() {
  const params = useParams<{ id: string }>();
  return (
    <TelaWs titulo="Plano de manutenção">
      <PlanoForm planoId={params.id} />
    </TelaWs>
  );
}
