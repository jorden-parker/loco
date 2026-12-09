_local_qwen_thinking_levels=(off low high xhigh)

_local_qwen_models() {
  reply=(${(f)"$(lms ls --llm --json 2>/dev/null | jq -r '.[].modelKey' 2>/dev/null)"})
}

_local_qwen_candidates() {
  local service=$1
  shift
  local -a arguments=("$@")
  local current=${arguments[-1]}
  local previous=${arguments[-2]:-}
  local -a before=(${arguments[1,-2]})
  reply=()
  case $service in
    qwen-local)
      if (( ${#before} == 0 )); then
        reply=(claude pi $_local_qwen_thinking_levels)
      elif (( ${#before} == 1 )) && [[ ${before[1]} == (claude|pi) ]]; then
        reply=($_local_qwen_thinking_levels)
      fi
      ;;
    claude-qwen | pi-qwen)
      case $previous in
        --thinking) reply=($_local_qwen_thinking_levels) ;;
        --model) _local_qwen_models ;;
        *) [[ $current == -* ]] && reply=(--model --thinking) ;;
      esac
      ;;
    load-model)
      (( ${#before} == 0 )) && _local_qwen_models
      ;;
  esac
}

fpath=(${0:A:h} $fpath)
if (( $+functions[compdef] )); then
  compdef _local_qwen qwen-local claude-qwen pi-qwen load-model
fi
