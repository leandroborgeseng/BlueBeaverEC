/**
 * Validação de formulário em português + foco no 1º inválido (N09).
 */

export type CampoErro = { id: string; mensagem: string };

export function marcarCampoInvalido(el: HTMLElement, mensagemId: string) {
  el.setAttribute("aria-invalid", "true");
  el.setAttribute("aria-describedby", mensagemId);
}

export function limparCampoInvalido(el: HTMLElement) {
  el.removeAttribute("aria-invalid");
  el.removeAttribute("aria-describedby");
}

/** Foca o primeiro campo inválido (por id na lista). */
export function focarPrimeiroInvalido(erros: CampoErro[]) {
  const primeiro = erros[0];
  if (!primeiro) return;
  const el = document.getElementById(primeiro.id);
  if (el) {
    marcarCampoInvalido(el, `err-${primeiro.id}`);
    el.focus();
  }
}

export function validarEmail(valor: string): string | null {
  const v = valor.trim();
  if (!v) return "Informe seu e-mail.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return "Informe um e-mail válido.";
  return null;
}

export function validarSenha(valor: string): string | null {
  if (!valor) return "Informe sua senha.";
  if (valor.length < 4) return "Informe sua senha.";
  return null;
}

export function validarObrigatorio(valor: string, rotulo: string): string | null {
  if (!String(valor ?? "").trim()) return `Informe ${rotulo}.`;
  return null;
}
