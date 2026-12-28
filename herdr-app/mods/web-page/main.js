// A web page in a tab of its own, props { key, url? }: a tab of the everyday Firefox,
// through herdr-bridge (~/prj/herdrdev/herdr-firefox), or without the bridge
// `bin/herdr-webview`. The tab must start as `web-<key>`: a mod isn't told its tab, so it
// is found by that name, which the page's title then replaces.
import { View, div } from "gpui-kit";
import { v_flex } from "gpui-base";
import * as herdr from "herdr";

const CLOSED = 10; // herdr-webview's exit code after Ctrl-W
const COLORS = ["chrome", "background", "foreground", "muted", "border", "hover", "accent"];

export default class WebPage extends View {
  init(_props, cx) {
    this.state = "";
    if (herdr.checking()) return;
    this.key = herdr.props()?.key;
    this.start(cx);
    this.watch(cx);
  }

  // The tab, remembered for a reload of the mod: by then its name is the page's title.
  // Listed a moment after its mod starts.
  async findTab() {
    const saved = localStorage.getItem(`tab-${this.key}`);
    if (saved) return saved;
    for (let i = 0; this.key && i < 20; i++) {
      const tab = herdr.spaces().flatMap((s) => s.tabs).find((t) => t.name === `web-${this.key}`)?.id;
      if (tab) {
        localStorage.setItem(`tab-${this.key}`, tab);
        herdr.run("tab.rename", { id: tab, name: "Web page" });
        return tab;
      }
      await herdr.exec("sleep", ["0.05"]);
    }
  }

  setIcon(path) {
    const icons = herdr.shared("web-page.icons") ?? {};
    if (!path || !this.tab || icons[this.tab] === path) return;
    const open = new Set(herdr.spaces().flatMap((s) => s.tabs).map((t) => t.id));
    const kept = Object.entries(icons).filter(([id]) => open.has(id) || id.includes("/"));
    herdr.setShared("web-page.icons", { ...Object.fromEntries(kept), [this.tab]: path });
  }

  // The bridge keeps icons in its cache, and image() draws only files in the app's folder,
  // but follows links there.
  async bridgeIcon(path) {
    if (!path) return;
    const [, folder, name] = path.match(/^(.*)\/([^/]+)$/), link = "data/firefox-icons";
    if (this.linked !== folder) {
      const { code } = await herdr.exec("ln", ["-sfn", folder, `${herdr.appHome()}/${link}`]);
      if (code) return;
      this.linked = folder;
    }
    return `${link}/${name}`;
  }

  info() { return (herdr.shared("web-pages") ?? {})[this.key]; }

  // Title and icon for the tab bar. By a timer: a tab that isn't shown doesn't render, and
  // watchFolder() fails where inotify instances run out.
  watch(cx) {
    const look = async () => {
      if (!this.tab) return;
      if (this.webview) {
        const folder = "data/web-page-icons";
        const name = await herdr.readTextFile(`${herdr.appHome()}/${folder}/${this.tab.replaceAll("/", "_")}`);
        return void (name && this.setIcon(`${folder}/${name}`));
      }
      const info = this.info();
      if (!info?.url) return;
      this.setIcon(await this.bridgeIcon(info.icon));
      const name = (info.title || "Web page").replace(/\s+/g, " ").trim().slice(0, 40);
      if (name === this.named || info.loading) return;
      this.named = name;
      herdr.run("tab.rename", { id: this.tab, name });
    };
    cx.timer.every(500, (cx) => { if (herdr.window()?.visible !== false) cx.spawn(look); });
  }

  closePane() {
    const pane = herdr.panes().find((p) => p.tab === this.tab && p.mod === "web-page")?.pane;
    if (pane) herdr.run("pane.close", { pane });
  }

  start(cx, wait = false) {
    if (!herdr.embedApp) return void (this.state = "This herdr-app has no embedApp()");
    this.running = !wait;
    if (!wait) this.state = "Starting…";
    cx.spawn(async (cx) => {
      try {
        // The embed functions take the mod that runs at that moment for their caller. After
        // an `await` of anything but a host call it can be another one.
        this.tab ??= await this.findTab();
        await herdr.exec("true");
        await this.show(cx, wait);
      } catch (error) {
        this.state = String(error?.message ?? error);
      }
      this.running = false;
      cx.notify();
    });
  }

  async show(cx, wait) {
    const url = this.info()?.url ?? herdr.props()?.url;
    let page;
    try {
      page = herdr.embedPage?.({ page: this.key, url, open: !wait });
      // Without the bridge it fails at once, and else it takes until the page closes
      const quick = page && await Promise.race([page.then((r) => r, () => "no bridge"), herdr.exec("sleep", ["0.1"]).then(() => null)]);
      if (quick === "no bridge") page = null;
    } catch {
      page = null;
    }
    if (page) {
      const { quit } = await page;
      if (!quit) return this.closePane();
      // Firefox may bring it back itself, with its session
      this.state = "Firefox was closed";
      this.start(cx, true);
      return;
    }
    this.webview = true;
    const t = herdr.theme();
    const argv = [`${herdr.home()}/.config/bin/herdr-webview`, "--colors", JSON.stringify(Object.fromEntries(COLORS.map((c) => [c, t[c]])))];
    if (this.tab) argv.push("--tab", this.tab);
    if (url) argv.push("--", url);
    // The same arguments after a reload of the mod, or the page would start over
    const saved = localStorage.getItem(`argv-${this.key}`);
    if (!saved) localStorage.setItem(`argv-${this.key}`, JSON.stringify(argv));
    const { code } = await herdr.embedApp({ argv: saved ? JSON.parse(saved) : argv });
    if (code === CLOSED && this.tab) return this.closePane();
    this.state = `The page ended${code ? ` (exit code ${code})` : ""}`;
  }

  render() {
    const t = herdr.theme(), error = this.info()?.error;
    return v_flex().size_full().items_center().justify_center().gap(8).bg(t.background).text_size(13).text_color(t.muted)
      .child(error ?? this.state)
      .when(!this.running || Boolean(error), (el) => el.child(
        div().id("again").px(10).py(4).rounded(4).bg(t.raised).hover((s) => s.bg(t.hover)).text_color(t.foreground)
          .on_click((_, cx) => { this.start(cx); cx.notify(); }).child("Open again")));
  }
}
