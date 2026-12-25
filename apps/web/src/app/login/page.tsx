"use client";

import { FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, setToken } from "@/lib/api";
import { mensagemAmigavel, logErroTecnico } from "@/lib/erros-http";
import { focarPrimeiroInvalido, validarEmail, validarSenha, type CampoErro } from "@/lib/form-validacao";
import { destinoAposSessao, type SessionMe } from "@/lib/session";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [erroEmail, setErroEmail] = useState<string | null>(null);
  const [erroSenha, setErroSenha] = useState<string | null>(null);
  const [credenciaisInvalidas, setCredenciaisInvalidas] = useState(false);
  const [loading, setLoading] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const senhaRef = useRef<HTMLInputElement>(null);
  const LOGIN_ERRO_ID = "login-erro";

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    setErro(null);
    setCredenciaisInvalidas(false);
    const campos: CampoErro[] = [];
    const eEmail = validarEmail(email);
    const eSenha = validarSenha(senha);
    setErroEmail(eEmail);
    setErroSenha(eSenha);
    if (eEmail) campos.push({ id: "login-email", mensagem: eEmail });
    if (eSenha) campos.push({ id: "login-senha", mensagem: eSenha });
    if (campos.length) {
      focarPrimeiroInvalido(campos);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        cache: "no-store",
        redirect: "manual",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, senha }),
      });
      if (res.status >= 300 && res.status < 400) {
        throw new Error("Login deve ser POST /api/auth/login (redirecionamento inesperado).");
      }
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        logErroTecnico("login", body, res.status);
        throw Object.assign(new Error(mensagemAmigavel(body.message, res.status)), { status: res.status });
      }
      setToken(body.accessToken);
      const me = await api<SessionMe>("/session/me", { method: "GET", cache: "no-store" });
      router.push(destinoAposSessao(me.perfil));
    } catch (err) {
      const status = err && typeof err === "object" && "status" in err ? Number((err as { status: number }).status) : undefined;
      const msg = mensagemAmigavel(err instanceof Error ? err.message : "Erro", status);
      setErro(msg);
      setCredenciaisInvalidas(true);
      requestAnimationFrame(() => {
        const el = emailRef.current;
        if (!el) return;
        el.setAttribute("aria-invalid", "true");
        el.setAttribute("aria-describedby", LOGIN_ERRO_ID);
        el.focus();
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        width: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "linear-gradient(160deg, oklch(0.4 0.15 258) 0%, oklch(0.26 0.13 262) 100%)",
        padding: 24,
      }}
    >
      <form
        method="post"
        action="/login"
        noValidate
        onSubmit={onSubmit}
        style={{
          width: 400,
          background: "oklch(1 0 0)",
          borderRadius: 16,
          padding: "40px 36px",
          boxShadow: "0 30px 60px -20px rgba(0,0,0,0.4)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", marginBottom: 6 }}>
          <img
            src="/bluebeaver-logo.png"
            alt="BlueBeaver"
            style={{ height: 34, borderRadius: 6 }}
          />
        </div>
        <div style={{ fontSize: 13, color: "oklch(0.5 0.02 250)", marginBottom: 28 }}>
          Aion Engenharia Clínica
        </div>

        <div style={label}>E-MAIL</div>
        <input
          ref={emailRef}
          id="login-email"
          style={input}
          type="email"
          name="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setErroEmail(null);
            setCredenciaisInvalidas(false);
            setErro(null);
          }}
          autoComplete="username"
          placeholder="Informe seu e-mail"
          aria-invalid={erroEmail || credenciaisInvalidas ? "true" : undefined}
          aria-describedby={
            erroEmail ? "err-login-email" : credenciaisInvalidas && erro ? LOGIN_ERRO_ID : undefined
          }
        />
        {erroEmail && (
          <div id="err-login-email" role="alert" style={fieldErr}>
            {erroEmail}
          </div>
        )}

        <div style={{ ...label, marginTop: 14 }}>SENHA</div>
        <input
          ref={senhaRef}
          id="login-senha"
          style={input}
          type="password"
          name="senha"
          value={senha}
          onChange={(e) => {
            setSenha(e.target.value);
            setErroSenha(null);
            setCredenciaisInvalidas(false);
            setErro(null);
          }}
          autoComplete="current-password"
          aria-invalid={erroSenha ? "true" : undefined}
          aria-describedby={erroSenha ? "err-login-senha" : undefined}
        />
        {erroSenha && (
          <div id="err-login-senha" role="alert" style={fieldErr}>
            {erroSenha}
          </div>
        )}

        <div style={{ textAlign: "right", marginBottom: 8, marginTop: 8 }}>
          <span style={{ fontSize: 13, color: "oklch(0.55 0.16 255)" }}>Esqueci minha senha</span>
        </div>

        {erro && (
          <div id={LOGIN_ERRO_ID} role="alert" style={{ marginTop: 8, color: "oklch(0.45 0.15 25)", fontSize: 13 }}>
            {erro}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          style={{
            marginTop: 12,
            width: "100%",
            border: "none",
            borderRadius: 10,
            padding: 12,
            background: "var(--aion-primary)",
            color: "white",
            fontSize: 14.5,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          {loading ? "Entrando…" : "Entrar"}
        </button>

        <div
          style={{
            textAlign: "center",
            marginTop: 22,
            fontSize: 12,
            color: "oklch(0.65 0.01 250)",
          }}
        >
          © 2026 Bluebeaver · Aion Engenharia Clínica
        </div>
      </form>
    </div>
  );
}

const label: React.CSSProperties = {
  fontSize: 12,
  fontWeight: 600,
  color: "oklch(0.45 0.02 250)",
  marginBottom: 6,
};

const input: React.CSSProperties = {
  width: "100%",
  border: "1px solid var(--aion-border-control)",
  borderRadius: 10,
  padding: "11px 14px",
  fontSize: 14,
  color: "oklch(0.3 0.02 250)",
};

const fieldErr: React.CSSProperties = {
  marginTop: 4,
  fontSize: 12,
  color: "oklch(0.45 0.15 25)",
};
