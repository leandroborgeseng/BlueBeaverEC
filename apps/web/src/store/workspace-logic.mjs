/**
 * Estado puro do workspace (abas, janelas, sessão, atalhos e conflitos de tela).
 * Várias sessões do mesmo usuário continuam permitidas: nada aqui invalida outro login.
 */

export const HARD_LIMIT = 20;
export const SOFT_LIMIT = 10;
export const CASCADE = 24;
export const MIN_W = 420;
export const MIN_H = 280;
export const TITLE_VISIBLE = 120;
/** Folga mínima entre a base da janela e a barra inferior (px). */
export const WINDOW_EDGE_GAP = 8;
/** Altura máxima = área útil − este valor (garante folga ≥ WINDOW_EDGE_GAP). */
export const WINDOW_AREA_PAD = 16;

export const SIZE_BY_KIND = {
  os: { width: 1240, height: 720 },
  equipamento: { width: 920, height: 640 },
  laudo: { width: 1120, height: 720 },
  plano: { width: 980, height: 680 },
  log: { width: 780, height: 280, autoHeight: true, maxHeightRatio: 0.72 },
  propriedades: { width: 520, height: 260, autoHeight: true, maxHeightRatio: 0.6 },
  contrato: { width: 880, height: 620 },
  fabricante: { width: 520, height: 420 },
  modelo: { width: 520, height: 420 },
  fornecedor: { width: 560, height: 440 },
  colaborador: { width: 640, height: 520 },
  procedimento: { width: 860, height: 640 },
  padrao: { width: 980, height: 640 },
  aba: { width: 960, height: 640 },
};

const RECORD_KINDS = new Set(["os", "equipamento", "plano", "laudo", "procedimento", "padrao"]);

let seq = 0;

export function resetIds() {
  seq = 0;
}

function nid(prefix) {
  seq += 1;
  return `${prefix}-${seq}`;
}

function rememberId(id) {
  const match = /-(\d+)$/.exec(String(id ?? ""));
  if (match) seq = Math.max(seq, Number(match[1]));
}

function rememberIds(state) {
  for (const tab of state?.tabs || []) rememberId(tab.id);
  for (const win of state?.windows || []) rememberId(win.id);
}

export function createState() {
  return {
    tabs: [],
    activeTabId: null,
    windows: [],
    activeWindowId: null,
    zTop: 100,
    pending: null,
    split: null,
    area: { width: 1366, height: 720 },
    scrolls: {},
    drafts: {},
    saveRequest: null,
  };
}

export function recordKey(kind, payload) {
  if (!payload) return null;
  if (kind === "os" && payload.numero != null && payload.numero !== "") return `os:${payload.numero}`;
  if (kind === "equipamento" && payload.tag) return `equipamento:${payload.tag}`;
  if (kind === "plano" && payload.id) return `plano:${payload.id}`;
  if (kind === "laudo" && payload.id) return `laudo:${payload.id}`;
  if (kind === "procedimento" && payload.id) return `procedimento:${payload.id}`;
  if (kind === "padrao" && payload.id) return `padrao:${payload.id}`;
  if (kind === "log" && payload.ownerKind && payload.ownerId != null) return `log:${payload.ownerKind}:${payload.ownerId}`;
  if (kind === "propriedades" && payload.ownerKind && payload.ownerId != null) {
    return `propriedades:${payload.ownerKind}:${payload.ownerId}`;
  }
  if (kind === "aba" && payload.tabId) return `aba:${payload.tabId}`;
  if (payload.id != null && payload.id !== "") return `${kind}:${payload.id}`;
  return null;
}

export function isRecordKind(kind) {
  return RECORD_KINDS.has(kind);
}

export function moduleOfWindow(win) {
  const owner = win.payload?.ownerKind;
  const kind = owner || win.kind;
  if (kind === "os") return "Ordens de Serviço";
  if (kind === "equipamento") return "Equipamentos";
  if (kind === "plano") return "Planos de Manutenção";
  if (kind === "laudo") return "Laudos";
  if (kind === "procedimento") return "Procedimentos de Manutenção";
  if (kind === "padrao") return "Rastreabilidade dos Padrões";
  if (kind === "aba") return win.payload?.module || "Telas";
  return "Outros";
}

export function mountedPanes(state) {
  return state.tabs.filter((t) => t.mounted);
}

export function openTab(state, input) {
  rememberIds(state);
  const existing = state.tabs.find((t) => t.key === input.key);
  if (existing) {
    if (state.activeTabId === existing.id && !existing.detached) return state;
    return focusTab(state, existing.id);
  }
  const used = new Set(state.tabs.map((t) => t.id));
  let id = nid("tab");
  while (used.has(id)) id = nid("tab");
  const tab = {
    id,
    key: input.key,
    title: input.title,
    href: input.href || input.key,
    module: input.module || "Geral",
    dirty: false,
    dirtyCount: 0,
    mounted: true,
    detached: false,
    askClose: false,
  };
  return { ...state, tabs: [...state.tabs, tab], activeTabId: tab.id, activeWindowId: null };
}

