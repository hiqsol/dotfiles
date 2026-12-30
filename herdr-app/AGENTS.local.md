# Sol's setup

Ported from the herdr TUI (`../herdr/config.toml`), which is no longer used.
Tracked in the dotfiles repo: this file, `keys.json`, `settings.json`,
`layouts/compact.json`, `themes/dracula.json` and the mods below. A new own file
needs a `!/herdr-app/...` line in `../.gitignore`.

- Layout `compact`: most space to terminals. Sidebar is 160 px, or a 44 px
  rail when folded; the title bar is 28 px, no pane headers, margins, rounded corners
  or `terminal_padding` (it is `[horizontal, vertical]`; every px can cost a row).
- The window runs fullscreen; `f11` switches it.
- Keys: `keys.json` takes sequences (`"ctrl-q v"`), though AGENTS.md doesn't say
  so. The prefix is `ctrl-q`; twice sends a literal one. `alt-N` is a tab,
  `ctrl-N` a space, `ctrl-q N` an agent by its
  number in the sidebar, 1 the most urgent (a space in the TUI). `ctrl-shift-hjkl` moves between panes, in place of
  the shipped picker (`ctrl-q w`) and layout switch (palette only) keys.
- Fonts: `ctrl-shift-=`, `ctrl-shift--` and `ctrl-shift-0` size the interface, `ctrl-=`, `ctrl--` and
  `ctrl-0` all terminals. The app's zoom scales both, so `extra-keys` writes `zoom` and `font_size`
  together. Normal is zoom 1 with 17 px text: our mods, the layout and `../bin/herdr-webview` have
  those sizes themselves, while the shipped mods (menus, palette, settings) keep their 12-13 px.
  The `font-*` keys are in the `terminal` section, so web pages and apps get them and zoom
  themselves. The numpad's `+` is `ctrl-+` to the app, same as `ctrl-shift-=`.
- Machine order is `shared("machines.order")`, so per computer and not in git. The app
  ignores it: sort through `compact-side/order.js` (`extra-keys` has a copy, mods can't
  import each other's files), and bind `extra-keys.space-N`, `next-space` and
  `prev-space`, not `space.select:N`, or keys won't match the sidebar's numbers.
- Theme `dracula` has a pure black terminal background on purpose.
- Mods: `compact-side` (clone of the shipped `sheet-side`: space numbers instead of
  colour marks, machines as a status dot and bold name, git info only when it fits,
  fits down to 100 px, machines reorder by dragging their names, agents numbered under their
  status in a flat list, also those started by another agent; only helpers without a pane
  stay under their starter), `compact-tabs` (title bar with host and clock; tabs squeeze so that all stay in sight), `extra-keys` (actions
  with no app command: last and next pane, jump to attention, rail toggle, fullscreen,
  lazygit popup, new web page), `system-toast` (notifications through notify-send),
  `compact-new` (clone of the shipped `new-menu`, the title bar's "+", with Firefox in it:
  each Firefox tab has its own profile, the first free of `~/.local/share/firefox-embed/N`),
  `gui-app` (a Wayland app in a pane, props `{argv, cwd, env}`),
  `web-page` (a web page in a tab: a tab of the everyday Firefox through herdr-bridge, see below,
  else `../bin/herdr-webview`, WebKitGTK with a thin toolbar, whose pages share logins in
  `~/.local/share/herdr-webview`; the site's icon reaches the tab bar through
  `shared("web-page.icons")`, Firefox's ones by the link `data/firefox-icons` to the bridge's cache,
  as `image()` draws only what is in the app's folder; needs `gir1.2-webkit2-4.1`).
- Firefox tabs in herdr: `~/prj/herdrdev/herdr-firefox` (README there; source of `mods/web-page`,
  the Firefox extension, and `install/install`, also `--undo`). `../bin/herdr-app-launch` and the
  menu entry of Firefox start both through `herdr-bridge` (user service), as one Wayland client:
  if the bridge crashes, both windows close. It ends by itself 30 s after both are closed and
  starts with the next one, so an update of it needs no restart. `HERDR_BRIDGE=off` before either starts it without. A
  Firefox started otherwise can't show in herdr. Log: `journalctl --user -u herdr-bridge`.
  What was there before is in `~/.local/share/herdr-app-embed/before-firefox-tabs/`.
- `embedApp()` covers the mod's whole box, so `herdr-webview` draws the toolbar itself. Call
  it with no `await` before it, or right after a host call like `exec`: after any other
  `await` it can take another mod for its caller, and the app shows in that one's box.
- Sharp text: our build also has the `pixel-fonts` branch (on top of `embed-wayland`): text in greyscale,
  at whole-pixel sizes and places, stems fitted to pixels (`vendor/gpui-pre-wgpu/src/crisp.rs`). The build
  before it is `~/.local/share/herdr-app-embed/herdr-app.before-crisp`. To build:
  `source target/sysroot/env && mise x zig@0.16 -- cargo build --release --locked` in bash.
- The app is our own build of the `firefox-tabs` branch (on top of `pixel-fonts` and
  `embed-wayland`; worktree `~/prj/herdrdev/herdr-app-firefox`), for `embedPage()` and `embedApp()`; `gui-app` only says so without it. `~/.local/bin/herdr-app` links to
  `~/.local/share/herdr-app-embed/herdr-app`, a copy of `target/release/herdr-app`, and
  `../bin/herdr-app-launch` turns updates off for it. Back to the release:
  `ln -sfn ~/.local/share/herdr-app/herdr-app ~/.local/bin/herdr-app`.
- Emoji: the app prefers black and white glyphs from DejaVu, FreeFont and Noto
  Symbols to Noto Color Emoji, and has no setting for it. `../bin/herdr-app-launch`
  starts it with copies of those fonts that lack the emoji. `Exec=` in
  `~/.local/share/applications/herdr-app.desktop` (not in git) must point to it;
  a plain `herdr-app` start has no colour for 🌐 🏠 🔒 ⏳.
