# Read in place of the user's own startup files: reads theirs, as a login shell would when KUCEDR_LOGIN is set, and then marks
# where each prompt, command and output starts and ends for the terminal (OSC 133), and tells it the folder (OSC 7).
if [ -n "${KUCEDR_LOGIN-}" ]; then
  unset KUCEDR_LOGIN
  [ -r /etc/profile ] && . /etc/profile
  if [ -r ~/.bash_profile ]; then . ~/.bash_profile
  elif [ -r ~/.bash_login ]; then . ~/.bash_login
  elif [ -r ~/.profile ]; then . ~/.profile
  fi
else
  [ -r ~/.bashrc ] && . ~/.bashrc
fi

__kucedr_send() { [[ ! -t 1 ]] || builtin printf '\033]%s\007' "$1"; }

__kucedr_escape() {
  local LC_ALL=C text=$1 code hex char
  text=${text//\%/%25}
  text=${text//;/%3b}
  if [[ $text == *[[:cntrl:]]* ]]; then
    for code in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 127; do
      printf -v hex '%02x' "$code"
      printf -v char "\\x$hex"
      text=${text//"$char"/%$hex}
    done
  fi
  __kucedr_escaped=$text
}

__kucedr_status() { return "$1"; }

# The last line of the history, when a command has been added to it since the prompt.
__kucedr_entry() {
  __kucedr_escaped=
  __kucedr_last=$(HISTTIMEFORMAT= builtin history 1)
  [[ $__kucedr_last != "$__kucedr_number" ]] || return 1
  local entry=$__kucedr_last
  entry=${entry#"${entry%%[![:space:]]*}"}
  entry=${entry#*[![:digit:]]}
  entry=${entry#"${entry%%[![:space:]]*}"}
  __kucedr_escape "$entry"
}

__kucedr_clean() {
  if [[ -n $__kucedr_marked && $PS1 == "$__kucedr_marked" ]]; then PS1=$__kucedr_ps1; fi
}

__kucedr_start() {
  __kucedr_state=run
  __kucedr_clean
  __kucedr_entry
  __kucedr_send "133;C${__kucedr_escaped:+;cmdline_url=$__kucedr_escaped}"
}

__kucedr_prompt() {
  local code=$?
  # A line that ran no command of its own, such as a loop's, tells no start.
  if [[ $__kucedr_state == edit ]] && __kucedr_entry; then __kucedr_start; fi
  case $__kucedr_state in
    run) __kucedr_send "133;D;$code" ;;
    edit) __kucedr_send '133;D' ;;
  esac
  __kucedr_state=hooks
  __kucedr_clean
  __kucedr_status "$code"
  [[ -z $__kucedr_user ]] || eval "$__kucedr_user"
  __kucedr_escape "$PWD"
  __kucedr_send "7;file://$__kucedr_escaped"
  __kucedr_ps1=$PS1
  PS1="\[\033]133;A\007\]$PS1\[\033]133;B\007\]"
  __kucedr_marked=$PS1
  __kucedr_number=$(HISTTIMEFORMAT= builtin history 1)
  __kucedr_state=edit
}

__kucedr_debug() {
  [[ $__kucedr_state == edit && -z ${COMP_LINE-} && $BASH_COMMAND != __kucedr_prompt ]] || return 0
  __kucedr_start
}

__kucedr_state=new __kucedr_ps1= __kucedr_marked= __kucedr_number= __kucedr_last= __kucedr_escaped=
__kucedr_user=${PROMPT_COMMAND-}
PROMPT_COMMAND=__kucedr_prompt
__kucedr_trap=$(trap -p DEBUG)
if [[ -z $__kucedr_trap ]]; then
  trap '__kucedr_debug' DEBUG
else
  eval "__kucedr_trap=($__kucedr_trap)"
  __kucedr_trap=${__kucedr_trap[2]}
  trap '__kucedr_debug; eval "$__kucedr_trap"' DEBUG
fi
