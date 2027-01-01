_loco_backend_for_completion() {
  local arg
  for arg in "$@"; do
    case $arg in
      backend=*) print -r -- "${arg#backend=}"; return ;;
    esac
  done
  if [[ -n ${LOCO_BACKEND:-} ]]; then
    print -r -- "$LOCO_BACKEND"
    return
  fi
  local backend_file="${LOCO_HOME:-$HOME/.loco}/backend"
  if [[ -f $backend_file ]]; then
    tr -d '[:space:]' <"$backend_file"
    return
  fi
  print -r -- lmstudio
}

_loco_models_for_backend() {
  local backend=$1
  case $backend in
    omlx)
      curl -sf --connect-timeout 1 "${LOCO_OMLX_URL:-http://localhost:8000}/v1/models" 2>/dev/null \
        | jq -r '.data[]?.id // empty' 2>/dev/null
      ;;
    llama)
      curl -sf --connect-timeout 1 "${LOCO_LLAMA_URL:-http://localhost:8080}/v1/models" 2>/dev/null \
        | jq -r '.data[]?.id // empty' 2>/dev/null
      ;;
    *)
      lms ls --llm --json 2>/dev/null | jq -r '.[].modelKey' 2>/dev/null
      ;;
  esac
}

_loco_candidates() {
  local -a before=(${@[2,-2]})
  local current=${@[-1]}
  local -a values
  reply=()
  key_reply=()
  case $current in
    backend=*) values=(lmstudio omlx llama) ;;
    model=* | fast-model=*)
      local active_backend=$(_loco_backend_for_completion "${before[@]}")
      values=(${(f)"$(_loco_models_for_backend "$active_backend")"})
      ;;
    context=*) values=(32768 65536 131072 262144) ;;
    harness=*) values=(claude pi) ;;
    thinking=*) values=(off low high xhigh) ;;
    mockup=*) values=(on) ;;
    *)
      case ${before[1]:-} in
        install | update | uninstall | llama) return ;;
        tune) (( ${#before} == 1 )) && reply=(--status --dry-run); return ;;
        setup)
          if (( ${#before} == 1 )); then
            reply=(omlx)
          elif [[ ${before[2]:-} == omlx ]]; then
            reply=(--default --dry-run --skip-download --no-splash --no-start)
          fi
          return
          ;;
        plugin | plugins)
          if (( ${#before} == 1 )); then
            reply=(list install update uninstall enable disable details configure prune validate init test tag eval restore-set-aside marketplace sync help)
          elif [[ ${before[2]:-} == sync && ${#before} == 2 ]]; then
            reply=(on off status enable disable reset)
          elif [[ ${before[2]:-} == marketplace && ${#before} == 2 ]]; then
            reply=(list add update remove help)
          fi
          return
          ;;
        marketplace) (( ${#before} == 1 )) && reply=(list add update remove help); return ;;
        mcp) (( ${#before} == 1 )) && reply=(list get add add-json add-from-claude-desktop remove login logout reset-project-choices serve help); return ;;
        auto-mode) (( ${#before} == 1 )) && reply=(config defaults critique reset help); return ;;
        doctor | agents | attach | logs | stop | kill | rm | respawn | accept-program | purge | import) return ;;
      esac
      local key
      for key in backend model fast-model context harness thinking mockup; do
        (( ${before[(I)$key=*]} )) || key_reply+=($key=)
      done
      (( ${#before} )) || reply=(install update uninstall plugin marketplace mcp doctor agents attach logs stop rm respawn auto-mode accept-program purge import setup tune llama)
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
