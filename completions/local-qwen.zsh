_local_qwen_candidates() {
  local -a before=(${@[2,-2]})
  local current=${@[-1]}
  local -a values
  reply=()
  key_reply=()
  case $current in
    model=*) values=(${(f)"$(lms ls --llm --json 2>/dev/null | jq -r '.[].modelKey' 2>/dev/null)"}) ;;
    harness=*) values=(claude pi) ;;
    thinking=*) values=(off low high xhigh) ;;
    *)
      [[ ${before[1]:-} == (install|update) ]] && return
      local key
      for key in model harness thinking; do
        (( ${before[(I)$key=*]} )) || key_reply+=($key=)
      done
      (( ${#before} )) || reply=(install update)
      return
      ;;
  esac
  reply=(${current%%=*}=${^values})
}

fpath=(${0:A:h} $fpath)
autoload -Uz _local_qwen
if (( $+functions[compdef] )); then
  compdef _local_qwen qwen-local
fi
