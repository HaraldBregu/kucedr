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

# Tells that a command starts, and which: the last line of the history, when one was added to it since the prompt.
__kucedr_start() {
  local entry
  entry=$(HISTTIMEFORMAT= builtin history 1)
  if [[ $entry == "$__kucedr_number" ]]; then entry=
  else
    entry=${entry#"${entry%%[![:space:]]*}"}
    entry=${entry#*[![:digit:]]}
    entry=${entry#"${entry%%[![:space:]]*}"}
  fi
  __kucedr_escape "$entry"
  builtin printf '\033]133;C%s\007' "${__kucedr_escaped:+;cmdline_url=$__kucedr_escaped}"
}

# Runs last before each prompt, which then tells how the command ended, as $? is still its own there.
__kucedr_prompt() {
  local entry
  entry=$(HISTTIMEFORMAT= builtin history 1)
  # A line that told no start, such as one bash cannot read, starts and ends here; where the prompt command reads the history of
  # other shells in, the new line can be theirs.
  if ((__kucedr_state)) && [[ $entry != "$__kucedr_number" && ${PROMPT_COMMAND[*]-} != *history*-[cnr]* ]]; then __kucedr_start >&2; fi
  __kucedr_number=$entry
  __kucedr_state=1
  __kucedr_escape "$PWD"
  builtin printf '\033]7;file://%s\007' "$__kucedr_escaped" >&2
  PS1=${PS1//"$__kucedr_a"/}
  PS1=$__kucedr_a${PS1//"$__kucedr_b"/}$__kucedr_b
  [[ ${PS0-} == *__kucedr_* ]] || ! shopt -q promptvars || PS0=${PS0-}$__kucedr_begin'$(__kucedr_start)'
}

# Runs first before each prompt where a trap tells the start, so it takes no prompt command of the user's for one typed.
__kucedr_quiet() {
  local code=$?
  __kucedr_state=$((__kucedr_state ? 2 : 0))
  [[ $- == *e* ]] || return "$code"
}

# Adds its own to what runs before each prompt, and again once the user's files, read again, took it out.
__kucedr_take() {
  if [[ -n ${bash_preexec_imported-}${__bp_imported-} ]]; then
    [[ ${precmd_functions[*]-} == *__kucedr_prompt ]] || precmd_functions+=(__kucedr_prompt)
  elif [[ ${PROMPT_COMMAND[*]-} != *__kucedr_prompt ]]; then
    export -n PROMPT_COMMAND
    if ((__kucedr_version > 500)) && [[ ${PROMPT_COMMAND[1]-} ]]; then PROMPT_COMMAND+=(__kucedr_prompt)
    elif ((__kucedr_version < 404)); then
      # What the user's files added after one from before would count as typed.
      PROMPT_COMMAND=${PROMPT_COMMAND-}
      PROMPT_COMMAND=__kucedr_quiet$'\n'${PROMPT_COMMAND//__kucedr_prompt/:}$'\n'__kucedr_prompt
    else PROMPT_COMMAND=${PROMPT_COMMAND-}$'\n'__kucedr_prompt
    fi
  fi
}

__kucedr_version=$((BASH_VERSINFO[0] * 100 + BASH_VERSINFO[1]))
__kucedr_state=0 __kucedr_none= __kucedr_number= __kucedr_escaped=
__kucedr_a='\[\033]133;D;$?\007\033]133;A\007\]' __kucedr_b='\[\033]133;B\007\]'
# An exported PS1 reaches the shells started from this one, which lack the variable and so tell no marks.
! shopt -q promptvars || __kucedr_a='\[${__kucedr_state:+\033]133;D;$?\007\033]133;A\007}\]' __kucedr_b='\[${__kucedr_state:+\033]133;B\007}\]'
# Told by expansions alone, which leave a command its $?, $_ and PIPESTATUS: from PS0, or before bash 4.4 from a trap.
__kucedr_begin='${__kucedr_none:$((__kucedr_state=0)):0}'
__kucedr_take
[[ -n $(trap -p RETURN) ]] || trap __kucedr_take RETURN
if ((__kucedr_version < 404)); then
  eval "__kucedr_trap=($(trap -p DEBUG))"
  # Not at a completion or in a function, and to the terminal itself, as a loop's own redirections hold in it already.
  trap 'case ${COMP_LINE:+-}${FUNCNAME-}$__kucedr_state$BASH_COMMAND in 1__kucedr_*) ;; 1*) case '"$__kucedr_begin"'$(__kucedr_start >/dev/tty) in esac ;; esac'$'\n'"${__kucedr_trap[2]-}" DEBUG
fi