export function focusTab(state, id) {
  const tab = state.tabs.find((t) => t.id === id);
  if (!tab) return state;
  const tabs = state.tabs.map((t) => (t.id === id ? { ...t, detached: false } : t));
  const windows = state.windows.filter((w) => !(w.kind === "aba" && w.payload?.tabId === id));
  let split = state.split;
  if (split && (split.leftId === id || split.rightId === id)) {
    /* mantém o lado a lado */
  }
  return { ...state, tabs, windows, activeTabId: id, activeWindowId: null };
}

export function closeTab(state, id) {
  const tabs = state.tabs.filter((t) => t.id !== id);
  const windows = state.windows.filter((w) => !(w.kind === "aba" && w.payload?.tabId === id));
  let activeTabId = state.activeTabId;
  if (activeTabId === id) {
    const visible = tabs.filter((t) => !t.detached);
    activeTabId = (visible.at(-1) || tabs.at(-1) || {}).id ?? null;
  }
  let split = state.split;
  if (split && (split.leftId === id || split.rightId === id)) split = null;
  return { ...state, tabs, windows, activeTabId, split };
}

export function requestCloseTab(state, id) {
  const tab = state.tabs.find((t) => t.id === id);
  if (!tab) return state;
  if (tab.dirty) {
    return { ...state, tabs: state.tabs.map((t) => (t.id === id ? { ...t, askClose: true } : t)) };
  }
  return closeTab(state, id);
}

export function dismissTabClose(state, id) {
  return { ...state, tabs: state.tabs.map((t) => (t.id === id ? { ...t, askClose: false } : t)) };
}

export function setSplit(state, split) {
  return { ...state, split };
}

function focusWindow(state, id) {
  const current = state.windows.find((w) => w.id === id);
  if (!current) return state;
  let zTop = state.zTop + 1;
  let windows = state.windows.map((w) => (w.id === id ? { ...w, z: zTop, minimized: false } : w));
  if (zTop > 899) {
    const ordered = [...windows].sort((a, b) => a.z - b.z);
    windows = ordered.map((w, i) => ({ ...w, z: 100 + i }));
    zTop = 100 + windows.length - 1;
  }
  return { ...state, windows, zTop, activeWindowId: id };
}

export function clampWindow(win, area) {
  const aw = Math.max(1, area?.width || 1366);
  const ah = Math.max(1, area?.height || 720);
  const maxHeight = Math.max(Math.min(MIN_H, ah), ah - WINDOW_AREA_PAD);
  const width = Math.min(Math.max(win.width, Math.min(MIN_W, aw)), aw);
  const height = Math.min(Math.max(win.height, Math.min(MIN_H, ah)), maxHeight);
  const minX = TITLE_VISIBLE - width;
  const maxX = Math.max(minX, aw - TITLE_VISIBLE);
  const maxY = Math.max(0, ah - height - WINDOW_EDGE_GAP);
  const x = Math.min(Math.max(win.x, minX), maxX);
  const y = Math.min(Math.max(win.y, 0), maxY);
  return { ...win, width, height, x, y };
}

/** True quando o rodapé da janela fica ≥ WINDOW_EDGE_GAP acima do fundo da área útil. */
export function windowClearsBottomBar(win, area) {
  if (!win || win.maximized) return true;
  const ah = Math.max(1, area?.height || 720);
  return win.y + win.height <= ah - WINDOW_EDGE_GAP;
}

/** Registro novo (sem id estável) — etiqueta NOVO / modo criação. */
export function isNewRecord(win) {
  if (!win || !isRecordKind(win.kind)) return false;
  const p = win.payload || {};
  if (win.kind === "os") return p.novo === true || p.novo === "true" || p.numero == null || p.numero === "";
  if (win.kind === "equipamento") return !p.tag;
  if (win.kind === "laudo") return p.id == null || p.id === "";
  if (win.kind === "plano" || win.kind === "procedimento" || win.kind === "padrao") {
    return p.id == null || p.id === "";
  }
  return false;
}

/** Rótulo do modo exibido na chrome: CONSULTAR | ALTERAR | NOVO. */
export function modeBadgeLabel(win) {
  if (!win || !isRecordKind(win.kind)) return null;
  if (win.mode === "consultar") return "CONSULTAR";
  if (isNewRecord(win)) return "NOVO";
  return "ALTERAR";
}

/** aria-label da janela: "Equipamento EQ-0001 — Consultar". */
export function windowAriaLabel(win) {
  if (!win) return "Janela";
  const badge = modeBadgeLabel(win);
  if (!badge) return win.title || "Janela";
  const modo =
    badge === "CONSULTAR" ? "Consultar" : badge === "NOVO" ? "Novo" : "Alterar";
  return `${win.title} — ${modo}`;
}

