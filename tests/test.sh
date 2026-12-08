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
ZDOTDIR="$workspace/zsh" "$repository/bin/install-path" >/dev/null
ZDOTDIR="$workspace/zsh" "$repository/bin/install-path" >/dev/null
found=$(ZDOTDIR="$workspace/zsh" PATH=/usr/bin:/bin zsh -ic 'command -v claude-qwen')
[[ $found == "$repository/bin/claude-qwen" && $(wc -l <"$workspace/zsh/.zshrc") -eq 1 ]] || { echo "FAIL: path installer" >&2; exit 1; }
echo "ok: path installer adds the commands once"

cd "$workspace"

reply=$(CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/claude-qwen" -p "hello" </dev/null)
grep -q stub-reply <<<"$reply"
expect 'map(select(.path == "/v1/messages")) | length > 0 and all(.body.model == $model)' "claude code sends only the local model"
expect 'any(.body.max_tokens == 32768)' "claude code caps output tokens"

export PI_CODING_AGENT_DIR="$workspace/pi"
"$repository/bin/install-pi-config"
! "$repository/bin/install-pi-config" 2>/dev/null
echo "ok: installer refuses to overwrite"

for level in off:none low:low high:high xhigh:xhigh; do
  : >"$requests"
  reply=$("$repository/bin/pi-qwen" --thinking "${level%:*}" -p "hello" </dev/null)
  grep -q stub-reply <<<"$reply"
  expect "length > 0 and all(.path == \"/v1/chat/completions\" and .body.model == \$model and .body.reasoning_effort == \"${level#*:}\")" "pi thinking ${level%:*}"
  expect 'all(.body.messages[0].role == "system")' "pi uses the system role"
done

other_model="google/gemma-other"

: >"$requests"
reply=$(CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/claude-qwen" --model "$other_model" -p "hello" </dev/null)
grep -q stub-reply <<<"$reply"
model=$other_model expect 'map(select(.path == "/v1/messages")) | length > 0 and all(.body.model == $model)' "claude code sends the chosen model"

: >"$requests"
reply=$("$repository/bin/pi-qwen" --model "$other_model" -p "hello" </dev/null)
grep -q stub-reply <<<"$reply"
model=$other_model expect 'length > 0 and all(.body.model == $model)' "pi sends the chosen model"

mkdir "$workspace/stubs"
printf '#!/bin/sh\necho "$@" >>"%s"\n' "$workspace/lms.log" >"$workspace/stubs/lms"
chmod +x "$workspace/stubs/lms"
PATH="$workspace/stubs:$PATH" "$repository/bin/load-model" "$other_model"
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

for tool in claude pi; do
  : >"$requests"
  : >"$workspace/lms.log"
  echo '[]' >"$workspace/loaded.json"
  reply=$(PATH="$workspace/stubs:$PATH" CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/qwen-local" "$tool" -p "hello" </dev/null)
  grep -q stub-reply <<<"$reply"
  grep -q "^load $other_model " "$workspace/lms.log" || { echo "FAIL: qwen-local loads the model for $tool" >&2; exit 1; }
  model=$other_model expect 'map(select(.body.model)) | length > 0 and all(.body.model == $model)' "qwen-local runs $tool with the picked model"
done

: >"$requests"
: >"$workspace/lms.log"
echo "[{\"type\":\"embedding\",\"identifier\":\"text/embed\"},{\"type\":\"llm\",\"identifier\":\"$other_model\"}]" >"$workspace/loaded.json"
printf '#!/bin/sh\nexit 1\n' >"$workspace/stubs/fzf"
PATH="$workspace/stubs:$PATH" "$repository/bin/qwen-local" pi -p "hello" </dev/null >/dev/null
! grep -q '^load ' "$workspace/lms.log" || { echo "FAIL: qwen-local reloads a loaded model" >&2; exit 1; }
model=$other_model expect 'length > 0 and all(.body.model == $model)' "qwen-local uses the loaded model without asking"
