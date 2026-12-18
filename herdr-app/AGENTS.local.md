# Sol's setup

Ported from the herdr TUI (`../herdr/config.toml`); keep the two in step.
Tracked in the dotfiles repo: this file, `keys.json`, `settings.json`,
`layouts/compact.json`, `themes/dracula.json` and the mods below. A new own file
needs a `!/herdr-app/...` line in `../.gitignore`.

- Layout `compact`: most space to terminals. Sidebar is a 44 px rail, the title
  bar is 24 px, no pane headers, margins or rounded corners.
- Keys: `keys.json` takes sequences (`"ctrl-q v"`), though AGENTS.md doesn't say
  so. The prefix is `ctrl-q`; twice sends a literal one. `alt-N` is a tab,
  `ctrl-N` and `ctrl-q N` a space.
- Theme `dracula` has a pure black terminal background on purpose.
- Mods: `compact-side` (clone of the shipped `sheet-side`: space numbers instead of
  colour marks, bold machine names), `compact-tabs` (title bar with host and clock), `extra-keys` (actions
  with no app command: last and next pane, jump to attention, rail toggle,
  lazygit popup), `system-toast` (notifications through notify-send).
