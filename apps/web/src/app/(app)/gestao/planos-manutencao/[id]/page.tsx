"use client";

import { useParams } from "next/navigation";
import { PlanoForm } from "@/components/planos/PlanoForm";

export default function EditarPlanoPage() {
  const params = useParams<{ id: string }>();
  return <PlanoForm planoId={params.id} />;
}
