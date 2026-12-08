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
