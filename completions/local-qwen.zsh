_local_qwen_candidates() {
  local -a before=(${@[2,-2]})
  local thinking_levels=(off low high xhigh)
  reply=()
  if (( ${#before} == 0 )); then
    reply=(claude pi $thinking_levels install update)
  elif (( ${#before} == 1 )) && [[ ${before[1]} == (claude|pi) ]]; then
    reply=($thinking_levels)
  fi
}

fpath=(${0:A:h} $fpath)
autoload -Uz _local_qwen
if (( $+functions[compdef] )); then
  compdef _local_qwen qwen-local
fi