export function openWindow(state, input) {
  rememberIds(state);
  const key = input.key || recordKey(input.kind, input.payload) || `uniq:${input.kind}:${nid("k").slice(2)}`;
  const existing = state.windows.find((w) => w.key === key);
  if (existing) {
    let next = focusWindow(state, existing.id);
    if (input.mode) next = setMode(next, existing.id, input.mode);
    if (input.title) {
      next = {
        ...next,
        windows: next.windows.map((w) => (w.id === existing.id ? { ...w, title: input.title } : w)),
      };
    }
    return { state: next, blocked: false, window: next.windows.find((w) => w.id === existing.id) };
  }

  const total = state.tabs.length + state.windows.length;
  if (total >= HARD_LIMIT) {
    const closable =
      [...state.windows].reverse().find((w) => !w.dirty && w.kind !== "aba") ||
      [...state.tabs].reverse().find((t) => !t.dirty) ||
      null;
    return {
      state: {
        ...state,
        pending: {
          input: { ...input, key },
          closableId: closable?.id ?? null,
          closableTitle: closable?.title ?? null,
        },
      },
      blocked: true,
      window: null,
    };
  }

  const size = SIZE_BY_KIND[input.kind] || { width: 880, height: 600 };
  const n = state.windows.length;
  let x = 24 + (n % 8) * CASCADE;
  let y = 24 + (n % 8) * CASCADE;
  if (input.ownerId) {
    const owner = state.windows.find((w) => w.id === input.ownerId);
    if (owner) {
      x = owner.x + CASCADE;
      y = owner.y + CASCADE;
    }
  }
  const zTop = state.zTop + 1;
  const draft = {
    kind: input.kind,
    payload: input.payload || null,
    mode: input.mode || "consultar",
  };
  const defaultMode =
    input.mode ||
    (isRecordKind(input.kind) && isNewRecord(draft) ? "alterar" : "consultar");
  let win = {
    id: nid("win"),
    key,
    kind: input.kind,
    title: input.title,
    minimized: false,
    maximized: false,
    x,
    y,
    width: size.width,
    height: size.height,
    z: zTop,
    mode: defaultMode,
    dirty: false,
    dirtyCount: 0,
    ownerId: input.ownerId || null,
    returnFocusId: input.returnFocusId || null,
    payload: input.payload || null,
    restoreBounds: null,
    askClose: false,
  };
  win = clampWindow(win, state.area);
  return {
    state: {
      ...state,
      zTop,
      activeWindowId: win.id,
      windows: [...state.windows, win],
    },
    blocked: false,
    window: win,
  };
}

export function confirmPending(state) {
  if (!state.pending) return { state, blocked: false, window: null };
  const pending = state.pending;
  let next = { ...state, pending: null };
  if (!pending.closableId) return { state: next, blocked: true, window: null };
  const win = next.windows.find((w) => w.id === pending.closableId);
  const tab = next.tabs.find((t) => t.id === pending.closableId);
  if ((win && win.dirty) || (tab && tab.dirty)) return { state: next, blocked: true, window: null };
  if (win) next = closeWindow(next, win.id);
  else if (tab) next = closeTab(next, tab.id);
  else return { state: next, blocked: true, window: null };
  return openWindow(next, pending.input);
}

export function cancelPending(state) {
  if (!state.pending) return state;
  return { ...state, pending: null };
}

export function closeWindow(state, id) {
  const windows = state.windows.filter((w) => w.id !== id);
  let activeWindowId = state.activeWindowId;
  if (activeWindowId === id) {
    const open = windows.filter((w) => !w.minimized);
    activeWindowId = open.length ? open.reduce((a, b) => (a.z > b.z ? a : b)).id : null;
  }
  return { ...state, windows, activeWindowId };
}

export function requestCloseWindow(state, id) {
  const win = state.windows.find((w) => w.id === id);
  if (!win) return state;
  if (win.kind === "aba" && win.payload?.tabId) return dockWindow(state, id);
  if (win.dirty) {
    return { ...state, windows: state.windows.map((w) => (w.id === id ? { ...w, askClose: true } : w)) };
  }
  return closeWindow(state, id);
}

export function dismissWindowClose(state, id) {
  return { ...state, windows: state.windows.map((w) => (w.id === id ? { ...w, askClose: false } : w)) };
}

export function dockWindow(state, id) {
  const win = state.windows.find((w) => w.id === id);
  if (!win || win.kind !== "aba" || !win.payload?.tabId) return closeWindow(state, id);
  const tabId = win.payload.tabId;
  return {
    ...state,
    windows: state.windows.filter((w) => w.id !== id),
    tabs: state.tabs.map((t) => (t.id === tabId ? { ...t, detached: false } : t)),
    activeTabId: tabId,
    activeWindowId: null,
  };
}

export function detachTab(state, tabId) {
  const tab = state.tabs.find((t) => t.id === tabId);
  if (!tab) return { state, blocked: false, window: null };
  const withFlag = {
    ...state,
    tabs: state.tabs.map((t) => (t.id === tabId ? { ...t, detached: true } : t)),
    activeTabId: state.activeTabId === tabId ? state.tabs.find((t) => t.id !== tabId && !t.detached)?.id ?? state.activeTabId : state.activeTabId,
  };
  return openWindow(withFlag, {
    kind: "aba",
    key: `aba:${tab.id}`,
    title: tab.title,
    payload: { tabId: tab.id, href: tab.href, module: tab.module },
    mode: "consultar",
  });
}

export { focusWindow };

