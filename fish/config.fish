# allow group write (same as shell/.shrc for zsh/bash)
umask 002

# Simple env vars and PATH live in shell/shell.toml (generated into conf.d/00-generated.fish)
# fd is `fdfind` when installed from Debian/Ubuntu apt, `fd` otherwise (e.g. mise)
if command -q fdfind
    set -gx FZF_DEFAULT_COMMAND 'fdfind --type f --strip-cwd-prefix -H -L -E .git'
else
    set -gx FZF_DEFAULT_COMMAND 'fd --type f --strip-cwd-prefix -H -L -E .git'
end

# Activate mise first so other tools are in the path
if test -x $HOME/.local/bin/mise
    $HOME/.local/bin/mise activate fish | source
else
    # lazy installer: the only one, mise brings everything else
    function mise
        $HOME/.config/bin/install-mise; and $HOME/.local/bin/mise $argv
    end
end

if status is-interactive
    zoxide init fish | source
    # herdr-core strips SSH_* from herdr-app panes: restore them on remote hosts,
    # starship shows the hostname by them (same in shell/.bashrc)
    if set -q HC_TERMINAL_ID; and not set -q SSH_CONNECTION
        if set -l conn (herdr-app-ssh-connection)
            set -gx SSH_CONNECTION $conn
            set -gx SSH_CLIENT (string split ' ' -- $conn)[1 2 4]
        end
    end
    starship init fish | source

    # grc colouring, only for non-interactive reporting commands: grc pipes stdout,
    # so anything that may run a TUI, pager or prompt (make, docker...) breaks
    # (zsh mirrors this list)
    if type -q grc
        for cmd in blkid df diff dig du findmnt free getfacl id ifconfig iostat ip iptables iwconfig last lsattr lsblk \
                lsmod lsof lspci mount netstat nmap ping ping6 ps sar sensors showmount ss stat sysctl traceroute traceroute6 uptime vmstat whois
            if type -q $cmd; and not functions -q $cmd
                function $cmd --inherit-variable cmd --wraps=$cmd
                    if isatty stdout
                        grc --colour=auto $cmd $argv
                    else
                        command $cmd $argv
                    end
                end
            end
        end
    end
end

if test -f ~/.local/.shenv.fish
    source ~/.local/.shenv.fish
end
