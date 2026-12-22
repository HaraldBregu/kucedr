# Read in place of the user's own .zshenv: gives back their startup folder, reads theirs, and then adds the marks of
# hooks.zsh to an interactive shell.
'builtin' 'typeset' -g __kucedr_dir=$ZDOTDIR
if [[ -n ${KUCEDR_ZDOTDIR+x} ]]; then
  'builtin' 'export' ZDOTDIR=$KUCEDR_ZDOTDIR
  'builtin' 'unset' KUCEDR_ZDOTDIR
else
  'builtin' 'unset' ZDOTDIR
fi
{
  [[ ! -r ${ZDOTDIR-$HOME}/.zshenv ]] || 'builtin' 'source' ${ZDOTDIR-$HOME}/.zshenv
} always {
  [[ ! -o interactive || ! -r $__kucedr_dir/hooks.zsh ]] || 'builtin' 'source' $__kucedr_dir/hooks.zsh
  'builtin' 'unset' __kucedr_dir
}