export function minimizeWindow(state, id) {
  return {
    ...state,
    activeWindowId: state.activeWindowId === id ? null : state.activeWindowId,
    windows: state.windows.map((w) => (w.id === id ? { ...w, minimized: true, maximized: false } : w)),
  };
}

export function toggleMaximize(state, id) {
  return {
    ...state,
    activeWindowId: id,
    windows: state.windows.map((w) => {
      if (w.id !== id) return w;
      if (w.maximized) {
        const b = w.restoreBounds || { x: w.x, y: w.y, width: w.width, height: w.height };
        return clampWindow({ ...w, maximized: false, minimized: false, x: b.x, y: b.y, width: b.width, height: b.height, restoreBounds: null }, state.area);
      }
      return {
        ...w,
        maximized: true,
        minimized: false,
        restoreBounds: { x: w.x, y: w.y, width: w.width, height: w.height },
      };
    }),
  };
}

export function moveWindow(state, id, x, y) {
  return {
    ...state,
    windows: state.windows.map((w) => (w.id === id && !w.maximized ? clampWindow({ ...w, x, y }, state.area) : w)),
  };
}

export function resizeWindow(state, id, patch) {
  return {
    ...state,
    windows: state.windows.map((w) => {
      if (w.id !== id || w.maximized) return w;
      return clampWindow(
        {
          ...w,
          x: patch.x ?? w.x,
          y: patch.y ?? w.y,
          width: patch.width ?? w.width,
          height: patch.height ?? w.height,
        },
        state.area,
      );
    }),
  };
}

export function setMode(state, id, mode) {
  return {
    ...state,
    windows: state.windows.map((w) => (w.id === id ? { ...w, mode } : w)),
  };
}

export function toggleMode(state, id) {
  const win = state.windows.find((w) => w.id === id);
  if (!win || !isRecordKind(win.kind)) return state;
  const mode = win.mode === "alterar" ? "consultar" : "alterar";
  return focusWindow(setMode(state, id, mode), id);
}

export function setDirty(state, id, dirty, dirtyCount) {
  const count = dirty ? dirtyCount ?? 1 : 0;
  return {
    ...state,
    windows: state.windows.map((w) => (w.id === id ? { ...w, dirty: !!dirty, dirtyCount: count } : w)),
    tabs: state.tabs.map((t) => (t.id === id ? { ...t, dirty: !!dirty, dirtyCount: count } : t)),
  };
}

export function setArea(state, area) {
  return {
    ...state,
    area,
    windows: state.windows.map((w) => (w.maximized ? w : clampWindow(w, area))),
  };
}

export function updateWindow(state, id, patch) {
  return {
    ...state,
    windows: state.windows.map((w) =>
      w.id === id ? { ...w, ...patch, payload: patch.payload ?? w.payload } : w,
    ),
  };
}

export const SNAP_PX = 24;
export const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;
export const REGIOES = ["menu", "abas", "conteudo", "janelas", "barra"];

export function setPaneScroll(state, key, scrollTop) {
  const top = Math.max(0, Number(scrollTop) || 0);
  return { ...state, scrolls: { ...(state.scrolls || {}), [key]: top } };
}

export function writeDraft(state, ownerKey, fields, meta = {}) {
  if (!ownerKey) return state;
  const clean = {};
  for (const [k, v] of Object.entries(fields || {})) {
    if (v == null || v === "") continue;
    clean[k] = String(v);
  }
  const count = Object.keys(clean).length;
  const dirty = count > 0;
  const drafts = { ...(state.drafts || {}) };
  if (!dirty) delete drafts[ownerKey];
  else drafts[ownerKey] = { fields: clean, at: meta.at ?? Date.now(), version: meta.version ?? null };
  const touch = (row) => (row.key === ownerKey || row.id === ownerKey ? { ...row, dirty, dirtyCount: count } : row);
  return { ...state, drafts, tabs: state.tabs.map(touch), windows: state.windows.map(touch) };
}

export function discardDraft(state, key) {
  const drafts = { ...(state.drafts || {}) };
  if (key) delete drafts[key];
  const clear = (row) => (row.key === key || row.id === key ? { ...row, dirty: false, dirtyCount: 0, askClose: false } : row);
  return { ...state, drafts, tabs: state.tabs.map(clear), windows: state.windows.map(clear) };
}

export function resolveClose(state, id, action) {
  const tab = state.tabs.find((t) => t.id === id);
  const win = state.windows.find((w) => w.id === id);
  if (!tab && !win) return state;
  if (action === "cancelar") {
    return tab ? dismissTabClose(state, id) : dismissWindowClose(state, id);
  }
  if (action === "salvar") {
    const cleared = tab ? dismissTabClose(state, id) : dismissWindowClose(state, id);
    return { ...cleared, saveRequest: { id, closeAfter: true } };
  }
  const key = tab?.key || win?.key;
  let next = discardDraft(state, key);
  if (win) next = discardDraft(next, win.id);
  if (tab) next = discardDraft(next, tab.id);
  next = {
    ...next,
    tabs: next.tabs.map((t) => (t.id === id ? { ...t, dirty: false, askClose: false } : t)),
    windows: next.windows.map((w) => (w.id === id ? { ...w, dirty: false, askClose: false } : w)),
  };
  return tab ? closeTab(next, id) : closeWindow(next, id);
}

