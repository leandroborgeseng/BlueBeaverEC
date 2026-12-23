"use client";

import { create } from "zustand";
import * as L from "./workspace-logic.mjs";
import type {
  FloatingWin,
  OpenTabInput,
  OpenWindowInput,
  RecordMode,
  WindowKind,
  WorkspaceData,
} from "./workspace-logic.mjs";

export type { FloatingWin, RecordMode, WindowKind, WorkspaceTab } from "./workspace-logic.mjs";

type Store = WorkspaceData & {
  openTab: (input: OpenTabInput) => void;
  focusTab: (id: string) => void;
  closeTab: (id: string) => void;
  requestCloseTab: (id: string) => void;
  dismissTabClose: (id: string) => void;
  open: (input: OpenWindowInput) => void;
  focus: (id: string) => void;
  close: (id: string) => void;
  requestClose: (id: string) => void;
  dismissWindowClose: (id: string) => void;
  minimize: (id: string) => void;
  restore: (id: string) => void;
  toggleMaximize: (id: string) => void;
  move: (id: string, x: number, y: number) => void;
  resize: (id: string, patch: { x?: number; y?: number; width?: number; height?: number }) => void;
  toggleMode: (id: string) => void;
  setMode: (id: string, mode: RecordMode) => void;
  setDirty: (id: string, dirty: boolean, dirtyCount?: number) => void;
  update: (id: string, patch: Partial<Pick<FloatingWin, "title" | "key" | "payload" | "dirty" | "dirtyCount">>) => void;
  confirmPending: () => void;
  cancelPending: () => void;
  setSplit: (split: WorkspaceData["split"]) => void;
  detachTab: (id: string) => void;
  dockWindow: (id: string) => void;
  setArea: (area: { width: number; height: number }) => void;
  setPaneScroll: (key: string, scrollTop: number) => void;
  writeDraft: (ownerKey: string, fields: Record<string, unknown>, meta?: { at?: number; version?: number | null }) => void;
  discardDraft: (key: string) => void;
  resolveClose: (id: string, action: "salvar" | "descartar" | "cancelar") => void;
  clearSaveRequest: () => void;
  applySnap: (id: string, edge: string) => void;
  focusBarIndex: (n: number) => void;
  cycleActive: (dir: number) => void;
  replaceState: (data: WorkspaceData) => void;
};

function dataOf(s: Store): WorkspaceData {
  return {
    tabs: s.tabs,
    activeTabId: s.activeTabId,
    windows: s.windows,
    activeWindowId: s.activeWindowId,
    zTop: s.zTop,
    pending: s.pending,
    split: s.split,
    area: s.area,
    scrolls: s.scrolls,
    drafts: s.drafts,
    saveRequest: s.saveRequest,
  };
}

export const useWorkspaceStore = create<Store>((set) => ({
  ...L.createState(),
  openTab: (input) => set((s) => L.openTab(dataOf(s), input)),
  focusTab: (id) => set((s) => L.focusTab(dataOf(s), id)),
  closeTab: (id) => set((s) => L.closeTab(dataOf(s), id)),
  requestCloseTab: (id) => set((s) => L.requestCloseTab(dataOf(s), id)),
  dismissTabClose: (id) => set((s) => L.dismissTabClose(dataOf(s), id)),
  open: (input) => set((s) => L.openWindow(dataOf(s), input).state),
  focus: (id) => set((s) => L.focusWindow(dataOf(s), id)),
  close: (id) => set((s) => L.closeWindow(dataOf(s), id)),
  requestClose: (id) => set((s) => L.requestCloseWindow(dataOf(s), id)),
  dismissWindowClose: (id) => set((s) => L.dismissWindowClose(dataOf(s), id)),
  minimize: (id) => set((s) => L.minimizeWindow(dataOf(s), id)),
  restore: (id) => set((s) => L.focusWindow(dataOf(s), id)),
  toggleMaximize: (id) => set((s) => L.toggleMaximize(dataOf(s), id)),
  move: (id, x, y) => set((s) => L.moveWindow(dataOf(s), id, x, y)),
  resize: (id, patch) => set((s) => L.resizeWindow(dataOf(s), id, patch)),
  toggleMode: (id) => set((s) => L.toggleMode(dataOf(s), id)),
  setMode: (id, mode) => set((s) => L.setMode(dataOf(s), id, mode)),
  setDirty: (id, dirty, dirtyCount) => set((s) => L.setDirty(dataOf(s), id, dirty, dirtyCount)),
  update: (id, patch) => set((s) => L.updateWindow(dataOf(s), id, patch)),
  confirmPending: () => set((s) => L.confirmPending(dataOf(s)).state),
  cancelPending: () => set((s) => L.cancelPending(dataOf(s))),
  setSplit: (split) => set((s) => L.setSplit(dataOf(s), split)),
  detachTab: (id) => set((s) => L.detachTab(dataOf(s), id).state),
  dockWindow: (id) => set((s) => L.dockWindow(dataOf(s), id)),
  setArea: (area) => set((s) => L.setArea(dataOf(s), area)),
  setPaneScroll: (key, scrollTop) => set((s) => L.setPaneScroll(dataOf(s), key, scrollTop)),
  writeDraft: (ownerKey, fields, meta) => set((s) => L.writeDraft(dataOf(s), ownerKey, fields, meta)),
  discardDraft: (key) => set((s) => L.discardDraft(dataOf(s), key)),
  resolveClose: (id, action) => set((s) => L.resolveClose(dataOf(s), id, action)),
  clearSaveRequest: () => set((s) => L.clearSaveRequest(dataOf(s))),
  applySnap: (id, edge) => set((s) => L.applySnap(dataOf(s), id, edge)),
  focusBarIndex: (n) => set((s) => L.focusBarIndex(dataOf(s), n)),
  cycleActive: (dir) => set((s) => L.cycleActive(dataOf(s), dir)),
  replaceState: (data) => set(data),
}));

export const useWindowStore = useWorkspaceStore;
