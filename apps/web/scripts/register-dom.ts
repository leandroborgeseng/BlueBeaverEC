import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost/",
  pretendToBeVisual: true,
});

const w = dom.window;

function define(name: string, value: unknown) {
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}

define("window", w);
define("self", w);
define("document", w.document);
define("navigator", w.navigator);
define("HTMLElement", w.HTMLElement);
define("HTMLInputElement", w.HTMLInputElement);
define("HTMLTextAreaElement", w.HTMLTextAreaElement);
define("HTMLSelectElement", w.HTMLSelectElement);
define("Element", w.Element);
define("Node", w.Node);
define("DocumentFragment", w.DocumentFragment);
define("MutationObserver", w.MutationObserver);
define("Event", w.Event);
define("CustomEvent", w.CustomEvent);
define("InputEvent", w.InputEvent);
define("KeyboardEvent", w.KeyboardEvent);
define("getComputedStyle", w.getComputedStyle.bind(w));
define("requestAnimationFrame", (cb: FrameRequestCallback) => w.requestAnimationFrame(cb));
define("cancelAnimationFrame", (id: number) => w.cancelAnimationFrame(id));
define("localStorage", w.localStorage);
define("sessionStorage", w.sessionStorage);
define("IS_REACT_ACT_ENVIRONMENT", true);

w.HTMLElement.prototype.scrollIntoView = () => {};