export function clearSaveRequest(state) {
  if (!state.saveRequest) return state;
  return { ...state, saveRequest: null };
}

export function sessionKey(userId, estabId) {
  return `bbec.ws.v1.${userId}.${estabId}`;
}

export function snapshotSession(state, now = Date.now()) {
  return {
    v: 1,
    savedAt: now,
    tabs: state.tabs.map((t) => ({
      id: t.id,
      key: t.key,
      title: t.title,
      href: t.href,
      module: t.module,
      dirty: t.dirty,
      dirtyCount: t.dirtyCount,
      detached: t.detached,
      scrollTop: (state.scrolls || {})[t.key] ?? 0,
    })),
    windows: state.windows.map((w) => ({
      id: w.id,
      key: w.key,
      kind: w.kind,
      title: w.title,
      minimized: w.minimized,
      maximized: w.maximized,
      x: w.x,
      y: w.y,
      width: w.width,
      height: w.height,
      z: w.z,
      mode: w.mode,
      dirty: w.dirty,
      dirtyCount: w.dirtyCount,
      ownerId: w.ownerId,
      payload: w.payload,
      restoreBounds: w.restoreBounds,
    })),
    activeTabId: state.activeTabId,
    activeWindowId: state.activeWindowId,
    zTop: state.zTop,
    split: state.split,
    scrolls: state.scrolls || {},
    drafts: state.drafts || {},
  };
}

export function restoreSession(snapshot, opts = {}) {
  const now = opts.now ?? Date.now();
  const base = createState();
  if (!snapshot || snapshot.v !== 1) {
    return { state: base, notice: null, skipped: 0, draftsOffered: [] };
  }
  const drafts = {};
  const offered = [];
  for (const [key, draft] of Object.entries(snapshot.drafts || {})) {
    if (!draft || typeof draft !== "object") continue;
    const at = Number(draft.at) || 0;
    if (now - at > DRAFT_TTL_MS) continue;
    drafts[key] = draft;
    offered.push({ key, at });
  }
  const tabs = (snapshot.tabs || []).map((t) => ({
    id: t.id,
    key: t.key,
    title: t.title,
    href: t.href,
    module: t.module || "Geral",
    dirty: Boolean(drafts[t.key] || drafts[t.id]),
    dirtyCount: drafts[t.key]?.fields ? Object.keys(drafts[t.key].fields).length : 0,
    mounted: true,
    detached: Boolean(t.detached),
    askClose: false,
  }));
  const windows = (snapshot.windows || []).map((w) => ({
    askClose: false,
    returnFocusId: null,
    ...w,
    dirty: Boolean(drafts[w.key] || drafts[w.id] || w.dirty),
    dirtyCount: w.dirtyCount || 0,
    payload: w.payload || null,
    restoreBounds: w.restoreBounds || null,
    ownerId: w.ownerId || null,
  }));
  const scrolls = { ...(snapshot.scrolls || {}) };
  for (const t of snapshot.tabs || []) {
    if (t.scrollTop != null) scrolls[t.key] = t.scrollTop;
  }
  for (const tab of tabs) rememberId(tab.id);
  for (const win of windows) rememberId(win.id);
  const saved = new Date(snapshot.savedAt || now);
  const hora = `${String(saved.getHours()).padStart(2, "0")}:${String(saved.getMinutes()).padStart(2, "0")}`;
  const n = tabs.filter((t) => !t.detached).length + windows.length;
  return {
    state: {
      ...base,
      tabs,
      windows,
      activeTabId: snapshot.activeTabId && tabs.some((t) => t.id === snapshot.activeTabId) ? snapshot.activeTabId : (tabs.find((t) => !t.detached)?.id ?? null),
      activeWindowId: snapshot.activeWindowId && windows.some((w) => w.id === snapshot.activeWindowId) ? snapshot.activeWindowId : null,
      zTop: snapshot.zTop || 100,
      split: snapshot.split || null,
      scrolls,
      drafts,
    },
    notice: `Sessão restaurada às ${hora} (${n} janelas)`,
    skipped: opts.skipped ?? 0,
    draftsOffered: offered,
  };
}

export function clearDraftsInStorage(entries, userId) {
  const prefix = `bbec.ws.v1.${userId}.`;
  return (entries || []).map((entry) => {
    if (!String(entry.key).startsWith(prefix)) return entry;
    let snap;
    try {
      snap = JSON.parse(entry.value);
    } catch {
      return entry;
    }
    if (!snap || typeof snap !== "object") return entry;
    return { key: entry.key, value: JSON.stringify({ ...snap, drafts: {} }) };
  });
}

