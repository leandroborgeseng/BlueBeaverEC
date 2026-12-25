export const HARD_LIMIT: number;
export const SOFT_LIMIT: number;
export const CASCADE: number;
export const MIN_W: number;
export const MIN_H: number;
export const TITLE_VISIBLE: number;
export const WINDOW_EDGE_GAP: number;
export const WINDOW_AREA_PAD: number;

export type RecordMode = "consultar" | "alterar";

export type WindowKind =
  | "equipamento"
  | "os"
  | "laudo"
  | "contrato"
  | "fabricante"
  | "modelo"
  | "fornecedor"
  | "colaborador"
  | "procedimento"
  | "padrao"
  | "plano"
  | "log"
  | "propriedades"
  | "aba";

export interface WorkspaceTab {
  id: string;
  key: string;
  title: string;
  href: string;
  module: string;
  dirty: boolean;
  dirtyCount: number;
  mounted: boolean;
  detached: boolean;
  askClose: boolean;
}

export interface FloatingWin {
  id: string;
  key: string;
  kind: WindowKind;
  title: string;
  minimized: boolean;
  maximized: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  z: number;
  mode: RecordMode;
  dirty: boolean;
  dirtyCount: number;
  ownerId: string | null;
  returnFocusId: string | null;
  payload: Record<string, unknown> | null;
  restoreBounds: { x: number; y: number; width: number; height: number } | null;
  askClose: boolean;
}

export interface PendingOpen {
  input: OpenWindowInput;
  closableId: string | null;
  closableTitle: string | null;
}

export interface DraftRecord {
  fields: Record<string, string>;
  at: number;
  version: number | null;
}

export interface WorkspaceData {
  tabs: WorkspaceTab[];
  activeTabId: string | null;
  windows: FloatingWin[];
  activeWindowId: string | null;
  zTop: number;
  pending: PendingOpen | null;
  split: { leftId: string; rightId: string; ratio: number } | null;
  area: { width: number; height: number };
  scrolls: Record<string, number>;
  drafts: Record<string, DraftRecord>;
  saveRequest: { id: string; closeAfter: boolean } | null;
}

export interface OpenTabInput {
  key: string;
  title: string;
  href?: string;
  module?: string;
}

export interface OpenWindowInput {
  kind: WindowKind;
  title: string;
  key?: string;
  payload?: Record<string, unknown> | null;
  mode?: RecordMode;
  ownerId?: string | null;
  returnFocusId?: string | null;
}

export interface OpenWindowResult {
  state: WorkspaceData;
  blocked: boolean;
  window: FloatingWin | null;
}

