// The menu of the title bar's "+". The shipped `new-menu` plus Firefox (`gui-app`) and a web page (`web-page`) in a tab.
import { View, div, svg, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { theme, spaces, panes, knownAgents, run, openOverlay, closeOverlay, props, window, keys, shared, setShared, exec, home } from "herdr";

// The last agents each machine reported, shown at once while knownAgents() checks again.
const KNOWN = "new-menu.agents";

function formatShortcut(keys, mac) {
  const labels = mac
    ? { control: "⌃", alt: "⌥", shift: "⇧", platform: "⌘", function: "Fn" }
    : { control: "Ctrl", alt: "Alt", shift: "⇧", platform: "Super", function: "Fn" };
  const modifier = new Map([
    ["ctrl", "control"], ["alt", "alt"], ["shift", "shift"], ["fn", "function"],
    ["cmd", "platform"], ["super", "platform"], ["win", "platform"],
    ["secondary", mac ? "platform" : "control"],
  ]);
  const keyLabels = new Map([...Object.entries(labels), ["escape", "Esc"], ["pageup", "Page Up"], ["pagedown", "Page Down"]]);
  const lowerAscii = text => text.replace(/[A-Z]/g, letter => letter.toLowerCase());

  return (keys ?? "").split(/\p{White_Space}+/u).filter(Boolean).map(stroke => {
    const parts = stroke.split("-");
    const held = new Set();
    let key;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const lower = lowerAscii(part);
      const mod = modifier.get(lower);
      if (mod) {
        held.add(mod);
      } else if (i === parts.length - 1) {
        if (/^[A-Z]$/.test(part)) held.add("shift");
        key = lower;
      } else if (parts[i + 1] === "" && stroke.endsWith("-")) {
        key = "-";
        break;
      } else if (parts[i + 1].length > 1 && parts[i + 1].startsWith(">")) {
        key = part;
        i++;
      } else {
        return stroke;
      }
    }
    // A modifier-only stroke presses the first held key in GPUI's priority order.
    if (key === undefined) {
      key = ["shift", "control", "alt", "platform", "function"].find(mod => held.has(mod));
      if (key === undefined) return stroke;
      held.delete(key);
    }
    const first = [...key][0] ?? "";
    const label = keyLabels.get(key) ?? first.toUpperCase() + key.slice(first.length);
    return [...Object.keys(labels).filter(mod => held.has(mod)).map(mod => labels[mod]), label].join(mac ? "" : " ");
  }).join(", ");
}

function shortcut(name) {
  const k = keys().find(b => b.section === "global" && b.action === name);
  return formatShortcut(k?.keys, window()?.platform === "macos");
}

// Two running Firefoxes can't share a profile, so a tab gets the first one that no other
// tab ("Firefox", "Firefox 2") or running Firefox has. The first keeps its logins, then.
const PROFILES = ".local/share/firefox-embed";
const FREE = `
n=1
while case " $2 " in *" $n "*) true ;; *) pid=$(readlink "$1/$n/lock"); kill -0 "\${pid##*+}" 2>/dev/null ;; esac; do n=$((n + 1)); done
mkdir -p "$1/$n" && chmod 700 "$1" && echo "$n"`;

// Closes the menu last: what a closed mod still waits for never comes.
async function startFirefox(space) {
  const base = `${home()}/${PROFILES}`;
  const used = spaces().flatMap(s => s.tabs).map(tab => /^Firefox(?: (\d+))?$/.exec(tab.name)).filter(Boolean).map(m => m[1] ?? "1");
  const found = await exec("sh", ["-c", FREE, "sh", base, used.join(" ")]);
  const n = found.stdout.trim();
  if (found.code !== 0 || !n) throw new Error(`No Firefox profile: ${found.stderr.trim()}`);
  run("tab.new", { space, name: n === "1" ? "Firefox" : `Firefox ${n}`, mod: "gui-app", props: { argv: ["firefox", "--no-remote", "--profile", `${base}/${n}`] } });
  closeOverlay(props().overlay);
}