export function matchShortcut(e) {
  const key = e.key;
  const alt = !!e.alt;
  const ctrl = !!e.ctrl;
  const shift = !!e.shift;
  const inField = !!e.inField;
  if (alt && !ctrl && !shift && (key === "w" || key === "W")) return "fechar";
  if (ctrl && !alt && !shift && (key === "s" || key === "S")) return "salvar";
  if (ctrl && !alt && !shift && key === "k") return "paleta";
  if (ctrl && !alt && !shift && key === "Enter") return "salvar-fechar";
  if (!ctrl && !alt && key === "Escape") return "esc";
  if (!ctrl && !alt && !shift && key === "F4") return "lookup";
  if (!ctrl && !alt && key === "F6") return shift ? "regiao-anterior" : "regiao-proxima";
  if (alt && shift && !ctrl && (key === "ArrowLeft" || key === "Left")) return "encaixar-esquerda";
  if (alt && shift && !ctrl && (key === "ArrowRight" || key === "Right")) return "encaixar-direita";
  if (alt && shift && !ctrl && (key === "ArrowUp" || key === "Up")) return "maximizar";
  if (alt && shift && !ctrl && (key === "ArrowDown" || key === "Down")) return "minimizar";
  if (alt && !ctrl && !shift && /^[1-9]$/.test(key)) return `barra-${key}`;
  if (alt && !ctrl && !shift && key === "PageDown") return "proxima";
  if (alt && !ctrl && !shift && key === "PageUp") return "anterior";
  if (ctrl && !alt && !shift && key === "Tab") return "proxima";
  if (ctrl && !alt && shift && key === "Tab") return "anterior";
  if (ctrl && !alt && !shift && key === "/") return "atalhos";
  if (inField) return null;
  if (!ctrl && !alt && (key === "ArrowDown" || key === "Down")) return "grade-baixo";
  if (!ctrl && !alt && (key === "ArrowUp" || key === "Up")) return "grade-cima";
  if (!ctrl && !alt && !shift && (key === " " || key === "Space")) return "grade-consultar";
  if (!ctrl && !alt && !shift && (key === "Enter" || key === "F2")) return "grade-alterar";
  return null;
}

export function gridMove(index, count, action) {
  if (count <= 0) return -1;
  const i = index == null || index < 0 ? -1 : index;
  if (action === "grade-baixo") return Math.min(count - 1, i + 1);
  if (action === "grade-cima") return Math.max(0, i < 0 ? 0 : i - 1);
  return i;
}

export function snapEdgeAt(x, y, area) {
  const width = area?.width || 0;
  if (y <= SNAP_PX) return "top";
  if (x <= SNAP_PX) return "left";
  if (width && x >= width - SNAP_PX) return "right";
  return null;
}

export function applySnap(state, id, edge) {
  if (edge === "top") return toggleMaximize(state, id);
  if (edge !== "left" && edge !== "right") return state;
  const half = Math.max(MIN_W, Math.floor((state.area?.width || 1366) / 2));
  const ah = state.area?.height || 720;
  const height = Math.max(Math.min(MIN_H, ah), ah - WINDOW_AREA_PAD);
  return {
    ...state,
    activeWindowId: id,
    windows: state.windows.map((w) => {
      if (w.id !== id) return w;
      const restoreBounds = w.restoreBounds || { x: w.x, y: w.y, width: w.width, height: w.height };
      return clampWindow(
        {
          ...w,
          maximized: false,
          minimized: false,
          x: edge === "left" ? 0 : Math.max(0, (state.area?.width || half * 2) - half),
          y: 0,
          width: half,
          height,
          restoreBounds,
        },
        state.area,
      );
    }),
  };
}

export function cycleRegion(current, direction) {
  const i = Math.max(0, REGIOES.indexOf(current));
  const step = direction < 0 ? -1 : 1;
  return REGIOES[(i + step + REGIOES.length) % REGIOES.length];
}

export function barItems(state) {
  return groupBarItems(state).items;
}

export function focusBarIndex(state, n) {
  const item = barItems(state)[n - 1];
  if (!item) return state;
  return item.type === "tab" ? focusTab(state, item.id) : focusWindow(state, item.id);
}

export function cycleActive(state, dir) {
  const items = barItems(state);
  if (!items.length) return state;
  const currentId = state.activeWindowId || state.activeTabId;
  let i = items.findIndex((it) => it.id === currentId);
  if (i < 0) i = 0;
  const next = items[(i + (dir < 0 ? -1 : 1) + items.length) % items.length];
  return next.type === "tab" ? focusTab(state, next.id) : focusWindow(state, next.id);
}

export function chipsFrom(filters) {
  return Object.entries(filters || {})
    .filter(([, value]) => value != null && value !== "" && value !== false && value !== "Todas" && value !== "Todos")
    .map(([key, value]) => ({ key, value: String(value) }));
}

export function withoutChip(filters, key) {
  const next = { ...(filters || {}) };
  delete next[key];
  return next;
}

export function parseDataBr(text) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(text || "").trim());
  if (!m) return null;
  const dia = Number(m[1]);
  const mes = Number(m[2]);
  const ano = Number(m[3]);
  const dt = new Date(Date.UTC(ano, mes - 1, dia));
  if (dt.getUTCFullYear() !== ano || dt.getUTCMonth() !== mes - 1 || dt.getUTCDate() !== dia) return null;
  return { dia, mes, ano, iso: `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}` };
}

