/** O recarregamento descartou a edição local: tira o selo da janela. */
export function limparSeloEdicao(windowId?: string) {
  if (!windowId || typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("bb-edicao-limpa", { detail: { id: windowId } }));
}
