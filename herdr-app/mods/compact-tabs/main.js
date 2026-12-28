// A 28 px title bar: numbered tabs, +, Files and Changes, machine and clock,
// window buttons. Based on the shipped `tabs` mod.
import { View, div, svg, image } from "gpui-kit";
import { h_flex, ScrollHandle } from "gpui-base";
import { exec, layout, openOverlay, panes, run, settings, shared, spaces, theme, window } from "herdr";

// Tabs and buttons look HEIGHT high but take clicks over the whole BAR, up to the screen's edge.
const BAR = 28, HEIGHT = 26;
// About what the rest of the bar takes, besides the machine's name.
const REST = 430, DATE = 118, PANELS = 60, TIME = 96;
const DIGIT = 10.5; // a tab number's, in px
// Herdr's bundled fonts (Geist, JetBrains Mono) draw bold as regular in mods.
const BOLD_FONT = "Noto Sans";

function findNode(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

// The app has one generic icon for all shells. zsh.svg is from Simple Icons (CC0);
// fish.svg is our own: the official ASCII-art fish is unreadable this small.
const SHELL_ICONS = { fish: "mods/compact-tabs/fish.svg", zsh: "mods/compact-tabs/zsh.svg" };

function programIcon(program, color) {
  const shell = program?.shell && SHELL_ICONS[program.name];
  const path = shell || program?.icon;
  if (!path) return null;
  return shell || program.tint ? svg(path).size(16).flex_none().text_color(color) : image(path).size(16).flex_none();
}

// Drops a status glyph, keeps a leading bracket or quote.
const clean = s => (s ?? "").replace(/^[^\p{L}\p{N}\p{Ps}\p{Pi}]+/u, "").trim();

// An unnamed tab is called by its agent's live title, else by its program.
function label(tab, lead) {
  const program = lead?.program;
  if (tab.named && tab.name !== program?.name) return tab.name;
  const live = program?.agent ? clean(lead.title) : "";
  const path = /^\W*[~/]/.test(lead?.title ?? "");
  return live && !path && !live.includes("@") && live !== lead.terminal ? live : program?.name ?? "Terminal";
}

const two = n => String(n).padStart(2, "0");
function now() {
  const d = new Date();
  return [`${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`];
}

export default class CompactTabs extends View {
  init(_props, cx) {
    this.pressed = null;
    this.width = 1200;
    this.scroll = ScrollHandle.new();
    this.swipe = { acc: 0, at: 0, last: 0 };
    this.host = "";
    cx.spawn(async cx => {
      const r = await exec("hostname", ["-s"]).catch(() => null);
      this.host = r?.code === 0 ? r.stdout.trim() : "";
      cx.notify();
    });
    // The whole window redraws with it, so not while nobody sees it.
    cx.timer.every(1000, cx => { if (window()?.visible !== false) cx.notify(); });
  }

  // A tab per wheel notch, or per 40 px of touchpad swipe.
  wheel(e) {
    if (e.delta_lines) {
      if (e.delta_lines.y) run(e.delta_lines.y > 0 ? "tab.prev" : "tab.next");
      return;
    }
    const s = this.swipe, at = Date.now();
    if (at - s.at > 250 || e.delta.y * s.acc < 0) s.acc = 0;
    s.at = at;
    s.acc += e.delta.y;
    if (Math.abs(s.acc) < 40 || at - s.last < 100) return;
    s.acc = 0;
    s.last = at;
    run(e.delta.y > 0 ? "tab.prev" : "tab.next");
  }

  render() {
    const t = theme(), w = window(), all = panes();
    const space = spaces().find(s => s.active), tabs = space?.tabs ?? [];
    const active = tabs.findIndex(tab => tab.active);
    if (tabs[active]?.id !== this.selected) {
      this.selected = tabs[active]?.id;
      if (active >= 0) this.scroll.scroll_to_item(active);
    }
    const leadOf = tab => all.find(p => p.tab === tab.id && p.program?.agent) ?? all.find(p => p.tab === tab.id);
    // Every tab stays in sight with its number, icon and status mark. As they get more, names
    // shrink, then the space around them, names go, then the date, the panel buttons, the time.
    const markSize = tab => (tab.zoomed ? 11 : 0) + (tab.status === "working" ? 15 : tab.status === "blocked" || tab.status === "done" ? 8 : 0);
    const bare = tabs.reduce((sum, tab, i) => sum + String(i + 1).length * DIGIT + 16 + markSize(tab), 0);
    const needs = (pad, gap) => bare + tabs.reduce((sum, tab) => sum + pad * 2 + gap * (markSize(tab) ? 3 : 2) + 2, 0);
    let avail = this.width - REST - (space?.machine ?? this.host).length * 11;
    const hidden = {};
    for (const [part, size] of [["date", DATE], ["panels", PANELS], ["time", TIME]]) {
      if (needs(1, 1) <= avail) break;
      hidden[part] = true;
      avail += size;
    }
    // Comfortable while names still get some room, else tighter.
    const [pad, gap] = [[7, 5, 105], [4, 3, 56], [3, 2, 0]].find(([pad, gap, name]) => needs(pad, gap) + tabs.length * name <= avail) ?? (needs(2, 2) <= avail ? [2, 2] : [1, 1]);
    // The longest name that fits: short names stay whole while long ones give way.
    const lengths = tabs.map(tab => label(tab, leadOf(tab)).length * 9.5).sort((a, b) => a - b);
    let room = avail - needs(pad, gap), longest = 240;
    lengths.some((length, i) => {
      longest = Math.min(240, Math.max(0, room / (tabs.length - i)));
      room -= length;
      return length > longest;
    });
    const icons = shared("web-page.icons") ?? {};
    const stop = (_e, cx) => cx.stop_propagation();
    const hover = id => (on, cx) => {
      if (on) this.hovered = id;
      else if (this.hovered === id) this.hovered = null;
      cx.notify();
    };
    const button = (id, icon, tip, action, on = false) => div().id(id).w(28).h(BAR).flex_none().flex().items_center()
      .accessibility_label(tip).tooltip(tip).on_hover(hover(id)).on_mouse_down("left", stop).on_click(action)
      .child(div().w(28).h(HEIGHT).flex().items_center().justify_center().rounded(4).text_color(on || this.hovered === id ? t.foreground : t.dim)
        .when(on, el => el.bg(t.selected)).when(this.hovered === id, el => el.bg(t.hover)).child(svg(icon).size(17)));

    // A click copies, and the text turns green until the clock's next tick or two.
    const [date, time] = now();
    const copyable = (id, text, tip, value) => {
      const copied = this.copied?.id === id && Date.now() - this.copied.at < 1000;
      return div().id(id).cursor_pointer().tooltip(tip)
        .when(copied, el => el.text_color(t.ansi2)).when(!copied, el => el.hover(s => s.text_color(t.foreground)))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => { cx.write_to_clipboard(value()); this.copied = { id, at: Date.now() }; cx.notify(); })
        .child(text);
    };

    const item = (tab, i) => {
      const lead = leadOf(tab);
      const program = lead?.program, name = label(tab, lead), pic = tab.name.startsWith("Firefox") && lead?.mod === "gui-app"
        ? image("mods/compact-new/firefox.png").size(16).flex_none()
        : lead?.mod === "web-page" ? (icons[tab.id] ? image(icons[tab.id]).size(16).flex_none() : svg("mods/web-page/globe.svg").size(16).flex_none().text_color(t.muted))
          : programIcon(program, t.muted);
      const marks = markSize(tab) && markSize(tab) + gap;
      const least = pad * 2 + String(i + 1).length * DIGIT + (pic ? gap + 16 : 0) + marks;
      const id = `tab-${tab.id}`;
      const pill = h_flex().h(HEIGHT).px(pad).gap(gap).rounded(4).items_center().flex_initial().min_w(least).overflow_hidden().text_size(17)
        .when(tab.active, el => el.bg(t.selected)).text_color(tab.active ? t.foreground : t.muted)
        .when(this.hovered === id, el => el.bg(t.hover))
        .child(div().flex_none().text_color(tab.active ? t.accent : t.dim).child(String(i + 1)))
        .when(Boolean(pic), el => el.child(pic))
        .when(!pic || longest > 28, el => el.child(div().min_w(0).max_w(longest).truncate().child(name)))
        .when(tab.zoomed, el => el.child(div().flex_none().text_color(t.accent).child("Z")))
        .when(tab.status === "working", el => el.child(svg("mods/workspace-chrome/spinner.svg").size(15).flex_none().text_color(t.working).spin(900)))
        .when(tab.status === "blocked" || tab.status === "done", el => el.child(div().size(8).flex_none().rounded(4).bg(t[tab.status])));
      return h_flex().id(id).h(BAR).items_center().flex_initial().min_w(least).tooltip(name).on_hover(hover(id))
        .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.pressed = tab.id; if (e.click_count === 2) run("tab.rename", { id: tab.id }); })
        .on_mouse_up("left", () => {
          const from = this.pressed; this.pressed = null;
          if (from && from !== tab.id && tabs.some(x => x.id === from)) run("tab.move", { id: from, index: i + 1 });
          else run("tab.select", { id: tab.id });
        })
        .on_mouse_down("middle", (_e, cx) => { cx.stop_propagation(); run("tab.close", { id: tab.id }); })
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "menu", kind: "popup", width: 270, props: { tab: "tab", target: { id: tab.id, space: space.id } } }); })
        .child(pill);
    };

    const root = layout(), panel = findNode(root, "panel"), body = findNode(root, "panel-body");
    const enabled = shared("workspace.panels") ?? ["files", "changes"];
    const panelButton = (id, tip, icon) => {
      const on = Boolean(panel && !panel.hidden && body?.active === id);
      return button(`panel-${id}`, icon, tip, () => {
        if (on) return run("layout.hide", { id: "panel" });
        run("layout.select", { stack: "panel-body", child: id });
        run("layout.show", { id: "panel" });
      }, on);
    };

    return h_flex().id("compact-tabs").size_full().min_w(0).px(4).gap(2).items_center().bg(t.chrome)
      .on_size_change((size, cx) => { this.width = size.width / (settings().zoom ?? 1); cx.notify(); })
      .on_mouse_up("left", () => { this.pressed = null; })
      .on_scroll_wheel(e => this.wheel(e))
      .child(h_flex().id("tab-scroll").flex_initial().min_w(0).h_full().items_center().gap(pad < 2 ? 1 : 2).overflow_x_scroll().track_scroll(this.scroll)
        .children(tabs.map(item)))
      .child(button("tab-new", "mods/workspace-chrome/plus.svg", "New tab", () => openOverlay({ mod: "compact-new", kind: "popup", width: 340, height: 594 })))
      .child(div().flex_1())
      .when(enabled.includes("files") && !hidden.panels, el => el.child(panelButton("files", "Files", "mods/files/file.svg")))
      .when(enabled.includes("changes") && !hidden.panels, el => el.child(panelButton("changes", "Changes", "mods/changes/changes.svg")))
      .child(h_flex().px(6).gap(8).flex_none().text_size(17).text_color(t.muted)
        .child(div().font_family(BOLD_FONT).font_bold().text_color(t.accent).child(space?.machine ?? this.host))
        .child(h_flex().gap(7).font_family(settings().font_family ?? "JetBrains Mono")
          .when(!hidden.date, el => el.child(copyable("clock-date", date, "Copy date", () => now()[0])))
          .when(!hidden.time, el => el.child(copyable("clock-time", time, "Copy date and time", () => now().join(" "))))))
      .when(Boolean(w?.buttons), el => el
        .child(button("minimize", "mods/tabs/win-min.svg", "Minimize", () => run("window.minimize")))
        .child(button("maximize", `mods/tabs/win-${w.maximized || w.fullscreen ? "restore" : "max"}.svg`, w.fullscreen ? "Leave fullscreen" : w.maximized ? "Restore" : "Maximize",
          () => w.fullscreen ? globalThis.window.toggle_fullscreen() : run("window.maximize")))
        .child(button("close-window", "mods/tabs/win-close.svg", "Close window", () => run("window.close"))));
  }
}