export function formatDataBr(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  if (!m) return "";
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function validationItems(campos, abas = {}) {
  const items = Object.entries(campos || {}).map(([field, message]) => ({
    field,
    message: String(message),
    tab: abas[field] || "Geral",
    id: field,
  }));
  const text = items.length
    ? `Corrija ${items.length} ${items.length === 1 ? "campo" : "campos"}: ${items.map((i) => `${i.field} (${i.tab})`).join(", ")}`
    : "";
  return { count: items.length, items, firstId: items[0]?.id ?? null, text };
}

const ALERTA_META = {
  OS_ATRASADA: { grupo: "Operações/Serviços", regra: "OS abertas com prazo de solução já passado" },
  CONTRATO_VENCENDO: { grupo: "Contratos", regra: "Contratos com vigência a vencer" },
  CONTRATO_REAJUSTE: { grupo: "Contratos", regra: "Reajuste de contrato no período" },
  CERTIFICADO_VENCIDO: { grupo: "Certificados e qualidade", regra: "Certificado vencido" },
  CERTIFICADO_A_VENCER: { grupo: "Certificados e qualidade", regra: "Certificado a vencer" },
  PADRAO_CERTIFICADO: { grupo: "Certificados e qualidade", regra: "Certificado de padrão fora da validade" },
  NC_ESCALONADA: { grupo: "Comunicação", regra: "Não conformidade escalonada" },
  PLANO_A_VENCER: { grupo: "Operações/Serviços", regra: "Plano de manutenção a vencer" },
  PLANO_ATRASADO: { grupo: "Operações/Serviços", regra: "Plano de manutenção atrasado" },
  EQUIPAMENTO: { grupo: "Equipamentos", regra: "Equipamento exige atenção" },
  PRODUTO: { grupo: "Produtos", regra: "Produto de estoque abaixo do mínimo" },
};

export function alertaMeta(tipo) {
  return ALERTA_META[tipo] || { grupo: "Operações/Serviços", regra: "Alerta do sistema" };
}

/** Rótulos consolidados por tipo (N45) — evita dezenas de linhas iguais no sino. */
const ALERTA_TITULO_GRUPO = {
  OS_ATRASADA: (n) => (n === 1 ? "1 OS atrasada" : `${n} OS atrasadas`),
  CONTRATO_VENCENDO: (n) => (n === 1 ? "1 contrato a vencer" : `${n} contratos a vencer`),
  CONTRATO_REAJUSTE: (n) => (n === 1 ? "1 reajuste de contrato" : `${n} reajustes de contrato`),
  CERTIFICADO_VENCIDO: (n) => (n === 1 ? "1 certificado vencido" : `${n} certificados vencidos`),
  CERTIFICADO_A_VENCER: (n) => (n === 1 ? "1 certificado a vencer" : `${n} certificados a vencer`),
  PADRAO_CERTIFICADO: (n) => (n === 1 ? "1 padrão fora da validade" : `${n} padrões fora da validade`),
  NC_ESCALONADA: (n) => (n === 1 ? "1 não conformidade escalonada" : `${n} não conformidades escalonadas`),
  PLANO_A_VENCER: (n) => (n === 1 ? "1 plano a vencer" : `${n} planos a vencer`),
  PLANO_ATRASADO: (n) => (n === 1 ? "1 plano atrasado" : `${n} planos atrasados`),
};

const ALERTA_HREF_GRUPO = {
  OS_ATRASADA: "/os?atrasada=1",
  CONTRATO_VENCENDO: "/contratos",
  CONTRATO_REAJUSTE: "/contratos",
  CERTIFICADO_VENCIDO: "/equipamentos",
  CERTIFICADO_A_VENCER: "/equipamentos",
  PADRAO_CERTIFICADO: "/instrumentos-padroes",
  NC_ESCALONADA: "/dashboard",
  PLANO_A_VENCER: "/gestao/planos-manutencao/previstas",
  PLANO_ATRASADO: "/gestao/planos-manutencao/previstas",
};

function consolidarPorAssunto(list) {
  const byTipo = new Map();
  const semTipo = [];
  for (const item of list || []) {
    const tipo = item.tipo || "";
    if (!tipo || !ALERTA_TITULO_GRUPO[tipo]) {
      semTipo.push({ ...item, count: 1, consolidado: false, membros: [item] });
      continue;
    }
    if (!byTipo.has(tipo)) byTipo.set(tipo, []);
    byTipo.get(tipo).push(item);
  }
  const out = [];
  for (const [tipo, membros] of byTipo) {
    const meta = alertaMeta(tipo);
    const n = membros.length;
    const tituloFn = ALERTA_TITULO_GRUPO[tipo];
    out.push({
      ...membros[0],
      id: `grupo-${tipo}`,
      tipo,
      titulo: tituloFn(n),
      detalhe: n === 1 ? membros[0].detalhe : `${n} alertas do mesmo assunto`,
      href: ALERTA_HREF_GRUPO[tipo] || membros[0].href || "/",
      regra: meta.regra,
      grupo: meta.grupo,
      count: n,
      consolidado: n > 1,
      membros,
      severidade: membros.some((m) => m.severidade === "danger")
        ? "danger"
        : membros.some((m) => m.severidade === "warning")
          ? "warning"
          : membros[0].severidade || "info",
    });
  }
  return [...out, ...semTipo];
}

export function groupAlerts(items) {
  const order = ["Operações/Serviços", "Contratos", "Equipamentos", "Produtos", "Certificados e qualidade", "Comunicação"];
  const map = new Map();
  for (const item of items || []) {
    const meta = item.grupo && item.regra ? { grupo: item.grupo, regra: item.regra } : alertaMeta(item.tipo);
    const row = { ...item, grupo: meta.grupo, regra: item.regra || meta.regra };
    if (!map.has(row.grupo)) map.set(row.grupo, []);
    map.get(row.grupo).push(row);
  }
  const groups = [];
  for (const grupo of order) {
    if (map.has(grupo)) {
      const raw = map.get(grupo);
      const consolidated = consolidarPorAssunto(raw);
      groups.push({ grupo, items: consolidated, total: raw.length });
    }
  }
  for (const [grupo, list] of map) {
    if (!order.includes(grupo)) {
      const consolidated = consolidarPorAssunto(list);
      groups.push({ grupo, items: consolidated, total: list.length });
    }
  }
  return { groups, total: groups.reduce((n, g) => n + g.total, 0) };
}

export const MENU_COMANDOS = [
  { group: "Menu", label: "Ordens de Serviço", hint: "Ordens de Serviço", href: "/os", kind: "menu" },
  { group: "Menu", label: "Equipamentos", hint: "Equipamentos", href: "/equipamentos", kind: "menu" },
  { group: "Menu", label: "Planos de Manutenção", hint: "Gestão da Manutenção", href: "/gestao/planos-manutencao", kind: "menu" },
  { group: "Menu", label: "Início", hint: "Dashboard", href: "/dashboard", kind: "menu" },
  { group: "Relatório", label: "Relatórios de equipamentos", hint: "Equipamentos · Relatórios", href: "/equipamentos/relatorios", kind: "relatorio" },
];

export function filterPalette(entries, query) {
  const q = String(query || "").trim().toLowerCase();
  if (q.length < 2) return [];
  return (entries || [])
    .filter((e) => `${e.group} ${e.label} ${e.hint || ""}`.toLowerCase().includes(q))
    .slice(0, 20);
}

export function lookupSugestoes(items, query, limit = 8) {
  const q = String(query || "").trim().toLowerCase();
  if (q.length < 2) return [];
  const out = [];
  for (const item of items || []) {
    const codigo = String(item.codigo ?? item.tag ?? "");
    const descricao = String(item.descricao ?? item.nome ?? "");
    if (!`${codigo} ${descricao}`.toLowerCase().includes(q)) continue;
    out.push({
      id: item.id ?? null,
      codigo,
      descricao,
      rotulo: `${codigo} — ${descricao}`,
    });
    if (out.length >= limit) break;
  }
  return out;
}

export function destacarTrecho(texto, query) {
  const source = String(texto ?? "");
  const q = String(query || "").trim();
  if (q.length < 2) return [{ t: source, hit: false }];
  const i = source.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return [{ t: source, hit: false }];
  return [
    { t: source.slice(0, i), hit: false },
    { t: source.slice(i, i + q.length), hit: true },
    { t: source.slice(i + q.length), hit: false },
  ].filter((p) => p.t);
}

export function lookupTecla(index, count, key) {
  const i = Number.isInteger(index) ? index : -1;
  if (key === "Escape") return { index: -1, acao: "fechar" };
  if (!count || count <= 0) return { index: -1, acao: "nenhuma" };
  if (key === "ArrowDown") return { index: Math.min(count - 1, i + 1), acao: "mover" };
  if (key === "ArrowUp") return { index: i <= 0 ? 0 : i - 1, acao: "mover" };
  if ((key === "Enter" || key === "Tab") && i >= 0 && i < count) return { index: i, acao: "escolher" };
  return { index: i, acao: "nenhuma" };
}

export function formatarLinhaAuditoria(row) {
  if (!row || typeof row !== "object") return "";
  if (Array.isArray(row.alteracoes)) {
    return row.alteracoes.map((item) => formatarLinhaAuditoria(item)).filter(Boolean).join(" · ");
  }
  const anterior = row.valorAnterior ?? row.de;
  const novo = row.valorNovo ?? row.para;
  if (row.campo && (anterior != null || novo != null)) {
    const a = anterior == null || anterior === "" ? "—" : String(anterior);
    const b = novo == null || novo === "" ? "—" : String(novo);
    return `${row.campo}: ${a} → ${b}`;
  }
  return row.justificativa || row.resumo || "";
}

export function groupBarItems(state) {
  const items = [
    ...state.tabs
      .filter((t) => !t.detached)
      .map((t) => ({ type: "tab", id: t.id, module: t.module || "Geral", title: t.title })),
    ...state.windows.map((w) => ({ type: "window", id: w.id, module: moduleOfWindow(w), title: w.title })),
  ];
  if (items.length <= SOFT_LIMIT) return { grouped: false, items, groups: [] };
  const map = new Map();
  for (const item of items) {
    if (!map.has(item.module)) map.set(item.module, []);
    map.get(item.module).push(item);
  }
  return { grouped: true, items, groups: [...map.entries()].map(([module, list]) => ({ module, list })) };
}
