# Dotfiles

Public repo `hiqsol/dotfiles`, cloned as `~/.config`. No secrets or personal
data: git identity and credentials stay in `~/.gitconfig` (private home repo),
which is also where `git config --global` writes; shared settings go in `git/config`.

- Aliases, env vars and PATH dirs for all shells: edit `shell/shell.toml`, run
  `scripts/gen-shell`, commit the `*generated*` files too (never edit them).
- Commands with arguments or logic: a script in `bin/`, not a shell function.
- Only what must run inside the shell (`cd`, `export`, tool init) goes in
  per-shell files, and then in both fish (`fish/config.fish`,
  `fish/conf.d/aliases.fish`) and zsh (`shell/.shrc`, `shell/functions.sh`).
- New tools: `mise/config.toml`, no other installers. It is global; this repo's
  own tasks go in `.mise.toml`.
- The multiplexer is herdr-app, not the herdr TUI or tmux: don't use the `herdr`
  and `tmux` commands or extend `herdr/` and `tmux/`. Terminals and agents: `hc`
  (`hc --skill`); windows, tabs and layout: `herdr-app` (`herdr-app --skill`).
  Before editing `herdr-app/`, read `herdr-app/AGENTS.local.md`.
- Run `mise run check` before committing.
