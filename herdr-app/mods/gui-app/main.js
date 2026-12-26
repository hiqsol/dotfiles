// A native app in a pane: props { argv: ["firefox", ...], cwd?, env? }.
//   herdr-app do pane.split '{"direction":"right","mod":"gui-app","props":{"argv":["obsidian"]}}'
// This view shows only while the app has no window: starting, ended or failed.
import { View, div } from "gpui-kit";
import { v_flex } from "gpui-base";
import * as herdr from "herdr";

export default class GuiApp extends View {
  init(props, cx) {
    this.argv = props?.argv ?? herdr.props()?.argv ?? [];
    this.state = "";
    if (!herdr.checking()) this.start(cx);
  }

  start(cx) {
    if (!this.argv.length) return void (this.state = "No program: give props { argv: [...] }");
    if (!herdr.embedApp) return void (this.state = "This herdr-app has no embedApp()");
    this.running = true;
    this.state = `Starting ${this.argv[0]}…`;
    const { cwd, env } = herdr.props() ?? {};
    const began = Date.now();
    cx.spawn(async (cx) => {
      try {
        const { code } = await herdr.embedApp({ argv: this.argv, cwd, env });
        // Handed over to an instance that already runs, most likely.
        const early = code === 0 && Date.now() - began < 5000;
        this.state = `${this.argv[0]} ended${code ? ` (exit code ${code})` : ""}${early ? " at once: is it already open elsewhere?" : ""}`;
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
      .when(!this.running && this.argv.length > 0, (el) => el.child(
        div().id("again").px(10).py(4).rounded(4).bg(t.raised).hover((s) => s.bg(t.hover)).text_color(t.foreground)
          .on_click((_, cx) => { this.start(cx); cx.notify(); }).child("Start again")));
  }
}
