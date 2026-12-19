set -l SOCK /home/$USER/.ssh/ssh-agent.sock
if status is-interactive
    # Same in shell/.shrc
    ~/.config/bin/reset_ssh_agent >/dev/null
    set -gx SSH_AUTH_SOCK $SOCK
else if set -q SSH_CONNECTION; and test -S "$SSH_AUTH_SOCK"
    # herdr-app starts `herdr-core connect` over ssh through this login shell, but
    # its panes run from a systemd service and don't get the forwarded agent:
    # link it on every (re)connect, so that open panes get it too
    if string match -q '*herdr-core*connect*' -- (string split0 </proc/$fish_pid/cmdline)
        ln -sfn (realpath -m -- "$SSH_AUTH_SOCK") $SOCK
    end
end
