#!/bin/bash

# Source global shrc
[ -f ~/.shrc ] && . ~/.shrc

# Source global aliases
[ -f ~/.aliases ] && . ~/.aliases

# Activate tools
if [[ $- == *i* ]]; then
    eval "$(~/.local/bin/mise activate bash)"
    eval "$(zoxide init bash)"
    # restore SSH_* in remote herdr-app panes (see fish/config.fish)
    if [[ -n $HC_TERMINAL_ID && -z $SSH_CONNECTION ]] && conn=$(herdr-app-ssh-connection); then
        export SSH_CONNECTION=$conn
        read -r _ip _cport _ _sport <<<"$conn"
        export SSH_CLIENT="$_ip $_cport $_sport"
    fi
    unset conn _ip _cport _sport
    eval "$(starship init bash)"
fi