export function resetIds(): void;
export function createState(): WorkspaceData;
export function recordKey(kind: WindowKind | string, payload: Record<string, unknown> | null | undefined): string | null;
export function isRecordKind(kind: string): boolean;
export function moduleOfWindow(win: FloatingWin): string;
export function mountedPanes(state: WorkspaceData): WorkspaceTab[];
export function openTab(state: WorkspaceData, input: OpenTabInput): WorkspaceData;
export function focusTab(state: WorkspaceData, id: string): WorkspaceData;
export function closeTab(state: WorkspaceData, id: string): WorkspaceData;
export function requestCloseTab(state: WorkspaceData, id: string): WorkspaceData;
export function dismissTabClose(state: WorkspaceData, id: string): WorkspaceData;
export function setSplit(state: WorkspaceData, split: WorkspaceData["split"]): WorkspaceData;
export function clampWindow(win: FloatingWin, area: { width: number; height: number }): FloatingWin;
export function openWindow(state: WorkspaceData, input: OpenWindowInput): OpenWindowResult;
export function confirmPending(state: WorkspaceData): OpenWindowResult;
export function cancelPending(state: WorkspaceData): WorkspaceData;
export function closeWindow(state: WorkspaceData, id: string): WorkspaceData;
export function requestCloseWindow(state: WorkspaceData, id: string): WorkspaceData;
export function dismissWindowClose(state: WorkspaceData, id: string): WorkspaceData;
export function dockWindow(state: WorkspaceData, id: string): WorkspaceData;
export function detachTab(state: WorkspaceData, tabId: string): OpenWindowResult;
export function focusWindow(state: WorkspaceData, id: string): WorkspaceData;
export function minimizeWindow(state: WorkspaceData, id: string): WorkspaceData;
export function toggleMaximize(state: WorkspaceData, id: string): WorkspaceData;
export function moveWindow(state: WorkspaceData, id: string, x: number, y: number): WorkspaceData;
export function resizeWindow(
  state: WorkspaceData,
  id: string,
  patch: { x?: number; y?: number; width?: number; height?: number },
): WorkspaceData;
export function setMode(state: WorkspaceData, id: string, mode: RecordMode): WorkspaceData;
export function toggleMode(state: WorkspaceData, id: string): WorkspaceData;
export function setDirty(state: WorkspaceData, id: string, dirty: boolean, dirtyCount?: number): WorkspaceData;
export function setArea(state: WorkspaceData, area: { width: number; height: number }): WorkspaceData;
export function updateWindow(
  state: WorkspaceData,
  id: string,
  patch: Partial<Pick<FloatingWin, "title" | "payload">>,
): WorkspaceData;
export const SNAP_PX: number;
export const DRAFT_TTL_MS: number;
export const REGIOES: string[];
export function setPaneScroll(state: WorkspaceData, key: string, scrollTop: number): WorkspaceData;
export function writeDraft(
  state: WorkspaceData,
  ownerKey: string,
  fields: Record<string, unknown>,
  meta?: { at?: number; version?: number | null },
): WorkspaceData;
export function discardDraft(state: WorkspaceData, key: string): WorkspaceData;
export function resolveClose(state: WorkspaceData, id: string, action: "salvar" | "descartar" | "cancelar"): WorkspaceData;
export function clearSaveRequest(state: WorkspaceData): WorkspaceData;
export function sessionKey(userId: string, estabId: string): string;
export function snapshotSession(state: WorkspaceData, now?: number): Record<string, unknown>;
export function restoreSession(
  snapshot: Record<string, unknown> | null,
  opts?: { now?: number; skipped?: number },
): { state: WorkspaceData; notice: string | null; skipped: number; draftsOffered: Array<{ key: string; at: number }> };
export function clearDraftsInStorage(
  entries: Array<{ key: string; value: string }>,
  userId: string,
): Array<{ key: string; value: string }>;
export function matchShortcut(e: {
  key: string;
  alt?: boolean;
  ctrl?: boolean;
  shift?: boolean;
  inField?: boolean;
}): string | null;
export function gridMove(index: number | null, count: number, action: string): number;
export function snapEdgeAt(x: number, y: number, area: { width: number; height?: number }): "top" | "left" | "right" | null;
export function windowClearsBottomBar(win: FloatingWin, area: { width: number; height: number }): boolean;
export function isNewRecord(win: FloatingWin): boolean;
export function modeBadgeLabel(win: FloatingWin): "CONSULTAR" | "ALTERAR" | "NOVO" | null;
export function windowAriaLabel(win: FloatingWin): string;
export function applySnap(state: WorkspaceData, id: string, edge: string): WorkspaceData;
export function cycleRegion(current: string, direction: number): string;
export function barItems(state: WorkspaceData): Array<{ type: string; id: string; module: string; title: string }>;
export function focusBarIndex(state: WorkspaceData, n: number): WorkspaceData;
export function cycleActive(state: WorkspaceData, dir: number): WorkspaceData;
export function chipsFrom(filters: object): Array<{ key: string; value: string }>;
export function withoutChip<T extends object>(filters: T, key: string): T;
export function parseDataBr(text: string): { dia: number; mes: number; ano: number; iso: string } | null;
export function formatDataBr(iso: string): string;
export function validationItems(
  campos: object,
  abas?: Record<string, string>,
): { count: number; items: Array<{ field: string; message: string; tab: string; id: string }>; firstId: string | null; text: string };
export function alertaMeta(tipo: string): { grupo: string; regra: string };
export function groupAlerts<T extends { tipo?: string; grupo?: string; regra?: string; titulo?: string; href?: string }>(items: T[]): {
  groups: Array<{
    grupo: string;
    items: Array<
      T & {
        grupo: string;
        regra: string;
        count?: number;
        consolidado?: boolean;
        membros?: T[];
        titulo?: string;
        href?: string;
      }
    >;
    total: number;
  }>;
  total: number;
};
export const MENU_COMANDOS: Array<{ group: string; label: string; hint: string; href: string; kind: string }>;
export function filterPalette<T extends { group: string; label: string; hint?: string }>(entries: T[], query: string): T[];
export function lookupSugestoes(
  items: Array<{ id?: string | null; codigo?: string; tag?: string; descricao?: string; nome?: string }>,
  query: string,
  limit?: number,
): Array<{ id: string | null; codigo: string; descricao: string; rotulo: string }>;
export function destacarTrecho(texto: string, query: string): Array<{ t: string; hit: boolean }>;
export function lookupTecla(
  index: number,
  count: number,
  key: string,
): { index: number; acao: "mover" | "fechar" | "escolher" | "nenhuma" };
export function formatarLinhaAuditoria(row: object | null | undefined): string;
export function groupBarItems(state: WorkspaceData): {
  grouped: boolean;
  items: Array<{ type: string; id: string; module: string; title: string }>;
  groups: Array<{ module: string; list: Array<{ type: string; id: string; module: string; title: string }> }>;
};
