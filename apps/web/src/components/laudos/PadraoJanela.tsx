"use client";

import { useEffect, useState } from "react";
import { formatarDataCivil } from "@aion/shared";
import { api } from "@/lib/api";
import { PadraoConsulta, type PadraoGrade, type PontoGrade } from "./PadraoConsulta";

type CertApi = {
  numero: string;
  dataEmissao: string;
  dataValidade: string;
  laboratorioEmissor?: string | null;
  rastreabilidade?: string | null;
  fatorAbrangencia?: number | null;
  vigente: boolean;
  substituido?: boolean;
  pontos: PontoGrade[];
};

type PadraoApi = {
  nome: string;
  nSerie: string;
  fabricante?: string | null;
  modelo?: string | null;
  tipoAnalisador?: string | null;
  certificados: CertApi[];
};

export function PadraoJanela({ id }: { id: string }) {
  const [padrao, setPadrao] = useState<PadraoGrade | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    api<PadraoApi>(`/instrumentos-padroes/${id}`)
      .then((row) => {
        const cert = row.certificados.find((c) => c.vigente && !c.substituido) ?? row.certificados[0] ?? null;
        setPadrao({
          nome: row.nome,
          nSerie: row.nSerie,
          fabricante: row.fabricante,
          modelo: row.modelo,
          tipoAnalisador: row.tipoAnalisador,
          certificado: cert
            ? {
                numero: cert.numero,
                dataEmissao: formatarDataCivil(cert.dataEmissao),
                dataValidade: formatarDataCivil(cert.dataValidade),
                laboratorioEmissor: cert.laboratorioEmissor,
                rastreabilidade: cert.rastreabilidade,
                fatorAbrangencia: cert.fatorAbrangencia,
                pontos: cert.pontos,
              }
            : null,
        });
      })
      .catch((e: Error) => setErro(e.message));
  }, [id]);

  if (erro) return <p role="alert">{erro}</p>;
  if (!padrao) return <p aria-busy="true">Carregando padrão…</p>;
  return <PadraoConsulta padrao={padrao} />;
}