export default class NewMenu extends View {
  init(_props, cx) {
    const machine = spaces().find(s => s.active)?.machine;
    const where = machine ?? "";
    this.agents = shared(KNOWN)?.[where] ?? [];
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.spawn(async cx => {
      try {
        this.agents = await knownAgents({ on: machine });
        setShared(KNOWN, { ...shared(KNOWN), [where]: this.agents });
      }
      catch { this.failed = true; }
      cx.notify();
    });
  }
  firefox(space) {
    if (this.starting) return;
    this.starting = true;
    startFirefox(space).finally(() => { this.starting = false; });
  }
  webPage(space) {
    const key = Math.random().toString(36).slice(2, 10);
    closeOverlay(props().overlay);
    run("tab.new", { space, name: `web-${key}`, mod: "web-page", props: { key } });
  }
  row(id, icon, name, action, hint = "", enabled = true, close = true) {
    const t = theme();
    return h_flex().id(id).h(31).px(9).gap(10).rounded(7).items_center().flex_none()
      .text_color(enabled ? t.foreground : t.dim).when(enabled, el => el.hover(s => s.bg(t.selected)))
      .on_click(() => { if (enabled) { if (close) closeOverlay(props().overlay); action(); } })
      .child(icon).child(div().flex_1().child(name)).child(div().text_size(15).text_color(t.dim).child(hint));
  }
  render() {
    const t = theme();
    const space = spaces().find(s => s.active);
    const startAgent = agent => run("tab.new", { space: space?.id, argv: agent.run });
    const installed = this.agents.filter(a => a.installed);
    const choices = this.failed ? installed : [...installed, ...this.agents.filter(a => !a.installed).slice(0, 2)];
    return v_flex().min_h(0).w_full().h(Math.min(573, 235 + Math.max(1, choices.length + (this.failed ? 1 : 0)) * 31)).bg(t.popover).p(5).text_size(17)
      .id("new-menu").track_focus(this.handle)
      .on_key_down((e) => {
        if (e.modifiers.control || e.modifiers.platform || e.modifiers.alt) return;
        if (e.key === "f") {
          this.firefox(space?.id);
          return;
        }
        if (e.key === "w") {
          this.webPage(space?.id);
          return;
        }
        const agent = /^[1-9]$/.test(e.key) ? installed[Number(e.key) - 1] : null;
        if (!agent) return;
        closeOverlay(props().overlay);
        startAgent(agent);
      })
      .child(this.row("terminal", svg("icons/shell.svg").size(18), "Terminal", () => run("tab.new", { space: space?.id }), shortcut("tab.new")))
      .child(this.row("firefox", image("mods/compact-new/firefox.png").size(18), "Firefox", () => this.firefox(space?.id), "F", true, false))
      .child(this.row("web-page", svg("mods/web-page/globe.svg").size(18), "Web page", () => this.webPage(space?.id), "W", true, false))
      .child(div().px(9).pt(8).pb(4).text_size(15).text_color(t.dim).child("Start an agent"))
      .child(v_flex().flex_1().min_h(0).overflow_y_scrollbar()
        .children(choices.map((a, i) => this.row(a.key, a.tint ? svg(a.icon).size(18).text_color(t.foreground) : image(a.icon).size(18), a.name,
          () => startAgent(a), a.installed ? (i < 9 ? String(i + 1) : "") : "not installed", a.installed)))
        .when(this.failed || this.agents.length === 0, el => el.child(div().px(9).py(6).text_color(t.dim).child(this.failed ? "Could not check installed agents" : "Checking installed agents…"))))
      .child(div().h(1).mx(4).my(5).bg(t.border))
      .child(this.row("space", div().w(18).text_center().child("+"), "New space", () => run("space.new"), shortcut("space.new")))
      .child(this.row("worktree", svg("mods/workspace-chrome/branch.svg").size(18), "New worktree…", () => openOverlay({ mod: "worktree", kind: "dialog", width: 460, height: 280, props: { space: space?.id, folder: panes().find(p => p.focused)?.cwd, action: "new" } }), "", Boolean(space)))
      .child(this.row("worktree-open", svg("mods/workspace-chrome/branch.svg").size(18), "Open worktree\u2026", () => openOverlay({ mod: "worktree", kind: "dialog", width: 560, height: 480, props: { space: space?.id, folder: panes().find(p => p.focused)?.cwd, action: "open" } }), "", Boolean(space)));
  }
}
