import assert from "node:assert/strict";
import { test } from "node:test";
import {
  WINDOW_AREA_PAD,
  WINDOW_EDGE_GAP,
  clampWindow,
  createState,
  openWindow,
  resetIds,
  setArea,
  windowClearsBottomBar,
} from "../src/store/workspace-logic.mjs";

function fresh(area) {
  resetIds();
  const s = createState();
  return area ? { ...s, area } : s;
}

const VIEWPORTS = [
  { width: 1366, height: 690 }, // 1366×768 menos chrome aproximado
  { width: 1280, height: 642 }, // 1280×720
  { width: 1024, height: 690 }, // 1024×768
];

for (const area of VIEWPORTS) {
  test(`N05: janela cabe com ≥${WINDOW_EDGE_GAP}px acima da barra em ${area.width}×${area.height}`, () => {
    let s = fresh(area);
    const opened = openWindow(s, {
      kind: "equipamento",
      title: "Equipamento ZZTESTE",
      payload: { tag: "ZZTESTE-01" },
    });
    s = opened.state;
    const win = s.windows[0];
    assert.ok(win.height <= area.height - WINDOW_AREA_PAD);
    assert.ok(windowClearsBottomBar(win, area));
    assert.ok(win.y + win.height <= area.height - WINDOW_EDGE_GAP);
  });
}

test("N05: setArea ao redimensionar reclampa janelas abertas", () => {
  let s = fresh({ width: 1920, height: 1000 });
  s = openWindow(s, {
    kind: "plano",
    title: "Plano ZZTESTE",
    payload: { id: "plano-zz" },
  }).state;
  assert.ok(s.windows[0].height > 400);
  s = setArea(s, { width: 1024, height: 500 });
  const win = s.windows[0];
  assert.ok(win.height <= 500 - WINDOW_AREA_PAD);
  assert.ok(windowClearsBottomBar(win, s.area));
});

test("N05: clampWindow limita altura máxima à área − pad", () => {
  const area = { width: 800, height: 400 };
  const clamped = clampWindow(
    { x: 0, y: 0, width: 900, height: 900, maximized: false },
    area,
  );
  assert.equal(clamped.width, 800);
  assert.equal(clamped.height, 400 - WINDOW_AREA_PAD);
  assert.ok(clamped.y + clamped.height <= area.height - WINDOW_EDGE_GAP);
});
