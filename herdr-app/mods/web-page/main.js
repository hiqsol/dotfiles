// A web page in a tab of its own: `bin/herdr-webview`, props { key, url? }.
// The tab must start as `web-<key>`: a mod isn't told its tab, so it is found by that name,
// which the page's title then replaces.
import { View, div } from "gpui-kit";
import { v_flex } from "gpui-base";
import * as herdr from "herdr";

const CLOSED = 10; // herdr-webview's exit code after Ctrl-W
const COLORS = ["chrome", "background", "foreground", "muted", "border", "hover", "accent"];

export default class WebPage extends View {
  init(_props, cx) {
    this.state = "";
    if (herdr.checking()) return;
    this.start(cx);
    this.watchIcon(cx);
  }

  // The page's icon, which herdr-webview writes, for the tab bar: shared "web-page.icons" has
  // tab -> image path. By a timer: watchFolder() fails where inotify instances run out.
  watchIcon(cx) {
    const folder = "data/web-page-icons";
    const look = async () => {
      const argv = this.saved(), tab = argv?.includes("--tab") && argv[argv.indexOf("--tab") + 1];
      const name = tab && await herdr.readTextFile(`${herdr.appHome()}/${folder}/${tab.replaceAll("/", "_")}`);
      const icons = herdr.shared("web-page.icons") ?? {};
      if (!name || icons[tab] === `${folder}/${name}`) return;
      const open = new Set(herdr.spaces().flatMap((s) => s.tabs).map((t) => t.id));
      const kept = Object.entries(icons).filter(([id]) => open.has(id) || id.includes("/"));
      herdr.setShared("web-page.icons", { ...Object.fromEntries(kept), [tab]: `${folder}/${name}` });
    };
    cx.timer.every(2000, (cx) => { if (herdr.window()?.visible !== false) cx.spawn(look); });
  }

  // The same arguments after a reload of the mod, or the page would start over.
  saved() {
    const argv = localStorage.getItem(`argv-${herdr.props()?.key}`);
    return argv && JSON.parse(argv);
  }

  start(cx) {
    if (!herdr.embedApp) return void (this.state = "This herdr-app has no embedApp()");
    this.running = true;
    this.state = "Starting…";
    cx.spawn(async (cx) => {
      try {
        // embedApp() takes the mod that runs at that moment for its caller. After an `await`
        // of anything but a host call that can be another one, and the page lands in its box.
        let argv = this.saved();
        if (!argv) {
          const { key, url } = herdr.props() ?? {}, t = herdr.theme();
          argv = [`${herdr.home()}/.config/bin/herdr-webview`, "--colors", JSON.stringify(Object.fromEntries(COLORS.map((c) => [c, t[c]])))];
          // The tab is listed a moment after its mod starts.
          let tab;
          for (let i = 0; key && !tab && i < 20; i++) {
            await herdr.exec("sleep", ["0.05"]);
            tab = herdr.spaces().flatMap((s) => s.tabs).find((t) => t.name === `web-${key}`)?.id;
          }
          if (tab) argv.push("--tab", tab);
          if (url) argv.push("--", url);
          if (tab) {
            localStorage.setItem(`argv-${key}`, JSON.stringify(argv));
            herdr.run("tab.rename", { id: tab, name: "Web page" });
          }
        }
        const { code } = await herdr.embedApp({ argv });
        if (code === CLOSED && argv.includes("--tab")) {
          const tab = argv[argv.indexOf("--tab") + 1];
          const pane = herdr.panes().find((p) => p.tab === tab && p.mod === "web-page")?.pane;
          if (pane) return void herdr.run("pane.close", { pane });
        }
        this.state = `The page ended${code ? ` (exit code ${code})` : ""}`;
      } catch (error) {
        this.state = String(error?.message ?? error);
      }
      this.running = false;
      cx.notify();
    });
  }

  render() {
    const t = herdr.theme();
    return v_flex().size_full().items_center().justify_center().gap(8).bg(t.background).text_size(13).text_color(t.muted)
      .child(this.state)
      .when(!this.running, (el) => el.child(
        div().id("again").px(10).py(4).rounded(4).bg(t.raised).hover((s) => s.bg(t.hover)).text_color(t.foreground)
          .on_click((_, cx) => { this.start(cx); cx.notify(); }).child("Start again")));
  }
}
