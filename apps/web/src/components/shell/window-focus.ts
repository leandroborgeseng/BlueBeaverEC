/** Gestão de foco ao abrir/fechar janelas (N16). */

/** Primeiro campo editável visível dentro da janela. */
export function firstEditableField(root: HTMLElement | null): HTMLElement | null {
  if (!root) return null;
  const nodes = root.querySelectorAll<HTMLElement>(
    "input:not([type='hidden']):not([type='button']):not([type='submit']):not([disabled]):not([readonly]), select:not([disabled]), textarea:not([disabled]):not([readonly]), [contenteditable='true']",
  );
  for (const el of nodes) {
    if (el.closest("[data-bb-chrome]")) continue;
    if (el.getAttribute("aria-hidden") === "true") continue;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") continue;
    return el;
  }
  return null;
}

/** Foca título (Consultar) ou primeiro campo (Alterar/Novo) em até 300 ms. */
export function focusIntoWindow(root: HTMLElement | null, mode: string, titleEl: HTMLElement | null) {
  const run = () => {
    // Não rouba o foco se o usuário já está digitando dentro da janela.
    const ativo = document.activeElement as HTMLElement | null;
    if (ativo && root?.contains(ativo)) {
      const tag = ativo.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || ativo.isContentEditable) {
        return;
      }
    }
    if (mode === "consultar") {
      titleEl?.focus();
      return;
    }
    const field = firstEditableField(root);
    if (field) field.focus();
    else titleEl?.focus();
  };
  requestAnimationFrame(() => {
    run();
    window.setTimeout(run, 50);
    window.setTimeout(run, 200);
  });
}

export function restoreFocus(returnFocusId: string | null | undefined) {
  if (!returnFocusId) return;
  requestAnimationFrame(() => {
    const el = document.getElementById(returnFocusId);
    if (el && document.contains(el)) el.focus();
  });
}

/**
 * Fecha a janela (× / Alt+W) capturando `returnFocusId` antes do close.
 * Restaura o foco só quando não há dirty (mesmo comportamento do botão ×).
 */
export function closeRestoringFocus(
  win: { returnFocusId?: string | null; dirty?: boolean } | null | undefined,
  closeFn: () => void,
) {
  const back = win?.returnFocusId ?? null;
  const dirty = Boolean(win?.dirty);
  closeFn();
  if (!dirty) restoreFocus(back);
}
