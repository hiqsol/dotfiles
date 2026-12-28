// Actions keys.json binds but herdr-app has no command for. Draws nothing: the
// layout gives it an empty block, since key commands only reach shown mods.
import { View, div } from "gpui-kit";
import { agents, appHome, focused, hc, layout, nextCommand, notify, openOverlay, panes, readTextFile, run, setShared, shared, spaces, writeTextFile } from "herdr";

// What ctrl-0 and ctrl-shift-0 go back to; the terminal font is in px on screen.
const ZOOM = 1.4, FONT = 16.8;
const RAIL = 44, EXPANDED = 100, WIDTH = 120; // same limits as compact-side

function findNode(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

// Spaces as the sidebar shows and numbers them: a copy of compact-side/order.js, since
// a mod can't import another's files.
function orderedSpaces() {
  const saved = shared("machines.order"), order = Array.isArray(saved) ? saved : [];
  const rank = name => { const i = order.indexOf(name); return i < 0 ? (name ? order.length : -1) : i; };
  return [...spaces()].sort((a, b) => {
    const x = a.machine ?? "", y = b.machine ?? "";
    return rank(x) - rank(y) || x.localeCompare(y);
  });
}

export default class ExtraKeys extends View {
  init(_props, cx) {
    this.recent = []; // focused panes, latest first
    cx.spawn(async () => {
      for (;;) {
        const command = await nextCommand();
        try { await this.act(command); }
        catch (e) { notify({ title: `extra-keys.${command} failed`, body: String(e?.message ?? e), level: "error" }); }
      }
    });
  }

  act(command) {
    const number = /^space-([1-9])$/.exec(command)?.[1];
    if (number) return this.space(Number(number) - 1);
    switch (command) {
      case "last-pane": return this.lastPane();
      case "next-pane": return this.cycle(1);
      case "prev-pane": return this.cycle(-1);
      case "next-space": return this.stepSpace(1);
      case "prev-space": return this.stepSpace(-1);
      case "attention": return this.attention();
      case "sidebar": return this.sidebar();
      case "worktree": return this.worktree();
      case "web-page": return this.webPage();
      case "lazygit": return this.popup(["lazygit"]);
      case "fullscreen": return globalThis.window.toggle_fullscreen();
      case "font-up": return this.fonts(0, 1);
      case "font-down": return this.fonts(0, -1);
      case "font-reset": return this.fonts(0, 0);
      case "ui-up": return this.fonts(1);
      case "ui-down": return this.fonts(-1);
      case "ui-reset": return this.fonts(0);
      case "cancel": return; // swallows Escape after the prefix
      default: throw new Error("unknown command");
    }
  }

  // The app's zoom scales terminals too, so the interface's size is the zoom with the terminals'
  // font set against it. With `font`, the terminals' only. A step of 0 goes back to normal.
  async fonts(ui, font) {
    const path = `${appHome()}/settings.json`, text = await readTextFile(path);
    const person = JSON.parse(text ?? "{}");
    const zoom = person.zoom ?? 1;
    let size = (person.font_size ?? 14) * zoom, next = zoom;
    if (font !== undefined) size = font ? Math.round(size + font) : FONT;
    else next = ui ? Math.min(3, Math.max(0.5, Math.round(zoom * 10 + ui) / 10)) : ZOOM;
    person.zoom = next;
    person.font_size = Math.min(72, Math.max(6, Math.round(size / next * 1000) / 1000));
    await writeTextFile(path, JSON.stringify(person, null, 2) + (text?.endsWith("\n") ? "\n" : ""), text);
  }

  // Back and forth between two panes, across tabs and spaces.
  lastPane() {
    const open = new Set(panes().map(p => p.pane));
    const pane = this.recent.find(p => p !== focused()?.pane && open.has(p));
    if (pane) run("pane.focus", { pane });
  }

  cycle(step) {
    const at = focused();
    const list = panes().filter(p => p.tab === at?.tab);
    const i = list.findIndex(p => p.pane === at.pane);
    if (i >= 0 && list.length > 1) run("pane.focus", { pane: list[(i + step + list.length) % list.length].pane });
  }

  // By the numbers in the sidebar: space.select counts in the app's own machine order.
  space(index) {
    const space = orderedSpaces()[index];
    if (space) run("space.select", { id: space.id });
  }

  stepSpace(step) {
    const list = orderedSpaces(), i = list.findIndex(s => s.active);
    if (i >= 0 && list.length > 1) this.space((i + step + list.length) % list.length);
  }

  // The agent that needs you, else the one that finished last.
  attention() {
    const latest = status => agents().filter(a => a.status === status).sort((a, b) => b.seq - a.seq)[0];
    const agent = latest("blocked") ?? latest("done");
    if (agent) run("agent.focus", { terminal: agent.address });
  }

  // Rail <-> full sidebar (layout.toggle would hide it completely).
  sidebar() {
    const node = findNode(layout(), "sidebar");
    if (!node) return;
    const rail = node.hidden || (node.size?.px ?? 0) < EXPANDED;
    const key = JSON.stringify(["sidebar.width", shared("layout")]), saved = shared(key);
    if (!rail) setShared(key, node.size.px);
    if (node.hidden) run("layout.show", { id: "sidebar" });
    run("layout.resize", { id: "sidebar", px: rail ? (saved >= EXPANDED ? saved : WIDTH) : RAIL });
  }

  worktree() {
    const space = focused()?.space;
    if (space) openOverlay({ mod: "worktree", kind: "dialog", width: 440, height: 260, props: { space, action: "new" } });
  }

  // As the "+" menu does it (compact-new): the mod finds its tab by the key in the name.
  webPage() {
    const key = Math.random().toString(36).slice(2, 10);
    run("tab.new", { space: spaces().find(s => s.active)?.id, name: `web-${key}`, mod: "web-page", props: { key } });
  }

  // A program over the window in the focused terminal's folder, on its machine.
  async popup(argv) {
    const at = focused(), machine = at?.terminal?.includes("/") ? at.terminal.split("/")[0] : null;
    const r = await hc(["run", "--json", "--bg", "--no-parent", "--rm",
      ...(machine ? ["--on", machine] : []), ...(at?.cwd ? ["--cwd", at.cwd] : []), "--", ...argv]);
    if (r.code !== 0) throw new Error(r.stderr.trim() || r.stdout.trim());
    const out = JSON.parse(r.stdout), terminal = out.address ?? out.terminal?.address ?? out.terminal;
    if (typeof terminal !== "string") throw new Error(`no terminal in: ${r.stdout.slice(0, 200)}`);
    openOverlay({ kind: "dialog", modal: true, width: 0.9, height: 0.9,
      layout: { id: "popup", type: "block", content: { terminal } } });
  }

  render() {
    const pane = focused()?.pane;
    if (pane && pane !== this.recent[0]) this.recent = [pane, ...this.recent.filter(p => p !== pane)].slice(0, 50);
    return div();
  }
}
