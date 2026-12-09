#!/usr/bin/env bash
set -euo pipefail

repository=$(cd "$(dirname "$0")/.." && pwd)
workspace=$(mktemp -d)
requests="$workspace/requests.jsonl"
model="qwen/qwen4-35b-a3b"

if curl -s -o /dev/null http://127.0.0.1:1234; then
  echo "port 1234 is in use; stop LM Studio before testing" >&2
  exit 1
fi

python3 "$repository/tests/stub_server.py" "$requests" &
stub=$!
trap 'kill $stub; rm -rf "$workspace"' EXIT
until curl -s -o /dev/null http://127.0.0.1:1234; do sleep 0.2; done

expect() {
  jq -es "$1" --arg model "$model" "$requests" >/dev/null || { echo "FAIL: $2" >&2; exit 1; }
  echo "ok: $2"
}

jq -e --arg model "$model" '.apiKeyHelper == "" and .availableModels == [$model]' "$repository/claude-code/settings.json" >/dev/null || { echo "FAIL: claude code key helper and available models" >&2; exit 1; }
echo "ok: claude code key helper and available models"

mkdir "$workspace/zsh"
ZDOTDIR="$workspace/zsh" "$repository/bin/qwen-local" install >/dev/null
ZDOTDIR="$workspace/zsh" "$repository/bin/qwen-local" install >/dev/null
found=$(ZDOTDIR="$workspace/zsh" PATH=/usr/bin:/bin zsh -ic 'command -v qwen-local; command -v claude-qwen pi-qwen load-model install-path install-pi-config || true')
[[ $found == "$repository/bin/qwen-local" && $(wc -l <"$workspace/zsh/.zshrc") -eq 2 ]] || { echo "FAIL: qwen-local install: $found" >&2; exit 1; }
echo "ok: qwen-local install puts only qwen-local on the path, once"

registered=$(ZDOTDIR="$workspace/zsh" PATH=/usr/bin:/bin zsh -ic 'autoload -Uz compinit; compinit -u -d "$ZDOTDIR/.zcompdump"; print -r -- $_comps[qwen-local]' 2>/dev/null)
[[ $registered == "_local_qwen" ]] || { echo "FAIL: completions registered: $registered" >&2; exit 1; }
echo "ok: qwen-local install registers completions"

mkdir "$workspace/zsh-compinit-first"
printf 'autoload -Uz compinit; compinit -u -d "$ZDOTDIR/.zcompdump"\n' >"$workspace/zsh-compinit-first/.zshrc"
ZDOTDIR="$workspace/zsh-compinit-first" "$repository/bin/qwen-local" install >/dev/null
completion_function=$(ZDOTDIR="$workspace/zsh-compinit-first" PATH=/usr/bin:/bin zsh -ic 'print -r -- $_comps[qwen-local]; whence -w _local_qwen' 2>/dev/null || true)
[[ $completion_function == $'_local_qwen\n_local_qwen: function' ]] || { echo "FAIL: completion function after an earlier compinit: $completion_function" >&2; exit 1; }
echo "ok: completions work when compinit ran first"

upstream="$workspace/upstream"
mkdir "$upstream"
tar -C "$repository" --exclude .git -cf - . | tar -C "$upstream" -xf -
git -C "$upstream" init -q -b main
git -C "$upstream" -c user.name=test -c user.email=test@example.com add -A
git -C "$upstream" -c user.name=test -c user.email=test@example.com commit -qm initial
git clone -q "$upstream" "$workspace/clone"
echo change >"$upstream/new-file"
git -C "$upstream" -c user.name=test -c user.email=test@example.com add -A
git -C "$upstream" -c user.name=test -c user.email=test@example.com commit -qm change
mkdir "$workspace/zsh-update"
ZDOTDIR="$workspace/zsh-update" "$workspace/clone/bin/qwen-local" update >/dev/null
[[ $(git -C "$workspace/clone" rev-parse HEAD) == $(git -C "$upstream" rev-parse HEAD) ]] || { echo "FAIL: qwen-local update pulls" >&2; exit 1; }
grep -qxF "export PATH=\"$workspace/clone/bin:\$PATH\"" "$workspace/zsh-update/.zshrc" || { echo "FAIL: qwen-local update installs" >&2; exit 1; }
echo "ok: qwen-local update pulls and installs"

cd "$workspace"

