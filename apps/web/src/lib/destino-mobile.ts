/**
 * Mapeia rotas desktop → equivalentes mobile (N18).
 * Rotas sem equivalente devem preservar a URL e mostrar aviso, não descartar o destino.
 */

export type DestinoMobile =
  | { tipo: "mobile"; href: string }
  | { tipo: "sem-equivalente"; pathname: string; search: string };

/** Resolve o destino mobile a partir do pathname/search desktop. */
export function resolverDestinoMobile(pathname: string, search = ""): DestinoMobile {
  const path = pathname.replace(/\/+$/, "") || "/";
  const q = search.startsWith("?") ? search : search ? `?${search}` : "";

  if (path === "/os" || path === "/os/area" || path === "/os/quadro") {
    return { tipo: "mobile", href: `/mobile/os${q}` };
  }

  const osNum = /^\/os\/(\d+)$/.exec(path);
  if (osNum) {
    return { tipo: "mobile", href: `/mobile/os/${osNum[1]}${q}` };
  }

  const eqTag = /^\/equipamentos\/([^/]+)$/.exec(path);
  if (eqTag && eqTag[1] !== "novo") {
    return { tipo: "mobile", href: `/mobile/equipamento/${encodeURIComponent(decodeURIComponent(eqTag[1]))}${q}` };
  }

  if (path === "/portal/abrir-solicitacao" || path === "/os/nova" || path === "/os/rapida") {
    return { tipo: "mobile", href: `/mobile/solicitar${q}` };
  }

  if (path === "/portal/inventario" || path.startsWith("/estoque/inventario")) {
    return { tipo: "mobile", href: `/mobile/inventario${q}` };
  }

  if (path.startsWith("/gestao/cronograma") || path === "/os/cronograma") {
    return { tipo: "mobile", href: `/mobile/cronograma${q}` };
  }

  if (path.startsWith("/mobile")) {
    return { tipo: "mobile", href: `${path}${q}` };
  }

  return { tipo: "sem-equivalente", pathname: path, search: q };
}

const FORCE_DESKTOP_ROUTE_KEY = "aion_force_desktop_route";

export function rotaDesktopLiberada(pathname: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = sessionStorage.getItem(FORCE_DESKTOP_ROUTE_KEY);
    if (!raw) return false;
    const list = JSON.parse(raw) as string[];
    return Array.isArray(list) && list.includes(pathname);
  } catch {
    return false;
  }
}

export function liberarRotaDesktop(pathname: string) {
  if (typeof window === "undefined") return;
  try {
    const raw = sessionStorage.getItem(FORCE_DESKTOP_ROUTE_KEY);
    const list: string[] = raw ? (JSON.parse(raw) as string[]) : [];
    if (!list.includes(pathname)) list.push(pathname);
    sessionStorage.setItem(FORCE_DESKTOP_ROUTE_KEY, JSON.stringify(list));
  } catch {
    sessionStorage.setItem(FORCE_DESKTOP_ROUTE_KEY, JSON.stringify([pathname]));
  }
}
