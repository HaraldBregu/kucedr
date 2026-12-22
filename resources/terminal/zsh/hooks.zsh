# Marks where each prompt, command and output starts and ends for the terminal (OSC 133), and tells it the folder (OSC 7).
'builtin' 'typeset' -ag precmd_functions preexec_functions
precmd_functions+=(__kucedr_init)
'builtin' 'typeset' -g __kucedr_state=new __kucedr_ps1 __kucedr_marked __kucedr_escaped

__kucedr_escape() {
  builtin emulate -L zsh -o extended_glob -o no_multibyte
  local MATCH MBEGIN MEND
  __kucedr_escaped=${1//(#m)[$'\x01'-$'\x1f'\%\;$'\x7f']/%${(l:2::0:)$(( [##16] #MATCH ))}}
}

__kucedr_send() { [[ ! -t 1 ]] || builtin print -rn -- $'\e]'"$1"$'\a' }

__kucedr_end() {
  builtin local code=$?
  builtin emulate -L zsh
  builtin zle && builtin return
  case $__kucedr_state in
    run) __kucedr_send "133;D;$code" ;;
    edit) __kucedr_send '133;D' ;;
  esac
  __kucedr_state=ended
  [[ -n $__kucedr_marked && $PS1 == "$__kucedr_marked" ]] && PS1=$__kucedr_ps1
  __kucedr_marked=
}

__kucedr_prompt() {
  [[ -o prompt_percent ]]
  builtin local percent=$?
  builtin emulate -L zsh
  builtin zle && builtin return
  __kucedr_escape "$PWD"
  __kucedr_send "7;file://$__kucedr_escaped"
  __kucedr_state=edit
  # A prompt built after this hook would drop the marks in it, so only where it starts is told.
  if (( percent )) || [[ $precmd_functions[-1] != __kucedr_prompt ]]; then
    __kucedr_send '133;A'
    builtin return
  fi
  __kucedr_ps1=$PS1
  [[ $PS1 == *[^%]% || $PS1 == % ]] && PS1+=%
  PS1=$'%{\e]133;A\a%}'$PS1$'%{\e]133;B\a%}'
  __kucedr_marked=$PS1
}

__kucedr_exec() {
  builtin emulate -L zsh
  [[ $PS1 == "$__kucedr_marked" ]] && PS1=$__kucedr_ps1
  __kucedr_marked=
  __kucedr_escape "$1"
  [[ $__kucedr_state != new ]] || __kucedr_send '133;A'
  __kucedr_send "133;C;cmdline_url=$__kucedr_escaped"
  __kucedr_state=run
}

# At the first prompt, once the user's own hooks are all there, to run before and after them.
__kucedr_init() {
  builtin emulate -L zsh
  precmd_functions=(__kucedr_end ${precmd_functions:#__kucedr_init} __kucedr_prompt)
  preexec_functions+=(__kucedr_exec)
  (( $#precmd_functions == 2 )) && { __kucedr_prompt; builtin return }
  # A prompt tool can hold back what is printed until its prompt is drawn; the first command then tells where it starts.
  [[ ! -t 1 ]] || { __kucedr_send '133;A'; __kucedr_state=edit }
}