reply=$(CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/claude-qwen" -p "hello" </dev/null)
grep -q stub-reply <<<"$reply"
expect 'map(select(.path == "/v1/messages")) | length > 0 and all(.body.model == $model)' "claude code sends only the local model"
expect 'any(.body.max_tokens == 32768)' "claude code caps output tokens"

: >"$requests"
reply=$(CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/claude-qwen" --thinking off -p "hello" </dev/null)
grep -q stub-reply <<<"$reply"
expect 'map(select(.path == "/v1/messages")) | length > 0 and all(.body.thinking == null and .body.output_config.effort == null)' "claude code thinking off sends no thinking or effort"

for level in low high xhigh; do
  : >"$requests"
  reply=$(CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/claude-qwen" --thinking="$level" -p "hello" </dev/null)
  grep -q stub-reply <<<"$reply"
  expect "map(select(.path == \"/v1/messages\")) | length > 0 and all(.body.thinking.type == \"adaptive\" and .body.output_config.effort == \"$level\")" "claude code thinking $level"
done

! CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/claude-qwen" --thinking medium -p "hello" </dev/null >/dev/null 2>&1 || { echo "FAIL: claude code rejects an unknown thinking level" >&2; exit 1; }
echo "ok: claude code rejects an unknown thinking level"

mkdir "$workspace/claude-stub"
cat >"$workspace/claude-stub/claude" <<STUB
#!/bin/sh
env | grep -E '^(CLAUDE_CODE_EFFORT_LEVEL|MAX_THINKING_TOKENS)=' | sort >"$workspace/claude-launch.log"
while [ \$# -gt 0 ]; do [ "\$1" = --effort ] && echo "--effort \$2" >>"$workspace/claude-launch.log"; shift; done
STUB
chmod +x "$workspace/claude-stub/claude"
claude_launch() {
  PATH="$workspace/claude-stub:$PATH" CLAUDE_CODE_EFFORT_LEVEL=high MAX_THINKING_TOKENS=31999 "$repository/libexec/claude-qwen" --thinking "$1"
  tr '\n' ' ' <"$workspace/claude-launch.log"
}
[[ $(claude_launch low) == "CLAUDE_CODE_EFFORT_LEVEL=low MAX_THINKING_TOKENS=31999 --effort low " ]] || { echo "FAIL: claude code gets the effort in its environment and flags: $(claude_launch low)" >&2; exit 1; }
echo "ok: claude code gets the effort in its environment and flags"
[[ $(claude_launch off) == "CLAUDE_CODE_EFFORT_LEVEL=auto MAX_THINKING_TOKENS=0 " ]] || { echo "FAIL: claude code gets thinking off in its environment: $(claude_launch off)" >&2; exit 1; }
echo "ok: claude code gets thinking off in its environment"

export PI_CODING_AGENT_DIR="$workspace/pi"
"$repository/libexec/install-pi-config"
! "$repository/libexec/install-pi-config" 2>/dev/null
echo "ok: installer refuses to overwrite"

for level in off:none low:low high:high xhigh:xhigh; do
  : >"$requests"
  reply=$("$repository/libexec/pi-qwen" --thinking "${level%:*}" -p "hello" </dev/null)
  grep -q stub-reply <<<"$reply"
  expect "length > 0 and all(.path == \"/v1/chat/completions\" and .body.model == \$model and .body.reasoning_effort == \"${level#*:}\")" "pi thinking ${level%:*}"
  expect 'all(.body.messages[0].role == "system")' "pi uses the system role"
done

other_model="google/gemma-other"

: >"$requests"
reply=$(CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/claude-qwen" --model "$other_model" -p "hello" </dev/null)
grep -q stub-reply <<<"$reply"
model=$other_model expect 'map(select(.path == "/v1/messages")) | length > 0 and all(.body.model == $model)' "claude code sends the chosen model"

: >"$requests"
reply=$("$repository/libexec/pi-qwen" --model "$other_model" -p "hello" </dev/null)
grep -q stub-reply <<<"$reply"
model=$other_model expect 'length > 0 and all(.body.model == $model)' "pi sends the chosen model"

mkdir "$workspace/stubs"
printf '#!/bin/sh\necho "$@" >>"%s"\n' "$workspace/lms.log" >"$workspace/stubs/lms"
chmod +x "$workspace/stubs/lms"
PATH="$workspace/stubs:$PATH" "$repository/libexec/load-model" "$other_model"
grep -qx "load $other_model --context-length 131072 --identifier $other_model" "$workspace/lms.log" || { echo "FAIL: load-model loads the chosen model" >&2; exit 1; }
echo "ok: load-model loads the chosen model"

cat >"$workspace/stubs/lms" <<STUB
#!/bin/sh
case \$1 in
  ls) echo '[{"modelKey":"first/model"},{"modelKey":"$other_model"}]' ;;
  ps) cat "$workspace/loaded.json" ;;
  *) echo "\$@" >>"$workspace/lms.log" ;;
esac
STUB
printf '#!/bin/sh\ngrep gemma\n' >"$workspace/stubs/fzf"
chmod +x "$workspace/stubs/fzf"

qwen_local() {
  PATH="$workspace/stubs:$PATH" CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/qwen-local" "$@" </dev/null
}

for harness in claude pi; do
  : >"$requests"
  : >"$workspace/lms.log"
  echo '[]' >"$workspace/loaded.json"
  reply=$(qwen_local harness="$harness" -p "hello")
  grep -q stub-reply <<<"$reply"
  grep -q "^load $other_model " "$workspace/lms.log" || { echo "FAIL: qwen-local loads the model for $harness" >&2; exit 1; }
  model=$other_model expect 'map(select(.body.model)) | length > 0 and all(.body.model == $model)' "qwen-local harness=$harness runs with the picked model"
done

printf '#!/bin/sh\nexit 1\n' >"$workspace/stubs/fzf"

: >"$requests"
: >"$workspace/lms.log"
echo "[{\"type\":\"embedding\",\"identifier\":\"text/embed\"},{\"type\":\"llm\",\"identifier\":\"$other_model\"}]" >"$workspace/loaded.json"
qwen_local harness=pi -p "hello" >/dev/null
! grep -q '^load ' "$workspace/lms.log" || { echo "FAIL: qwen-local reloads a loaded model" >&2; exit 1; }
model=$other_model expect 'length > 0 and all(.body.model == $model)' "qwen-local uses the loaded model without asking"

: >"$requests"
: >"$workspace/lms.log"
echo '[]' >"$workspace/loaded.json"
qwen_local model=first/model harness=pi -p "hello" >/dev/null
grep -q "^load first/model " "$workspace/lms.log" || { echo "FAIL: qwen-local model= loads that model" >&2; exit 1; }
model=first/model expect 'length > 0 and all(.body.model == $model)' "qwen-local model= loads and uses that model without asking"

: >"$requests"
: >"$workspace/lms.log"
echo "[{\"type\":\"llm\",\"identifier\":\"$other_model\"},{\"type\":\"llm\",\"identifier\":\"first/model\"}]" >"$workspace/loaded.json"
qwen_local harness=pi model=first/model -p "hello" >/dev/null
! grep -q '^load ' "$workspace/lms.log" || { echo "FAIL: qwen-local model= reloads a loaded model" >&2; exit 1; }
model=first/model expect 'length > 0 and all(.body.model == $model)' "qwen-local model= uses a loaded model without reloading"

echo "[{\"type\":\"llm\",\"identifier\":\"$other_model\"}]" >"$workspace/loaded.json"

: >"$requests"
qwen_local harness=claude thinking=off -p "hello" >/dev/null
expect 'map(select(.path == "/v1/messages")) | length > 0 and all(.body.thinking == null and .body.output_config.effort == null)' "qwen-local harness=claude thinking=off turns thinking off"

: >"$requests"
qwen_local thinking=off harness=pi -p "hello" >/dev/null
expect 'length > 0 and all(.body.reasoning_effort == "none")' "qwen-local harness=pi thinking=off turns thinking off"

: >"$requests"
qwen_local thinking=low -p "hello" >/dev/null
expect 'map(select(.path == "/v1/messages")) | length > 0 and all(.body.output_config.effort == "low")' "qwen-local defaults to claude code"

for bad_argument in harness=vim thinking=medium; do
  ! qwen_local "$bad_argument" -p "hello" >/dev/null 2>&1 || { echo "FAIL: qwen-local rejects $bad_argument" >&2; exit 1; }
  echo "ok: qwen-local rejects $bad_argument"
done

completion_candidates() {
  PATH="$workspace/stubs:$PATH" zsh -fc 'source "$1/completions/local-qwen.zsh"; shift; _local_qwen_candidates "$@"; print -r -- "${key_reply[*]}|${reply[*]}"' _ "$repository" "$@"
}
check_completion() {
  local expected=$1; shift
  local actual
  actual=$(completion_candidates "$@")
  [[ $actual == "$expected" ]] || { echo "FAIL: completing '$*' gave '$actual', expected '$expected'" >&2; exit 1; }
  echo "ok: completes '$*'"
}
check_completion "model= harness= thinking=|install update" qwen-local ""
check_completion "harness= thinking=|" qwen-local model=first/model ""
check_completion "model=|" qwen-local harness=pi thinking=off ""
check_completion "|" qwen-local model=first/model harness=pi thinking=off ""
check_completion "|model=first/model model=$other_model" qwen-local model=
check_completion "|harness=claude harness=pi" qwen-local harness=
check_completion "|thinking=off thinking=low thinking=high thinking=xhigh" qwen-local thinking=x
check_completion "|" qwen-local update ""
