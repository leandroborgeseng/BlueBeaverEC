"use client";

import { ConsolidarCadastroDialog } from "@/components/equipamentos/ConsolidarCadastroDialog";
import { Overlay } from "@/components/os/os-win-ui";
import { useRouter } from "next/navigation";

/** Atalho: a consolidação vive em Cadastros. */
export default function ConsolidarModelosPage() {
  const router = useRouter();
  return (
    <div className="bb-screen">
      <div className="bb-toolbar" role="toolbar" aria-label="Consolidar modelos">
        <button type="button" className="bb-tbtn" onClick={() => router.push("/cadastros?tab=modelos")}>
          Voltar aos modelos
        </button>
      </div>
    <Overlay onClose={() => router.push("/cadastros?tab=modelos")} fixed>
      <ConsolidarCadastroDialog
        kind="modelos"
        onClose={() => router.push("/cadastros?tab=modelos")}
        onDone={() => router.push("/cadastros?tab=modelos")}
      />
    </Overlay>
    </div>
  );
}
