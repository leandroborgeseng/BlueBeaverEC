/**
 * Estado puro do workspace (abas + janelas flutuantes).
 * Sem persistência de sessão — isso fica para o PR B.
 */

export const HARD_LIMIT = 20;
export const SOFT_LIMIT = 10;
export const CASCADE = 24;
export const MIN_W = 420;
export const MIN_H = 280;
export const TITLE_VISIBLE = 120;

export const SIZE_BY_KIND = {
  os: { width: 1240, height: 720 },
  equipamento: { width: 920, height: 640 },
  laudo: { width: 900, height: 660 },
  plano: { width: 980, height: 680 },
  log: { width: 780, height: 550 },
  propriedades: { width: 520, height: 480 },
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
  const existing = state.tabs.find((t) => t.key === input.key);
  if (existing) {
    if (state.activeTabId === existing.id && !existing.detached) return state;
    return focusTab(state, existing.id);
  }
  const tab = {
    id: nid("tab"),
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
  const width = Math.min(Math.max(win.width, Math.min(MIN_W, aw)), aw);
  const height = Math.min(Math.max(win.height, Math.min(MIN_H, ah)), ah);
  const minX = TITLE_VISIBLE - width;
  const maxX = Math.max(minX, aw - TITLE_VISIBLE);
  const maxY = Math.max(0, ah - 34);
  const x = Math.min(Math.max(win.x, minX), maxX);
  const y = Math.min(Math.max(win.y, 0), maxY);
  return { ...win, width, height, x, y };
}

export function openWindow(state, input) {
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
    mode: input.mode || "consultar",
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
