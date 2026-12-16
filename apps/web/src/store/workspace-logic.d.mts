export const HARD_LIMIT: number;
export const SOFT_LIMIT: number;
export const CASCADE: number;
export const MIN_W: number;
export const MIN_H: number;
export const TITLE_VISIBLE: number;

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

export interface WorkspaceData {
  tabs: WorkspaceTab[];
  activeTabId: string | null;
  windows: FloatingWin[];
  activeWindowId: string | null;
  zTop: number;
  pending: PendingOpen | null;
  split: { leftId: string; rightId: string; ratio: number } | null;
  area: { width: number; height: number };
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
export function groupBarItems(state: WorkspaceData): {
  grouped: boolean;
  items: Array<{ type: string; id: string; module: string; title: string }>;
  groups: Array<{ module: string; list: Array<{ type: string; id: string; module: string; title: string }> }>;
};
