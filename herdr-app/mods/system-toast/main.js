// Notifications through the desktop (notify-send) instead of Herdr's own toasts.
// Clicking one runs its action (e.g. goes to the agent). If notify-send
// can't start, the notification is drawn here as plain text.
import { View, div } from "gpui-kit";
import { v_flex } from "gpui-base";
import { appHome, checking, closeOverlay, exec, props, run, theme } from "herdr";

// Detached, so waiting for the click doesn't depend on this mod staying open.
// $1 title, $2 body, $3 urgency, $4 app home, $5 command, $6 its arguments (JSON)
const SCRIPT = `command -v notify-send >/dev/null || exit 1
(
  if [ -n "$5" ]; then
    picked=$(notify-send -a Herdr -u "$3" -A default=Open -- "$1" "$2")
    [ "$picked" = default ] && HERDR_APP_HOME=$4 herdr-app do "$5" "$6"
  else
    notify-send -a Herdr -u "$3" -- "$1" "$2"
  fi
) >/dev/null 2>&1 </dev/null &`;

export default class SystemToast extends View {
  init(_props, cx) {
    const p = props();
    if (checking() || !p) return;
    cx.spawn(async cx => {
      try {
        const r = await exec("sh", ["-c", SCRIPT, "sh", p.title || "Herdr", p.body ?? "", p.level === "error" ? "critical" : "normal",
          appHome(), p.action?.name ?? "", JSON.stringify(p.action?.args ?? {})]);
        if (r.code === 0) return closeOverlay(p.overlay);
      } catch {}
      this.failed = true;
      cx.notify();
    });
  }

  render() {
    const t = theme(), p = props() ?? {};
    if (!this.failed) return div();
    return v_flex().id("toast").size_full().px(14).py(8).bg(t.popover).text_size(12.5).text_color(t.foreground)
      .on_click(() => { if (p.action?.name) run(p.action.name, p.action.args ?? {}); closeOverlay(p.overlay); })
      .child(div().truncate().font_semibold().child(p.title ?? ""))
      .child(div().truncate().text_color(t.muted).child(p.body ?? ""));
  }
}
