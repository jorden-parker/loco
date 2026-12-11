_loco_candidates() {
  local -a before=(${@[2,-2]})
  local current=${@[-1]}
  local -a values
  reply=()
  key_reply=()
  case $current in
    model=*) values=(${(f)"$(lms ls --llm --json 2>/dev/null | jq -r '.[].modelKey' 2>/dev/null)"}) ;;
    harness=*) values=(claude pi) ;;
    thinking=*) values=(off low high xhigh) ;;
    mockup=*) values=(on) ;;
    *)
      case ${before[1]:-} in
        install | update | uninstall) return ;;
        plugin) (( ${#before} == 1 )) && reply=(install update uninstall enable disable); return ;;
        marketplace) (( ${#before} == 1 )) && reply=(add update remove); return ;;
      esac
      local key
      for key in model harness thinking mockup; do
        (( ${before[(I)$key=*]} )) || key_reply+=($key=)
      done
      (( ${#before} )) || reply=(install update uninstall plugin marketplace)
      return
      ;;
  esac
  reply=(${current%%=*}=${^values})
}

fpath=(${0:A:h} $fpath)
autoload -Uz _loco
if (( $+functions[compdef] )); then
  compdef _loco loco
fi
