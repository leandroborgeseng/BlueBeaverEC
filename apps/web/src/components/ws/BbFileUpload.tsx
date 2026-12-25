"use client";

import { useId, useRef, type ChangeEvent, type ReactNode } from "react";

/**
 * Anexo padronizado (N27): botão em português, nome do arquivo, remover;
 * input nativo sr-only (sem "Choose File").
 */
export function BbFileUpload({
  id,
  accept,
  multiple,
  files,
  file,
  onChange,
  onClear,
  disabled,
  label,
  hint,
}: {
  id?: string;
  accept?: string;
  multiple?: boolean;
  /** Lista controlada (múltiplos). */
  files?: File[];
  /** Arquivo único controlado. */
  file?: File | null;
  onChange: (files: FileList | null) => void;
  onClear?: () => void;
  disabled?: boolean;
  /** Rótulo do botão; default conforme multiple. */
  label?: string;
  hint?: ReactNode;
}) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const inputRef = useRef<HTMLInputElement>(null);
  const btnLabel =
    label ?? (multiple ? "Selecionar arquivos" : "Selecionar arquivo");

  const selecionados: File[] =
    files ?? (file ? [file] : []);

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    onChange(e.target.files);
  }

  function limpar() {
    if (inputRef.current) inputRef.current.value = "";
    onClear?.();
    onChange(null);
  }

  return (
    <div className="bb-file-upload" data-bb-file-upload="true">
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        className="sr-only"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={handleChange}
        aria-label={btnLabel}
      />
      <div className="bb-file-upload-row">
        <button
          type="button"
          className="bb-btn"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          {btnLabel}
        </button>
        {selecionados.length > 0 ? (
          <ul className="bb-file-upload-list" aria-live="polite">
            {selecionados.map((f) => (
              <li key={`${f.name}-${f.size}-${f.lastModified}`}>
                <span className="bb-file-upload-name" title={f.name}>
                  {f.name}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <span className="bb-file-upload-placeholder">Nenhum arquivo selecionado</span>
        )}
        {selecionados.length > 0 && onClear !== undefined ? (
          <button
            type="button"
            className="bb-btn"
            disabled={disabled}
            onClick={limpar}
            aria-label="Remover arquivo selecionado"
          >
            Remover
          </button>
        ) : null}
      </div>
      {hint ? <div className="bb-file-upload-hint">{hint}</div> : null}
    </div>
  );
}
