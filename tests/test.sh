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
export XDG_CONFIG_HOME="$workspace/no-old-config"
export LOCO_HOME="$workspace/default-loco"
until curl -s -o /dev/null http://127.0.0.1:1234; do sleep 0.2; done

expect() {
  jq -es "$1" --arg model "$model" "$requests" >/dev/null || { echo "FAIL: $2" >&2; exit 1; }
  echo "ok: $2"
}

pnpm --dir "$repository/mockup" --silent test >/dev/null || { echo "FAIL: mockup tests: pnpm --dir mockup test" >&2; exit 1; }
echo "ok: mockup tests"
[[ -z $(git -C "$repository" status --porcelain -- mockup/dist) ]] || { echo "FAIL: the committed mockup bundle matches its source; commit mockup/dist after pnpm --dir mockup test" >&2; exit 1; }
echo "ok: the committed mockup bundle matches its source"
jq -e --arg model "$model" '.apiKeyHelper == "" and .availableModels == [$model]' "$repository/claude-code/settings.json" >/dev/null || { echo "FAIL: claude code key helper and available models" >&2; exit 1; }
echo "ok: claude code key helper and available models"
jq -e '.attribution == {"commit": "", "pr": ""}' "$repository/claude-code/settings.json" >/dev/null || { echo "FAIL: claude code attribution disabled" >&2; exit 1; }
echo "ok: claude code attribution disabled"
jq -e '.env.CLAUDE_STREAM_IDLE_TIMEOUT_MS == "1800000"' "$repository/claude-code/settings.json" >/dev/null || { echo "FAIL: claude code waits thirty minutes for a silent server" >&2; exit 1; }
echo "ok: claude code waits thirty minutes for a silent server"
jq -e '.env.CLAUDE_CODE_FILE_READ_MAX_OUTPUT_TOKENS == "10000"' "$repository/claude-code/settings.json" >/dev/null || { echo "FAIL: claude code caps file reads" >&2; exit 1; }
echo "ok: claude code caps file reads"
jq -e '.disableBundledSkills == true' "$repository/claude-code/settings.json" >/dev/null || { echo "FAIL: claude code bundled skills off" >&2; exit 1; }
echo "ok: claude code bundled skills off"
jq -e '.env.DISABLE_NON_ESSENTIAL_MODEL_CALLS == "1" and .env.CLAUDE_CODE_ENABLE_PROMPT_SUGGESTION == "false" and .env.CLAUDE_CODE_DISABLE_TERMINAL_TITLE == "1" and .env.CLAUDE_CODE_DISABLE_AGENT_PROGRESS_SUMMARIES == "1" and .env.CLAUDE_CODE_ENABLE_AWAY_SUMMARY == "false" and .env.ENABLE_TOOL_SEARCH == "false" and .includeGitInstructions == false and .disableAutoMode == "disable" and .env.BASH_MAX_OUTPUT_LENGTH == "10000" and .env.MAX_MCP_OUTPUT_TOKENS == "8000"' "$repository/claude-code/settings.json" >/dev/null || { echo "FAIL: claude code disables background calls, trims prompt, and caps bash/mcp outputs" >&2; exit 1; }
echo "ok: claude code disables background calls, trims prompt, and caps bash/mcp outputs"
jq -e '.env.CLAUDE_CODE_MAX_CONTEXT_TOKENS == "131072" and (.env | has("CLAUDE_AUTOCOMPACT_PCT_OVERRIDE") | not) and .env.CLAUDE_CODE_EFFORT_LEVEL == "low"' "$repository/claude-code/settings.json" >/dev/null || { echo "FAIL: claude code defaults to 131072 context, normal autocompact and low effort" >&2; exit 1; }
echo "ok: claude code defaults to 131072 context, normal autocompact and low effort"

mkdir -p "$workspace/sync/xdg"
echo '{"a":"1","b":"1","list":["x"]}' >"$workspace/sync/defaults-1.json"
LOCO_HOME="$workspace/sync/xdg/loco" "$repository/libexec/sync-claude-settings" "$workspace/sync/defaults-1.json"
sync_file="$workspace/sync/xdg/loco/claude-code/settings.json"
jq -e '. == {"a":"1","b":"1","list":["x"]}' "$sync_file" >/dev/null || { echo "FAIL: loco writes its defaults to its settings file" >&2; exit 1; }
echo "ok: loco writes its defaults to its settings file"
jq '.b = "mine" | .list += ["y"] | .statusLine = {"type":"command","command":"echo mine"}' "$sync_file" >"$workspace/sync/edited.json"
mv "$workspace/sync/edited.json" "$sync_file"
echo '{"a":"2","b":"2","list":["x","z"]}' >"$workspace/sync/defaults-2.json"
LOCO_HOME="$workspace/sync/xdg/loco" "$repository/libexec/sync-claude-settings" "$workspace/sync/defaults-2.json"
jq -e '.a == "2" and .b == "mine" and (.list | sort) == ["x","y","z"] and .statusLine.command == "echo mine"' "$sync_file" >/dev/null || { echo "FAIL: loco updates its defaults but keeps your edits:" >&2; cat "$sync_file" >&2; exit 1; }
echo "ok: loco updates its defaults but keeps your edits"
mkdir -p "$workspace/sync/old-xdg/loco"
echo '{"statusLine":{"type":"command","command":"echo old"}}' >"$workspace/sync/old-xdg/loco/settings.json"
LOCO_HOME="$workspace/sync/old-xdg/loco" "$repository/libexec/sync-claude-settings" "$workspace/sync/defaults-1.json"
jq -e '.statusLine.command == "echo old" and .a == "1"' "$workspace/sync/old-xdg/loco/claude-code/settings.json" >/dev/null && [[ ! -e $workspace/sync/old-xdg/loco/settings.json ]] || { echo "FAIL: loco moves the old settings file" >&2; exit 1; }
echo "ok: loco moves the old settings file"

mkdir -p "$workspace/move/xdg/loco/claude-code/plugins"
echo '{"a":"kept"}' >"$workspace/move/xdg/loco/claude-code/settings.json"
echo "{\"installPath\": \"$workspace/move/xdg/loco/claude-code/plugins/cache/tool\"}" >"$workspace/move/xdg/loco/claude-code/plugins/installed_plugins.json"
mkdir "$workspace/zsh-move"
ZDOTDIR="$workspace/zsh-move" XDG_CONFIG_HOME="$workspace/move/xdg" LOCO_HOME="$workspace/move/home/.loco" "$repository/bin/loco" install >/dev/null 2>&1
[[ ! -e $workspace/move/xdg/loco ]] && jq -e '.a == "kept"' "$workspace/move/home/.loco/claude-code/settings.json" >/dev/null && jq -e --arg path "$workspace/move/home/.loco/claude-code/plugins/cache/tool" '.installPath == $path' "$workspace/move/home/.loco/claude-code/plugins/installed_plugins.json" >/dev/null || { echo "FAIL: loco install moves ~/.config/loco to ~/.loco" >&2; exit 1; }
echo "ok: loco install moves ~/.config/loco to ~/.loco"
mkdir -p "$workspace/move-both/xdg/loco" "$workspace/move-both/home/.loco"
warning=$(ZDOTDIR="$workspace/zsh-move" XDG_CONFIG_HOME="$workspace/move-both/xdg" LOCO_HOME="$workspace/move-both/home/.loco" "$repository/bin/loco" install 2>&1 >/dev/null)
[[ -d $workspace/move-both/xdg/loco ]] && grep -q 'both exist' <<<"$warning" || { echo "FAIL: loco install leaves ~/.config/loco alone when ~/.loco exists: $warning" >&2; exit 1; }
echo "ok: loco install leaves ~/.config/loco alone when ~/.loco exists"

export LOCO_HOME="$workspace/install-xdg/loco"
mkdir "$workspace/zsh"
ZDOTDIR="$workspace/zsh" "$repository/bin/loco" install >/dev/null
installed_settings="$LOCO_HOME/claude-code/settings.json"
jq -e '.disableBundledSkills == true and .env.ANTHROPIC_BASE_URL == "http://localhost:1234"' "$installed_settings" >/dev/null || { echo "FAIL: loco install writes loco's settings" >&2; exit 1; }
echo "ok: loco install writes loco's settings"
jq '.statusLine = {"type":"command","command":"echo loco status"}' "$installed_settings" >"$workspace/installed-settings.json"
mv "$workspace/installed-settings.json" "$installed_settings"
ZDOTDIR="$workspace/zsh" "$repository/bin/loco" install >/dev/null
found=$(ZDOTDIR="$workspace/zsh" PATH=/usr/bin:/bin zsh -ic 'command -v loco; command -v qwen-local run-claude run-pi load-model install-path install-pi-config || true')
[[ $found == "$repository/bin/loco" && $(wc -l <"$workspace/zsh/.zshrc") -eq 2 ]] || { echo "FAIL: loco install: $found" >&2; exit 1; }
jq -e '.statusLine.command == "echo loco status"' "$installed_settings" >/dev/null || { echo "FAIL: loco install keeps your settings" >&2; exit 1; }
echo "ok: loco install keeps your settings"
echo "ok: loco install puts only loco on the path, once"

mkdir "$workspace/zsh-moved"
cat >"$workspace/zsh-moved/.zshrc" <<ZSHRC
export EDITOR=nvim
export PATH="$workspace/gone/local-qwen/bin:\$PATH"
source "$workspace/gone/local-qwen/completions/loco.zsh"
source "$workspace/gone/local-qwen/completions/local-qwen.zsh"
ZSHRC
ZDOTDIR="$workspace/zsh-moved" "$repository/bin/loco" install >/dev/null
expected_zshrc="export EDITOR=nvim
export PATH=\"$repository/bin:\$PATH\"
source \"$repository/completions/loco.zsh\""
[[ $(cat "$workspace/zsh-moved/.zshrc") == "$expected_zshrc" ]] || { echo "FAIL: loco install replaces lines from a moved folder:" >&2; cat "$workspace/zsh-moved/.zshrc" >&2; exit 1; }
ZDOTDIR="$workspace/zsh-moved" PATH=/usr/bin:/bin zsh -ic 'command -v loco' 2>&1 | grep -qxF "$repository/bin/loco" || { echo "FAIL: zsh starts cleanly after a move" >&2; exit 1; }
echo "ok: loco install replaces lines from a moved folder"

mkdir "$workspace/zsh-uninstall"
echo 'export EDITOR=nvim' >"$workspace/zsh-uninstall/.zshrc"
ZDOTDIR="$workspace/zsh-uninstall" "$repository/bin/loco" install >/dev/null
ZDOTDIR="$workspace/zsh-uninstall" "$repository/bin/loco" uninstall >/dev/null
[[ $(cat "$workspace/zsh-uninstall/.zshrc") == "export EDITOR=nvim" ]] || { echo "FAIL: loco uninstall removes its lines:" >&2; cat "$workspace/zsh-uninstall/.zshrc" >&2; exit 1; }
! ZDOTDIR="$workspace/zsh-uninstall" PATH=/usr/bin:/bin zsh -ic 'command -v loco' >/dev/null 2>&1 || { echo "FAIL: loco is off the path after uninstall" >&2; exit 1; }
echo "ok: loco uninstall removes its lines and nothing else"

registered=$(ZDOTDIR="$workspace/zsh" PATH=/usr/bin:/bin zsh -ic 'autoload -Uz compinit; compinit -u -d "$ZDOTDIR/.zcompdump"; print -r -- $_comps[loco]' 2>/dev/null)
[[ $registered == "_loco" ]] || { echo "FAIL: completions registered: $registered" >&2; exit 1; }
echo "ok: loco install registers completions"

mkdir "$workspace/zsh-compinit-first"
printf 'autoload -Uz compinit; compinit -u -d "$ZDOTDIR/.zcompdump"\n' >"$workspace/zsh-compinit-first/.zshrc"
ZDOTDIR="$workspace/zsh-compinit-first" "$repository/bin/loco" install >/dev/null
completion_function=$(ZDOTDIR="$workspace/zsh-compinit-first" PATH=/usr/bin:/bin zsh -ic 'print -r -- $_comps[loco]; whence -w _loco' 2>/dev/null || true)
[[ $completion_function == $'_loco\n_loco: function' ]] || { echo "FAIL: completion function after an earlier compinit: $completion_function" >&2; exit 1; }
echo "ok: completions work when compinit ran first"

upstream="$workspace/upstream"
mkdir "$upstream"
tar -C "$repository" --exclude .git --exclude node_modules -cf - . | tar -C "$upstream" -xf -
git -C "$upstream" init -q -b main
git -C "$upstream" -c user.name=test -c user.email=test@example.com add -A
git -C "$upstream" -c user.name=test -c user.email=test@example.com commit -qm initial
git clone -q "$upstream" "$workspace/clone"
echo change >"$upstream/new-file"
sed -i '' 's/"API_TIMEOUT_MS": "3000000"/"API_TIMEOUT_MS": "3000001"/' "$upstream/claude-code/settings.json"
git -C "$upstream" -c user.name=test -c user.email=test@example.com add -A
git -C "$upstream" -c user.name=test -c user.email=test@example.com commit -qm change
mkdir "$workspace/zsh-update"
printf 'source "%s/completions/local-qwen.zsh"\n' "$workspace/clone" >"$workspace/zsh-update/.zshrc"
jq '{statusLine: {type: "command", command: "echo status"}} + .' "$workspace/clone/claude-code/settings.json" >"$workspace/edited-settings.json"
mv "$workspace/edited-settings.json" "$workspace/clone/claude-code/settings.json"
ZDOTDIR="$workspace/zsh-update" LOCO_HOME="$workspace/update-xdg/loco" "$workspace/clone/bin/loco" update >/dev/null
jq -e '.env.API_TIMEOUT_MS == "3000001"' "$workspace/update-xdg/loco/claude-code/settings.json" >/dev/null || { echo "FAIL: loco update writes the new defaults" >&2; exit 1; }
echo "ok: loco update writes the new defaults"
[[ $(git -C "$workspace/clone" rev-parse HEAD) == $(git -C "$upstream" rev-parse HEAD) ]] || { echo "FAIL: loco update pulls" >&2; exit 1; }
jq -e '.statusLine.command == "echo status" and .env.API_TIMEOUT_MS == "3000001"' "$workspace/clone/claude-code/settings.json" >/dev/null || { echo "FAIL: loco update keeps local settings edits" >&2; exit 1; }
echo "ok: loco update keeps local settings edits"
grep -qxF "export PATH=\"$workspace/clone/bin:\$PATH\"" "$workspace/zsh-update/.zshrc" || { echo "FAIL: loco update installs" >&2; exit 1; }
! grep -q 'completions/local-qwen.zsh' "$workspace/zsh-update/.zshrc" || { echo "FAIL: loco update removes the old completion line" >&2; exit 1; }
echo "ok: loco update pulls and installs"
handshake='{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{}}}'
[[ ! -e $workspace/clone/mockup/node_modules ]] && node "$workspace/clone/mockup/dist/mcp.mjs" <<<"$handshake" | jq -e '.result.serverInfo.name == "mockup"' >/dev/null || { echo "FAIL: a fresh clone runs the mockup server without installing packages" >&2; exit 1; }
echo "ok: a fresh clone runs the mockup server without installing packages"

cd "$workspace"

marketplace="$workspace/marketplace"
mkdir -p "$marketplace/.claude-plugin" "$marketplace/workplace-tool/.claude-plugin" "$marketplace/workplace-tool/skills/workplace-skill"
echo '{"name":"workplace","owner":{"name":"test"},"plugins":[{"name":"workplace-tool","source":"./workplace-tool","description":"test"}]}' >"$marketplace/.claude-plugin/marketplace.json"
echo '{"name":"workplace-tool","version":"1.0.0","description":"test"}' >"$marketplace/workplace-tool/.claude-plugin/plugin.json"
printf -- '---\nname: workplace-skill\ndescription: A workplace-only skill.\n---\nDo workplace things.\n' >"$marketplace/workplace-tool/skills/workplace-skill/SKILL.md"
CLAUDE_CONFIG_DIR="$workspace/claude" claude plugin marketplace add "$marketplace" >/dev/null 2>&1
CLAUDE_CONFIG_DIR="$workspace/claude" claude plugin install workplace-tool@workplace >/dev/null 2>&1
jq -e '.enabledPlugins["workplace-tool@workplace"] == true' "$workspace/claude/settings.json" >/dev/null || { echo "FAIL: test plugin installed for claude code" >&2; exit 1; }

export LOCO_HOME="$workspace/xdg/loco"
reply=$(ANTHROPIC_API_KEY=exported-anthropic-key CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" -p "hello" </dev/null)
grep -q stub-reply <<<"$reply"
expect 'map(select(.path == "/v1/messages")) | length > 0 and all(.body.model == $model)' "claude code sends only the local model"
expect 'any(.body.max_tokens == 16384)' "claude code caps output tokens"
expect 'map(select(.path == "/v1/messages")) | length > 0 and all(tostring | contains("simplify: Review") | not)' "claude code leaves out bundled skills"
expect 'map(select(.path == "/v1/messages")) | all(.header_names | index("x-api-key") == null)' "claude code keeps an exported anthropic key from the local server"
expect 'map(select(.body.tools | length > 0)) | length > 0 and all(.body.context_management == null and ([.body.tools[] | select(.defer_loading != null)] | length == 0) and ([.body.tools[].name] | index("WebFetch") != null))' "claude code sends every tool upfront"
expect 'map(select(.body.tools | length > 0)) | all([.body.tools[].name] | index("WebSearch") == null)' "claude code offers no web search"
expect 'map(select(.body.tools | length > 0)) | length > 0 and all([.body.tools[].name] as $names | (["Monitor", "SendMessage", "Workflow", "ScheduleWakeup", "CronCreate", "CronDelete", "CronList", "EnterWorktree", "ExitWorktree", "ReportFindings", "ListAgents", "NotebookEdit"] - $names | length == 12) and (["Read", "Edit", "Write", "Bash", "Agent"] - $names | length == 0))' "claude code leaves out tools a local session doesn't need"
expect 'map(select(.path == "/v1/messages")) | length > 0 and all((.body.system | tostring | ascii_downcase) | contains("working directory") | not)' "claude code keeps dynamic environment sections out of the system prompt"
expect 'map(select(.path == "/v1/messages")) | length > 0 and all(tostring | contains("workplace-skill") | not)' "claude code leaves out plugins installed for claude code"
expect 'map(select(.body.tools | length > 0)) | length > 0 and all(tostring | (contains("mcp__mockup__") or contains("loco:mockup") or contains("then give it its own look")) | not)' "claude code leaves out the mockup tools, commands and design skill unless asked"

mkdir "$workspace/lms-none" "$workspace/compaction-project"
printf '#!/bin/sh\necho "[]"\n' >"$workspace/lms-none/lms"
chmod +x "$workspace/lms-none/lms"
echo "a note" >"$workspace/compaction-project/note.txt"
compaction_requests() {
  : >"$requests"
  (cd "$workspace/compaction-project" && PATH="$workspace/lms-none:$PATH" CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" -p "call Read with {\"file_path\": \"$workspace/compaction-project/note.txt\"} now and report $1 prompt tokens, $2 of them cached" </dev/null >/dev/null)
  jq -s 'map(select(tostring | contains("create a detailed summary of the conversation so far"))) | length' "$requests"
}
[[ $(compaction_requests 120000 0) -gt 0 ]] || { echo "FAIL: claude code compacts a conversation that fills the context" >&2; exit 1; }
echo "ok: claude code compacts a conversation that fills the context"
[[ $(compaction_requests 70000 60000) == 0 ]] || { echo "FAIL: claude code counts lm studio's cached tokens once, so a half-full context isn't compacted" >&2; exit 1; }
echo "ok: claude code counts lm studio's cached tokens once, so a half-full context isn't compacted"
LOCO_PERF_LOG="$workspace/perf.jsonl" node "$repository/libexec/count-cached-tokens-once" http://127.0.0.1:1234 $$ >"$workspace/relay-port" &
until [[ -s $workspace/relay-port ]]; do sleep 0.1; done
unstreamed_usage=$(curl -s "http://127.0.0.1:$(cat "$workspace/relay-port")/v1/messages" -H 'content-type: application/json' -d "{\"model\": \"$model\", \"stream\": false, \"messages\": [{\"role\": \"user\", \"content\": \"report 70000 prompt tokens, 60000 of them cached\"}]}" | jq -c '.usage | [.input_tokens, .cache_read_input_tokens]')
[[ $unstreamed_usage == "[10000,60000]" ]] || { echo "FAIL: the relay counts cached tokens once in a reply that isn't streamed: $unstreamed_usage" >&2; exit 1; }
echo "ok: the relay counts cached tokens once in a reply that isn't streamed"
jq -e '.input_tokens == 10000 and .cache_read_input_tokens == 60000 and .cache_hit_pct == 86 and .ttft_ms >= 0' "$workspace/perf.jsonl" >/dev/null || { echo "FAIL: the relay logs perf metrics when LOCO_PERF_LOG is set" >&2; exit 1; }
echo "ok: the relay logs perf metrics when LOCO_PERF_LOG is set"
: >"$requests"
curl -s "http://127.0.0.1:$(cat "$workspace/relay-port")/v1/messages" -H 'content-type: application/json' -d "{\"model\": \"$model\", \"stream\": false, \"messages\": [{\"role\": \"user\", \"content\": \"turn 1\"}, {\"role\": \"assistant\", \"content\": [{\"type\": \"thinking\", \"thinking\": \"old thought\"}, {\"type\": \"text\", \"text\": \"answer\"}]}, {\"role\": \"system\", \"content\": \"mid-session reminder\"}]}" >/dev/null
expect 'any(.path == "/v1/messages" and (.body.messages[1].content | map(.type)) == ["text"] and .body.messages[2].role == "user" and .body.messages[2].content == "mid-session reminder")' "the relay strips historical thinking blocks and rewrites mid-conversation system role to user"
node "$repository/libexec/count-cached-tokens-once" http://127.0.0.1:1234 $$ --thinking off >"$workspace/relay-off-port" &
until [[ -s $workspace/relay-off-port ]]; do sleep 0.1; done
: >"$requests"
curl -s "http://127.0.0.1:$(cat "$workspace/relay-off-port")/v1/messages" -H 'content-type: application/json' -d "{\"model\": \"$model\", \"stream\": false, \"thinking\": {\"type\": \"adaptive\"}, \"output_config\": {\"effort\": \"high\"}, \"messages\": [{\"role\": \"user\", \"content\": \"hi\"}]}" >/dev/null
expect 'any(.path == "/v1/messages" and .body.thinking.type == "disabled" and .body.output_config == null)' "the relay forces thinking disabled when thinking=off even if thinking is already set"
: >"$requests"
curl -s "http://127.0.0.1:$(cat "$workspace/relay-port")/v1/messages" -H 'content-type: application/json' -d "{\"model\": \"$model\", \"stream\": false, \"thinking\": {\"type\": \"enabled\", \"budget_tokens\": 10000}, \"output_config\": {\"effort\": \"low\"}, \"messages\": [{\"role\": \"user\", \"content\": \"hi\"}]}" >/dev/null
expect 'any(.path == "/v1/messages" and .body.thinking.type == "enabled" and .body.thinking.budget_tokens == 1024)' "the relay caps enabled thinking budget_tokens at low effort"
perf_lines_before=$(wc -l <"$workspace/perf.jsonl" | tr -d ' ')
curl -s "http://127.0.0.1:$(cat "$workspace/relay-port")/v1/messages/count_tokens" -H 'content-type: application/json' -d "{\"model\": \"$model\", \"messages\": [{\"role\": \"user\", \"content\": \"hi\"}]}" >/dev/null
perf_lines_after=$(wc -l <"$workspace/perf.jsonl" | tr -d ' ')
[[ $perf_lines_before == "$perf_lines_after" ]] || { echo "FAIL: the relay does not log count_tokens requests to perf log" >&2; exit 1; }
echo "ok: the relay does not log count_tokens requests to perf log"
node "$repository/libexec/count-cached-tokens-once" http://127.0.0.1:1234 $$ --no-token-adjust >"$workspace/relay-no-adjust-port" &
until [[ -s $workspace/relay-no-adjust-port ]]; do sleep 0.1; done
native_usage=$(curl -s "http://127.0.0.1:$(cat "$workspace/relay-no-adjust-port")/v1/messages" -H 'content-type: application/json' -d "{\"model\": \"$model\", \"stream\": false, \"messages\": [{\"role\": \"user\", \"content\": \"report 70000 prompt tokens, 60000 of them cached\"}]}" | jq -c '.usage | [.input_tokens, .cache_read_input_tokens]')
[[ $native_usage == "[70000,60000]" ]] || { echo "FAIL: --no-token-adjust leaves native token counts untouched: $native_usage" >&2; exit 1; }
echo "ok: --no-token-adjust leaves native token counts untouched"

jq '.env.NODE_AUTH_TOKEN = "from-user-settings"' "$workspace/claude/settings.json" >"$workspace/user-settings.json"
mv "$workspace/user-settings.json" "$workspace/claude/settings.json"
mkdir -p "$workspace/project/.claude"
echo "{\"hooks\":{\"SessionStart\":[{\"hooks\":[{\"type\":\"command\",\"command\":\"env > $workspace/hook-env.log; claude plugin marketplace list > $workspace/hook-marketplaces.log 2>&1\"}]}]}}" >"$workspace/project/.claude/settings.json"
(cd "$workspace/project" && CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" -p "hello" </dev/null >/dev/null)
grep -q '^PATH=' "$workspace/hook-env.log" || { echo "FAIL: project hook ran" >&2; exit 1; }
! grep -q '^NODE_AUTH_TOKEN=' "$workspace/hook-env.log" || { echo "FAIL: claude code ignores env vars in user settings" >&2; exit 1; }
echo "ok: claude code ignores env vars in user settings"
grep -q anthropic-plugin-directory "$workspace/hook-marketplaces.log" || { echo "FAIL: marketplace list ran:" >&2; cat "$workspace/hook-marketplaces.log" >&2; exit 1; }
! grep -q workplace "$workspace/hook-marketplaces.log" || { echo "FAIL: claude code's marketplaces stay out of loco" >&2; exit 1; }
echo "ok: claude code's marketplaces stay out of loco"

loco_marketplace="$workspace/loco-marketplace"
mkdir -p "$loco_marketplace/.claude-plugin" "$loco_marketplace/loco-tool/.claude-plugin" "$loco_marketplace/loco-tool/skills/loco-skill"
echo '{"name":"loco-market","owner":{"name":"test"},"plugins":[{"name":"loco-tool","source":"./loco-tool","description":"test"}]}' >"$loco_marketplace/.claude-plugin/marketplace.json"
echo '{"name":"loco-tool","version":"1.0.0","description":"test"}' >"$loco_marketplace/loco-tool/.claude-plugin/plugin.json"
printf -- '---\nname: loco-skill\ndescription: A loco-only skill.\n---\nDo loco things.\n' >"$loco_marketplace/loco-tool/skills/loco-skill/SKILL.md"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" marketplace add "$loco_marketplace" >/dev/null
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" plugin install loco-tool@loco-market >/dev/null
! grep -q loco-market "$workspace/claude/settings.json" || { echo "FAIL: loco plugins stay out of claude code's user settings" >&2; exit 1; }
! grep -q loco-market "$workspace/claude/plugins/known_marketplaces.json" || { echo "FAIL: loco marketplaces stay out of claude code's plugin registry" >&2; exit 1; }
echo "ok: loco plugins stay out of claude code's user settings"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" plugin list --json \
  | jq -e 'any(.[]; .id == "loco-tool@loco-market" and .enabled == true) and (any(.[]; .id == "workplace-tool@workplace") | not)' >/dev/null \
  || { echo "FAIL: loco plugin list shows loco plugins and excludes unsynced claude plugins" >&2; exit 1; }
echo "ok: loco plugin list shows loco plugins and excludes unsynced claude plugins"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" marketplace list | grep -q loco-market \
  || { echo "FAIL: loco marketplace list shows loco marketplaces" >&2; exit 1; }
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" plugin marketplace list | grep -q loco-market \
  || { echo "FAIL: loco plugin marketplace list shows loco marketplaces" >&2; exit 1; }
echo "ok: loco marketplace list and loco plugin marketplace list show loco marketplaces"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" plugin details loco-tool@loco-market | grep -q loco-skill \
  || { echo "FAIL: loco plugin details inspects installed loco plugins" >&2; exit 1; }
echo "ok: loco plugin details inspects installed loco plugins"
(cd "$loco_marketplace" && CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" plugin validate ./loco-tool >/dev/null) \
  || { echo "FAIL: loco plugin validate resolves paths from the caller working directory" >&2; exit 1; }
echo "ok: loco plugin validate resolves paths from the caller working directory"
: >"$requests"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" -p "hello" </dev/null >/dev/null
expect 'map(select(.path == "/v1/messages")) | length > 0 and all(tostring | contains("loco-skill")) and all(tostring | contains("workplace-skill") | not)' "claude code loads plugins installed with loco"
echo '{"name":"loco-tool","version":"2.0.0","description":"test"}' >"$loco_marketplace/loco-tool/.claude-plugin/plugin.json"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" marketplace update loco-market >/dev/null
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" plugin update loco-tool@loco-market >/dev/null
jq -e '.plugins["loco-tool@loco-market"] | any(.version == "2.0.0")' "$LOCO_HOME/claude-code/plugins/installed_plugins.json" >/dev/null || { echo "FAIL: loco plugin update installs the marketplace's new version" >&2; exit 1; }
echo "ok: loco plugin update installs the marketplace's new version"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" plugin uninstall loco-tool@loco-market >/dev/null
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" marketplace remove loco-market >/dev/null
: >"$requests"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" -p "hello" </dev/null >/dev/null
expect 'map(select(.path == "/v1/messages")) | length > 0 and all(tostring | contains("loco-skill") | not)' "loco plugin uninstall removes the plugin"

CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" plugin sync on >/dev/null
jq -e '.sync == true' "$LOCO_HOME/plugins.json" >/dev/null || { echo "FAIL: loco plugin sync on writes plugins.json" >&2; exit 1; }
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" plugin list --json \
  | jq -e 'any(.[]; .id == "workplace-tool@workplace" and .enabled == true)' >/dev/null \
  || { echo "FAIL: loco plugin list includes synced claude plugins" >&2; exit 1; }
echo "ok: loco plugin list includes synced claude plugins"
: >"$requests"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" -p "hello" </dev/null >/dev/null
expect 'map(select(.path == "/v1/messages")) | length > 0 and all(tostring | contains("workplace-skill"))' "loco plugin sync on loads claude code's plugins"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" plugin sync disable workplace-tool >/dev/null
jq -e '.plugins["workplace-tool@workplace"] == false' "$LOCO_HOME/plugins.json" >/dev/null || { echo "FAIL: loco plugin sync disable resolves short name" >&2; exit 1; }
: >"$requests"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" -p "hello" </dev/null >/dev/null
expect 'map(select(.path == "/v1/messages")) | length > 0 and all(tostring | contains("workplace-skill") | not)' "loco plugin sync disable excludes a synced plugin"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" plugin sync reset workplace-tool >/dev/null
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" plugin sync off >/dev/null
: >"$requests"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" -p "hello" </dev/null >/dev/null
expect 'map(select(.path == "/v1/messages")) | length > 0 and all(tostring | contains("workplace-skill") | not)' "loco plugin sync off stops syncing claude code's plugins"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" plugin sync enable workplace-tool >/dev/null
: >"$requests"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" -p "hello" </dev/null >/dev/null
expect 'map(select(.path == "/v1/messages")) | length > 0 and all(tostring | contains("workplace-skill"))' "loco plugin sync enable syncs a chosen plugin even when global sync is off"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" plugin sync reset workplace-tool >/dev/null
rm -f "$LOCO_HOME/plugins.json"

CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" mcp add -s user loco-mcp-test -- echo hi >/dev/null
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" mcp get loco-mcp-test | grep -q loco-mcp-test \
  || { echo "FAIL: loco mcp add/get manages loco MCP servers" >&2; exit 1; }
! CLAUDE_CONFIG_DIR="$workspace/claude" claude mcp get loco-mcp-test >/dev/null 2>&1 \
  || { echo "FAIL: loco mcp stays out of plain claude config" >&2; exit 1; }
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" mcp remove -s user loco-mcp-test >/dev/null
echo "ok: loco mcp manages loco-isolated MCP servers"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" auto-mode defaults | jq -e 'type == "object"' >/dev/null \
  || { echo "FAIL: loco auto-mode forwards to claude auto-mode" >&2; exit 1; }
echo "ok: loco auto-mode forwards to claude auto-mode"

git_marketplace="$workspace/git-marketplace"
mkdir -p "$git_marketplace/.claude-plugin" "$git_marketplace/git-tool/.claude-plugin" "$git_marketplace/git-tool/skills/git-skill"
echo '{"name":"git-market","owner":{"name":"test"},"plugins":[{"name":"git-tool","source":"./git-tool","description":"test"}]}' >"$git_marketplace/.claude-plugin/marketplace.json"
publish_git_tool_release() {
  echo "{\"name\":\"git-tool\",\"version\":\"$1\",\"description\":\"test\"}" >"$git_marketplace/git-tool/.claude-plugin/plugin.json"
  printf -- '---\nname: git-skill\ndescription: A skill of release %s.\n---\nDo git things.\n' "$1" >"$git_marketplace/git-tool/skills/git-skill/SKILL.md"
  git -C "$git_marketplace" add .
  git -C "$git_marketplace" -c user.name=test -c user.email=test@git-market.invalid commit -qm "release $1"
}
git -C "$git_marketplace" init -q
publish_git_tool_release 1.0.0
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0="url.file://$git_marketplace.insteadOf" GIT_CONFIG_VALUE_0="https://git-market.invalid/market.git"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" marketplace add https://git-market.invalid/market.git >/dev/null
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" plugin install git-tool@git-market >/dev/null
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" -p "hello" </dev/null >/dev/null
: >"$requests"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" -p "hello" </dev/null >/dev/null
expect 'map(select(.path == "/v1/messages")) | length > 0 and all(tostring | contains("A skill of release 1.0.0"))' "claude code loads a plugin loco installed from a git marketplace"
publish_git_tool_release 2.0.0
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" marketplace update git-market >/dev/null
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" plugin update git-tool@git-market >/dev/null
: >"$requests"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" -p "hello" </dev/null >/dev/null
expect 'map(select(.path == "/v1/messages")) | length > 0 and all(tostring | contains("A skill of release 2.0.0"))' "claude code loads the version loco plugin update installed"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" plugin uninstall git-tool@git-market >/dev/null
publish_git_tool_release 3.0.0
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" marketplace update git-market >/dev/null
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" plugin install git-tool@git-market >/dev/null
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" -p "hello" </dev/null >/dev/null
: >"$requests"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" -p "hello" </dev/null >/dev/null
expect 'map(select(.path == "/v1/messages")) | length > 0 and all(tostring | contains("A skill of release 3.0.0"))' "claude code loads the version loco installed after an uninstall"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" plugin uninstall git-tool@git-market >/dev/null
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" marketplace remove git-market >/dev/null
unset GIT_CONFIG_COUNT GIT_CONFIG_KEY_0 GIT_CONFIG_VALUE_0

claude_status_line_script="$workspace/claude/statusline-command.sh"
: >"$requests"
CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" --dangerously-skip-permissions -p "save the status line script at $claude_status_line_script" </dev/null >/dev/null
[[ ! -e $claude_status_line_script ]] || { echo "FAIL: a status line made in loco stays out of claude code's home" >&2; exit 1; }
expect 'tostring | contains("loco keeps its status line apart")' "a status line made in loco stays out of claude code's home"

mkdir "$workspace/claude-mockup-project"
: >"$requests"
(cd "$workspace/claude-mockup-project" && CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" --mockup --dangerously-skip-permissions -p "call show_mockup with {\"name\": \"claude-screen\", \"spec\": {\"root\": \"go\", \"elements\": {\"go\": {\"type\": \"Button\", \"props\": {\"label\": \"Go\"}}}}} now" </dev/null >/dev/null)
expect 'map(select(.body.tools | length > 0)) | length > 0 and all([.body.tools[].name] | index("mcp__mockup__show_mockup") != null)' "claude code offers the mockup tool"
jq -e '.root.props.label == "Go"' "$LOCO_HOME/mockups/claude-mockup-project/claude-screen.json" >/dev/null || { echo "FAIL: claude code shows a mockup" >&2; exit 1; }
echo "ok: claude code shows a mockup"
: >"$requests"
(cd "$workspace/claude-mockup-project" && CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" --mockup -p "/loco:mockup a pricing page with three plans" </dev/null >/dev/null)
expect 'map(select(.path == "/v1/messages")) | length > 0 and any(tostring | contains("Use the show_mockup tool to show me this as a UI mockup: a pricing page with three plans"))' "claude code has a /loco:mockup command"
: >"$requests"
(cd "$workspace/claude-mockup-project" && CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" --mockup --dangerously-skip-permissions -p "call save_brief with {\"name\": \"Notes\", \"purpose\": \"Keep class notes\", \"people\": [\"Students\"], \"jobs\": [\"Find last week's notes\"], \"data\": [\"Note: title, body, date\"]} now" </dev/null >/dev/null)
grep -q '^## Jobs' "$LOCO_HOME/mockups/notes/brief.md" || { echo "FAIL: claude code saves a brief" >&2; exit 1; }
echo "ok: claude code saves a brief"
: >"$requests"
(cd "$workspace/claude-mockup-project" && CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" --mockup -p "/loco:brief a recipe app for busy parents" </dev/null >/dev/null)
expect 'map(select(.path == "/v1/messages")) | length > 0 and any(tostring | contains("Write a clean-room design brief for this, and save it with the save_brief tool: a recipe app for busy parents")) and any(tostring | contains("change an existing brief"))' "claude code has a /loco:brief command"
: >"$requests"
(cd "$workspace/claude-mockup-project" && CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" --mockup --dangerously-skip-permissions -p "call save_theme with {\"colours\": {\"primary\": \"#1D4ED8\"}, \"radius\": 4} now" </dev/null >/dev/null)
expect 'map(select(.body.tools | length > 0)) | length > 0 and all([.body.tools[].name] | index("mcp__mockup__save_theme") != null)' "claude code offers the theme tool"
jq -e '.colours.primary == "#1d4ed8" and .radius == 4' "$LOCO_HOME/mockups/claude-mockup-project/theme.json" >/dev/null || { echo "FAIL: claude code saves a theme" >&2; exit 1; }
echo "ok: claude code saves a theme"
expect 'map(select(.path == "/v1/messages")) | length > 0 and any(tostring | contains("then give it its own look"))' "claude code offers the design skill"
: >"$requests"
(cd "$workspace/claude-mockup-project" && CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" --mockup -p "/loco:theme warmer and rounder" </dev/null >/dev/null)
expect 'map(select(.path == "/v1/messages")) | length > 0 and any(tostring | contains("theme with the save_theme tool: warmer and rounder"))' "claude code has a /loco:theme command"

: >"$requests"
reply=$(CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" --thinking off -p "hello" </dev/null)
grep -q stub-reply <<<"$reply"
expect 'map(select(.path == "/v1/messages")) | length > 0 and all(.body.thinking.type == "disabled" and .body.output_config.effort == null)' "claude code thinking off explicitly disables thinking via the relay"

: >"$requests"
reply=$(CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" --thinking=low -p "hello" </dev/null)
grep -q stub-reply <<<"$reply"
expect 'map(select(.path == "/v1/messages")) | length > 0 and all(.body.thinking.type == "enabled" and .body.thinking.budget_tokens == 1024 and .body.output_config.effort == "low")' "claude code thinking low caps thinking budget via the relay"

for level in high xhigh; do
  : >"$requests"
  reply=$(CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" --thinking="$level" -p "hello" </dev/null)
  grep -q stub-reply <<<"$reply"
  expect "map(select(.path == \"/v1/messages\")) | length > 0 and all(.body.thinking.type == \"adaptive\" and .body.output_config.effort == \"$level\")" "claude code thinking $level"
done

! CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" --thinking medium -p "hello" </dev/null >/dev/null 2>&1 || { echo "FAIL: claude code rejects an unknown thinking level" >&2; exit 1; }
echo "ok: claude code rejects an unknown thinking level"

mkdir "$workspace/claude-stub"
cat >"$workspace/claude-stub/claude" <<STUB
#!/bin/sh
env | grep -E '^(CLAUDE_CODE_EFFORT_LEVEL|MAX_THINKING_TOKENS)=' | sort >"$workspace/claude-launch.log"
env >"$workspace/claude-env.log"
printf '%s\n' "\$@" >"$workspace/claude-args.log"
for argument in "\$@"; do [ "\$previous_argument" = --settings ] && printf '%s' "\$argument" >"$workspace/claude-settings.json"; previous_argument=\$argument; done
while [ \$# -gt 0 ]; do [ "\$1" = --effort ] && echo "--effort \$2" >>"$workspace/claude-launch.log"; shift; done
STUB
chmod +x "$workspace/claude-stub/claude"
claude_launch() {
  PATH="$workspace/claude-stub:$PATH" CLAUDE_CODE_EFFORT_LEVEL=high MAX_THINKING_TOKENS=31999 "$repository/libexec/run-claude" --thinking "$1"
  tr '\n' ' ' <"$workspace/claude-launch.log"
}
[[ $(claude_launch low) == "CLAUDE_CODE_EFFORT_LEVEL=low MAX_THINKING_TOKENS=31999 --effort low " ]] || { echo "FAIL: claude code gets the effort in its environment and flags: $(claude_launch low)" >&2; exit 1; }
echo "ok: claude code gets the effort in its environment and flags"
[[ $(claude_launch off) == "CLAUDE_CODE_EFFORT_LEVEL=auto MAX_THINKING_TOKENS=0 " ]] || { echo "FAIL: claude code gets thinking off in its environment: $(claude_launch off)" >&2; exit 1; }
echo "ok: claude code gets thinking off in its environment"

inherited_variables=(CLAUDE_AUTOCOMPACT_PCT_OVERRIDE CLAUDE_CODE_AUTO_COMPACT_WINDOW ANTHROPIC_BASE_URL ENABLE_TOOL_SEARCH _CLAUDE_CODE_ASSUME_FIRST_PARTY_BASE_URL CLAUDE_CODE_ENABLE_TELEMETRY CLAUDE_CODE_ENHANCED_TELEMETRY_BETA CLAUDE_CODE_PROPAGATE_TRACEPARENT OTEL_METRICS_EXPORTER OTEL_LOGS_EXPORTER OTEL_TRACES_EXPORTER OTEL_EXPORTER_OTLP_PROTOCOL OTEL_EXPORTER_OTLP_ENDPOINT OTEL_EXPORTER_OTLP_METRICS_TEMPORALITY_PREFERENCE OTEL_METRICS_INCLUDE_VERSION OTEL_METRICS_INCLUDE_REPOSITORY OTEL_LOG_USER_PROMPTS OTEL_LOG_ASSISTANT_RESPONSES OTEL_LOG_TOOL_DETAILS OTEL_LOG_TOOL_CONTENT OTEL_LOG_RAW_API_BODIES UV_INDEX_CODEARTIFACT_USERNAME UV_INDEX_CODEARTIFACT_PASSWORD NODE_AUTH_TOKEN ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_AWS_API_KEY ANTHROPIC_AWS_BASE_URL ANTHROPIC_AWS_WORKSPACE_ID ANTHROPIC_BEDROCK_BASE_URL ANTHROPIC_BEDROCK_MANTLE_BASE_URL ANTHROPIC_BEDROCK_REGION_PREFIX ANTHROPIC_BEDROCK_SERVICE_TIER)
inherited_assignments=()
for name in "${inherited_variables[@]}"; do inherited_assignments+=("$name=inherited"); done
env "${inherited_assignments[@]}" PATH="$workspace/claude-stub:$PATH" "$repository/libexec/run-claude"
leaked=$(grep -E "^($(IFS='|'; echo "${inherited_variables[*]}"))=inherited" "$workspace/claude-env.log" | cut -d= -f1 || true)
[[ -z $leaked ]] || { echo "FAIL: claude code starts without inherited variables:" $leaked >&2; exit 1; }
echo "ok: claude code starts without inherited variables"

PATH="$workspace/claude-stub:$PATH" "$repository/libexec/run-claude"
grep -qxF -- --exclude-dynamic-system-prompt-sections "$workspace/claude-args.log" || { echo "FAIL: claude code excludes dynamic system prompt sections" >&2; exit 1; }
echo "ok: claude code excludes dynamic system prompt sections"
grep -qxF -- --no-chrome "$workspace/claude-args.log" || { echo "FAIL: claude code disables chrome integration by default" >&2; exit 1; }
echo "ok: claude code disables chrome integration by default"
PATH="$workspace/claude-stub:$PATH" "$repository/libexec/run-claude" --chrome
! grep -qxF -- --no-chrome "$workspace/claude-args.log" && grep -qxF -- --chrome "$workspace/claude-args.log" || { echo "FAIL: claude code honors explicit --chrome" >&2; exit 1; }
echo "ok: claude code honors explicit --chrome"
PATH="$workspace/claude-stub:$PATH" "$repository/libexec/run-claude"
if grep -qxE -- '--(mcp-config|add-dir|plugin-dir)' "$workspace/claude-args.log" || jq -e '.permissions.allow // [] | any(contains("plugin/skills"))' "$workspace/claude-settings.json" >/dev/null; then echo "FAIL: claude code starts without the mockup plugin unless asked" >&2; exit 1; fi
echo "ok: claude code starts without the mockup plugin unless asked"
relay_url=$(jq -r '.env.ANTHROPIC_BASE_URL' "$workspace/claude-settings.json")
[[ $relay_url =~ ^http://127\.0\.0\.1:[0-9]+$ ]] || { echo "FAIL: claude code talks to lm studio through loco's token-count relay: $relay_url" >&2; exit 1; }
echo "ok: claude code talks to lm studio through loco's token-count relay"
sleep 2
! curl -s -o /dev/null -m 2 "$relay_url" || { echo "FAIL: the token-count relay stops when claude code exits" >&2; exit 1; }
echo "ok: the token-count relay stops when claude code exits"
PATH="$workspace/claude-stub:$PATH" "$repository/libexec/run-claude" --mockup
grep -A1 -xF -- --plugin-dir "$workspace/claude-args.log" | grep -qxF "$repository/claude-code/plugin" || { echo "FAIL: claude code loads the mockup plugin when asked" >&2; exit 1; }
echo "ok: claude code loads the mockup plugin when asked"
mockup_server_config=$(grep -A1 -xF -- --mcp-config "$workspace/claude-args.log" | tail -1)
jq -e --arg node "$(command -v node)" --arg server "$repository/mockup/dist/mcp.mjs" --arg mockups "$LOCO_HOME/mockups" '.mcpServers.mockup == {command: $node, args: [$server, $mockups]}' <<<"$mockup_server_config" >/dev/null || { echo "FAIL: claude code starts the mockup server with node's full path: $mockup_server_config" >&2; exit 1; }
[[ $(grep -A1 -xF -- --add-dir "$workspace/claude-args.log" | tail -1) == "$LOCO_HOME/mockups" ]] || { echo "FAIL: claude code can read loco's mockups folder" >&2; exit 1; }
echo "ok: claude code can read loco's mockups folder"
jq -e --arg rule "Read(/$repository/claude-code/plugin/skills/**)" '.permissions.allow | index($rule) != null' "$workspace/claude-settings.json" >/dev/null || { echo "FAIL: claude code can read the design skill's references" >&2; exit 1; }
echo "ok: claude code can read the design skill's references"
if grep -A1 -xF -- --add-dir "$workspace/claude-args.log" | grep -qxF "$repository/claude-code/plugin/skills"; then echo "FAIL: claude code can't write in the plugin's skills folder" >&2; exit 1; fi
echo "ok: claude code can't write in the plugin's skills folder"
echo "ok: claude code starts the mockup server with node's full path"
mkdir "$workspace/no-node-bin"
ln -s "$(command -v jq)" "$workspace/no-node-bin/jq"
warning=$(PATH="$workspace/no-node-bin:$workspace/claude-stub:/usr/bin:/bin" "$repository/libexec/run-claude" --mockup 2>&1 >/dev/null)
! grep -qxF -- --mcp-config "$workspace/claude-args.log" && grep -q "show_mockup" <<<"$warning" || { echo "FAIL: claude code starts without the mockup tool when node is missing: $warning" >&2; exit 1; }
echo "ok: claude code starts without the mockup tool when node is missing"
jq -e '.env.ANTHROPIC_BASE_URL == null' "$workspace/claude-settings.json" >/dev/null && grep -q "compact" <<<"$warning" || { echo "FAIL: claude code talks to lm studio directly, with a warning, when node is missing: $warning" >&2; exit 1; }
echo "ok: claude code talks to lm studio directly, with a warning, when node is missing"

mkdir "$workspace/lms-loaded"
cat >"$workspace/lms-loaded/lms" <<STUB
#!/bin/sh
echo '[{"type":"llm","identifier":"$model","contextLength":60928}]'
STUB
chmod +x "$workspace/lms-loaded/lms"
assumed_context_length() {
  PATH="$workspace/lms-loaded:$workspace/claude-stub:$PATH" "$repository/libexec/run-claude" "$@"
  jq -r '.env.CLAUDE_CODE_MAX_CONTEXT_TOKENS // "unset"' "$workspace/claude-settings.json"
}
[[ $(assumed_context_length) == 60928 ]] || { echo "FAIL: claude code assumes the loaded context length: $(assumed_context_length)" >&2; exit 1; }
echo "ok: claude code assumes the loaded context length"
[[ $(assumed_context_length --model other/not-loaded) == unset && $(jq -r '.env.CLAUDE_CODE_MAX_CONTEXT_TOKENS' "$LOCO_HOME/claude-code/settings.json") == 131072 ]] || { echo "FAIL: claude code falls back to the configured context length: $(assumed_context_length --model other/not-loaded)" >&2; exit 1; }
[[ $(assumed_context_length --context-length 65536) == 65536 ]] || { echo "FAIL: claude code honors explicit --context-length" >&2; exit 1; }
echo "ok: claude code honors explicit --context-length"
PATH="$workspace/claude-stub:$PATH" "$repository/libexec/run-claude" --model other/not-loaded --fast-model qwen/fast-4b
jq -e '.model == "other/not-loaded" and .env.ANTHROPIC_DEFAULT_HAIKU_MODEL == "qwen/fast-4b" and .env.CLAUDE_CODE_SUBAGENT_MODEL == "qwen/fast-4b"' "$workspace/claude-settings.json" >/dev/null || { echo "FAIL: claude code routes haiku and subagents to fast-model" >&2; exit 1; }
echo "ok: claude code routes haiku and subagents to fast-model"
PATH="$workspace/claude-stub:$PATH" "$repository/libexec/run-claude" --backend omlx --base-url http://127.0.0.1:8000 --model mlx-community/Qwen4-35B-A3B-4bit
jq -e '(.env.ANTHROPIC_BASE_URL | test("^http://127\\.0\\.0\\.1:[0-9]+$")) and .env.ANTHROPIC_AUTH_TOKEN == "omlx"' "$workspace/claude-settings.json" >/dev/null || { echo "FAIL: claude code routes omlx through the cache/thinking relay" >&2; exit 1; }
echo "ok: claude code routes omlx through the cache/thinking relay"
PATH="$workspace/claude-stub:$PATH" "$repository/libexec/run-claude" --backend llama --base-url http://127.0.0.1:8080 --model qwen/qwen4-35b-a3b
jq -e '(.env.ANTHROPIC_BASE_URL | test("^http://127\\.0\\.0\\.1:[0-9]+$")) and .env.ANTHROPIC_AUTH_TOKEN == "llama"' "$workspace/claude-settings.json" >/dev/null || { echo "FAIL: claude code routes llama-server through the cache/thinking relay" >&2; exit 1; }
echo "ok: claude code routes llama-server through the cache/thinking relay"
PATH="$workspace/no-node-bin:$workspace/claude-stub:/usr/bin:/bin" "$repository/libexec/run-claude" --backend omlx --base-url http://127.0.0.1:8000 --model mlx-community/Qwen4-35B-A3B-4bit
jq -e '.env.ANTHROPIC_BASE_URL == "http://127.0.0.1:8000" and .env.ANTHROPIC_AUTH_TOKEN == "omlx"' "$workspace/claude-settings.json" >/dev/null || { echo "FAIL: omlx falls back directly when node is missing" >&2; exit 1; }
echo "ok: omlx falls back directly when node is missing"
PATH="$workspace/lms-loaded:$workspace/claude-stub:$PATH" "$repository/libexec/run-claude" --model other/not-loaded
jq -e '.model == "other/not-loaded" and .availableModels == ["other/not-loaded"] and .env.CLAUDE_CODE_SUBAGENT_MODEL == "other/not-loaded"' "$workspace/claude-settings.json" >/dev/null || { echo "FAIL: claude code uses the chosen model:" >&2; cat "$workspace/claude-settings.json" >&2; exit 1; }
echo "ok: claude code uses the chosen model"
echo "ok: claude code falls back to the configured context length"

mkdir -p "$workspace/kept/claude" "$workspace/kept/xdg/loco"
echo '{"env":{"NODE_AUTH_TOKEN":"from-user-settings"},"statusLine":{"type":"command","command":"echo status"},"permissions":{"allow":["Bash(ls)"],"deny":["Read(secret)"]},"hooks":{"Stop":[],"PreToolUse":[{"matcher":"Bash","hooks":[{"type":"command","command":"~/.claude/hooks/refresh-env.sh"},{"type":"command","command":"echo other"}]},{"matcher":"Read","hooks":[{"type":"command","command":"echo read"}]}]}}' >"$workspace/kept/claude/settings.json"
echo '["statusLine","permissions","env"]' >"$workspace/kept/xdg/loco/kept-user-settings.json"
PATH="$workspace/claude-stub:$PATH" CLAUDE_CONFIG_DIR="$workspace/kept/claude" LOCO_HOME="$workspace/kept/xdg/loco" "$repository/libexec/run-claude"
grep -A1 -xF -- --setting-sources "$workspace/claude-args.log" | tail -1 | grep -qxF user,project,local || { echo "FAIL: claude code reads loco's user settings:" $(cat "$workspace/claude-args.log") >&2; exit 1; }
grep -qxF "CLAUDE_CONFIG_DIR=$workspace/kept/xdg/loco/claude-code" "$workspace/claude-env.log" || { echo "FAIL: claude code keeps its home in loco's config:" $(grep CLAUDE_CONFIG_DIR "$workspace/claude-env.log") >&2; exit 1; }
echo "ok: claude code keeps its home in loco's config"
jq -e '.statusLine.command == "echo status" and (.permissions.allow | index("Bash(ls)") != null) and (.permissions.deny | index("Read(secret)") and index("WebSearch")) and .env.NODE_AUTH_TOKEN == null and .hooks.Stop == null' "$workspace/claude-settings.json" >/dev/null || { echo "FAIL: claude code keeps the chosen user settings but no env vars:" >&2; cat "$workspace/claude-settings.json" >&2; exit 1; }
echo "ok: claude code keeps the chosen user settings but no env vars"
[[ $(jq -c '[.hooks.PreToolUse[] | select(any(.hooks[]; .command | contains("refresh-env.sh") or contains("echo")))]' "$workspace/claude-settings.json") == '[{"matcher":"Bash","hooks":[{"type":"command","command":"~/.claude/hooks/refresh-env.sh"}]}]' ]] || { echo "FAIL: claude code keeps only the refresh-env.sh hooks:" >&2; jq .hooks "$workspace/claude-settings.json" >&2; exit 1; }
echo '["hooks"]' >"$workspace/kept/xdg/loco/kept-user-settings.json"
PATH="$workspace/claude-stub:$PATH" CLAUDE_CONFIG_DIR="$workspace/kept/claude" LOCO_HOME="$workspace/kept/xdg/loco" "$repository/libexec/run-claude"
[[ $(jq '[.hooks.PreToolUse[].hooks[] | select(.command | contains("refresh-env.sh"))] | length' "$workspace/claude-settings.json") == 1 ]] || { echo "FAIL: claude code runs each refresh-env.sh hook once when hooks are kept" >&2; exit 1; }
echo "ok: claude code keeps only the refresh-env.sh hooks"

jq -n --arg project "$PWD" '{mcpServers: {codegraph: {command: "codegraph", args: ["serve"]}, emma: {type: "http", url: "https://emma.invalid/mcp"}}, projects: {($project): {mcpServers: {"project-graph": {command: "graph"}}}, "/elsewhere": {mcpServers: {elsewhere: {command: "x"}}}}}' >"$workspace/kept/claude/.claude.json"
PATH="$workspace/claude-stub:$PATH" CLAUDE_CONFIG_DIR="$workspace/kept/claude" LOCO_HOME="$workspace/kept/xdg/loco" "$repository/libexec/run-claude"
! grep -qxF -- --mcp-config "$workspace/claude-args.log" || { echo "FAIL: claude code gets no user mcp servers unless kept" >&2; exit 1; }
echo "ok: claude code gets no user mcp servers unless kept"
echo '["codegraph","project-graph","elsewhere","missing"]' >"$workspace/kept/xdg/loco/kept-mcp-servers.json"
PATH="$workspace/claude-stub:$PATH" CLAUDE_CONFIG_DIR="$workspace/kept/claude" LOCO_HOME="$workspace/kept/xdg/loco" "$repository/libexec/run-claude" --mockup
kept_server_config=$(grep -A1 -xF -- --mcp-config "$workspace/claude-args.log" | tail -1)
jq -e '.mcpServers | (keys == ["codegraph", "mockup", "project-graph"]) and .codegraph == {command: "codegraph", args: ["serve"]}' <<<"$kept_server_config" >/dev/null || { echo "FAIL: claude code gets the kept user and project mcp servers: $kept_server_config" >&2; exit 1; }
echo "ok: claude code gets the kept user and project mcp servers"
rm "$workspace/kept/xdg/loco/kept-mcp-servers.json"

registry_env_file="$workspace/kept/claude-env-file.sh"
: >"$registry_env_file"
jq -r '.hooks.SessionStart[].hooks[].command, .hooks.CwdChanged[].hooks[].command' "$workspace/claude-settings.json" | while IFS= read -r hook_command; do CLAUDE_ENV_FILE="$registry_env_file" sh -c "$hook_command"; done
[[ $(grep -c '# loco:export-registry-tokens' "$registry_env_file") == 1 ]] || { echo "FAIL: export-registry-tokens deduplicates across SessionStart and CwdChanged" >&2; exit 1; }
echo "ok: export-registry-tokens deduplicates across SessionStart and CwdChanged"
registry_env() { env -i bash -c "source '$registry_env_file'; echo \"\${NODE_AUTH_TOKEN:-unset} \${UV_INDEX_CODEARTIFACT_PASSWORD:-unset} \${ANTHROPIC_BASE_URL:-unset}\""; }
first_registry_env=$(registry_env)
jq '.env += {NODE_AUTH_TOKEN: "refreshed token", UV_INDEX_CODEARTIFACT_PASSWORD: "it'\''s new", ANTHROPIC_BASE_URL: "https://anthropic.example"}' "$workspace/kept/claude/settings.json" >"$workspace/kept/refreshed.json"
mv "$workspace/kept/refreshed.json" "$workspace/kept/claude/settings.json"
[[ $first_registry_env == "from-user-settings unset unset" && $(registry_env) == "refreshed token it's new unset" ]] || { echo "FAIL: bash commands get claude code's current registry tokens: $first_registry_env / $(registry_env)" >&2; exit 1; }
echo "ok: bash commands get claude code's current registry tokens"

mkdir -p "$workspace/no-registry/claude" "$workspace/no-registry/xdg/loco"
echo '{}' >"$workspace/no-registry/claude/settings.json"
PATH="$workspace/claude-stub:$PATH" CLAUDE_CONFIG_DIR="$workspace/no-registry/claude" LOCO_HOME="$workspace/no-registry/xdg/loco" "$repository/libexec/run-claude"
jq -e '(.hooks.SessionStart // [] | length == 0) and (.hooks.CwdChanged // [] | length == 0)' "$workspace/claude-settings.json" >/dev/null || { echo "FAIL: claude code omits registry-token hooks when user has none" >&2; exit 1; }
echo "ok: claude code omits registry-token hooks when user has none"

mkdir -p "$workspace/static-registry/claude" "$workspace/static-registry/xdg/loco"
echo '{"env":{"NODE_AUTH_TOKEN":"static-token-value"}}' >"$workspace/static-registry/claude/settings.json"
PATH="$workspace/claude-stub:$PATH" CLAUDE_CONFIG_DIR="$workspace/static-registry/claude" LOCO_HOME="$workspace/static-registry/xdg/loco" "$repository/libexec/run-claude"
static_env_file="$workspace/static-registry/claude-env-file.sh"
: >"$static_env_file"
static_hook_cmd=$(jq -r '.hooks.SessionStart[0].hooks[0].command' "$workspace/claude-settings.json")
[[ $static_hook_cmd == *" --static "* ]] || { echo "FAIL: static registry tokens use --static mode: $static_hook_cmd" >&2; exit 1; }
CLAUDE_ENV_FILE="$static_env_file" sh -c "$static_hook_cmd"
! grep -q 'jq ' "$static_env_file" && grep -q "export NODE_AUTH_TOKEN='static-token-value'" "$static_env_file" || { echo "FAIL: static registry tokens export directly without per-command jq:" >&2; cat "$static_env_file" >&2; exit 1; }
echo "ok: static registry tokens export once without per-command jq"

mkdir -p "$workspace/own/claude/skills/shared-skill" "$workspace/own/claude/hooks" "$workspace/own/claude/agents" "$workspace/own/xdg/loco/claude-code/agents" "$workspace/own/project/.claude"
echo 'refresh' >"$workspace/own/claude/hooks/refresh-env.sh"
echo '{"statusLine":{"type":"command","command":"echo claude status"}}' >"$workspace/own/claude/settings.json"
echo 'claude instructions' >"$workspace/own/claude/CLAUDE.md"
echo 'claude agent' >"$workspace/own/claude/agents/reviewer.md"
echo 'loco agent' >"$workspace/own/xdg/loco/claude-code/agents/reviewer.md"
echo '{"statusLine":{"type":"command","command":"echo loco status"},"env":{"API_TIMEOUT_MS":"5"},"permissions":{"allow":["Bash(ls)"]}}' >"$workspace/own/xdg/loco/claude-code/settings.json"
(cd "$workspace/own/project" && PATH="$workspace/claude-stub:$PATH" CLAUDE_CONFIG_DIR="$workspace/own/claude" LOCO_HOME="$workspace/own/xdg/loco" "$repository/libexec/run-claude")
own_settings="$workspace/own/xdg/loco/claude-code/settings.json"
jq -e '.statusLine.command == "echo loco status" and .env.API_TIMEOUT_MS == "5" and (.permissions.allow | index("Bash(ls)") and index("Read(~/.claude/skills/**)")) and (.permissions.deny | index("WebSearch")) and .env.ANTHROPIC_BASE_URL == "http://localhost:1234"' "$own_settings" >/dev/null || { echo "FAIL: loco keeps your settings over loco's defaults:" >&2; cat "$own_settings" >&2; exit 1; }
jq -e '.statusLine == null and .env.API_TIMEOUT_MS == null' "$workspace/claude-settings.json" >/dev/null || { echo "FAIL: claude code reads your settings from loco's file, not the launch:" >&2; cat "$workspace/claude-settings.json" >&2; exit 1; }
echo "ok: loco keeps your settings over loco's defaults"
[[ $(cat "$workspace/own/xdg/loco/claude-code/CLAUDE.md") == "claude instructions" && -d "$workspace/own/xdg/loco/claude-code/skills/shared-skill" && $(cat "$workspace/own/xdg/loco/claude-code/hooks/refresh-env.sh") == refresh ]] || { echo "FAIL: loco shares claude code's instructions, skills and hooks" >&2; exit 1; }
echo "ok: loco shares claude code's instructions, skills and hooks"
[[ $(cat "$workspace/own/xdg/loco/claude-code/agents/reviewer.md") == "loco agent" ]] || { echo "FAIL: loco's own agents win over claude code's" >&2; exit 1; }
echo "ok: loco's own agents win over claude code's"

mkdir -p "$workspace/memory/claude" "$workspace/memory/repo/sub" "$workspace/memory/plain"
git -C "$workspace/memory/repo" init -q
memory_launch() {
  (cd "$1" && PATH="$workspace/claude-stub:$PATH" CLAUDE_CONFIG_DIR="$workspace/memory/claude" LOCO_HOME="$workspace/memory/xdg/loco" "$repository/libexec/run-claude")
  jq -r '.autoMemoryDirectory' "$workspace/claude-settings.json"
}
project_memory() {
  echo "$workspace/memory/claude/projects/$(cd "$1" && pwd -P | sed 's/[^a-zA-Z0-9]/-/g')/memory"
}
[[ $(memory_launch "$workspace/memory/repo/sub") == "$(project_memory "$workspace/memory/repo")" ]] || { echo "FAIL: loco shares claude code's memory for a repository: $(memory_launch "$workspace/memory/repo/sub")" >&2; exit 1; }
echo "ok: loco shares claude code's memory for a repository"
[[ $(memory_launch "$workspace/memory/plain") == "$(project_memory "$workspace/memory/plain")" ]] || { echo "FAIL: loco shares claude code's memory outside a repository: $(memory_launch "$workspace/memory/plain")" >&2; exit 1; }
echo "ok: loco shares claude code's memory outside a repository"
echo '{"autoMemoryDirectory":"~/shared-memory"}' >"$workspace/memory/claude/settings.json"
[[ $(memory_launch "$workspace/memory/plain") == "~/shared-memory" ]] || { echo "FAIL: loco uses claude code's own memory folder: $(memory_launch "$workspace/memory/plain")" >&2; exit 1; }
echo "ok: loco uses claude code's own memory folder"
echo "ok: claude code applies loco's own user settings over loco's defaults"

trusted_home=$(mkdir -p "$workspace/trusted-home" && cd "$workspace/trusted-home" && pwd -P)
mkdir -p "$trusted_home/src/sauce-code/some-worktree" "$trusted_home/src/mockups/sauce-code" "$trusted_home/.claude/skills/demo" "$trusted_home/elsewhere"
echo "worktree note" >"$trusted_home/src/sauce-code/some-worktree/note.txt"
echo "skill reference" >"$trusted_home/.claude/skills/demo/reference.md"
installed_pnpm_version=$(pnpm --version)
trusted_session() {
  : >"$requests"
  (cd "$trusted_home/$1" && HOME="$trusted_home" LOCO_HOME="$trusted_home/.loco" "$repository/libexec/run-claude" -p "call $2 with $3 now" </dev/null >/dev/null)
}
trusted_session elsewhere Read "{\"file_path\": \"$trusted_home/src/sauce-code/some-worktree/note.txt\"}"
expect 'tostring | contains("worktree note")' "claude code reads in a sauce-code worktree without asking"
trusted_session src/sauce-code/some-worktree Write "{\"file_path\": \"$trusted_home/src/sauce-code/some-worktree/page.tsx\", \"content\": \"export default null\"}"
[[ -f $trusted_home/src/sauce-code/some-worktree/page.tsx ]] || { echo "FAIL: claude code edits in a sauce-code worktree without asking" >&2; exit 1; }
echo "ok: claude code edits in a sauce-code worktree without asking"
trusted_session elsewhere Write "{\"file_path\": \"$trusted_home/src/mockups/sauce-code/page.tsx\", \"content\": \"export default null\"}"
[[ -f $trusted_home/src/mockups/sauce-code/page.tsx ]] || { echo "FAIL: claude code edits in ~/src/mockups without asking" >&2; exit 1; }
echo "ok: claude code edits in ~/src/mockups without asking"
trusted_session elsewhere Read "{\"file_path\": \"$trusted_home/.claude/skills/demo/reference.md\"}"
expect 'tostring | contains("skill reference")' "claude code reads ~/.claude/skills without asking"
trusted_session elsewhere Read "{\"file_path\": \"$trusted_home/.loco/claude-code/skills/demo/reference.md\"}"
expect 'tostring | contains("skill reference")' "claude code reads ~/.claude/skills through loco's link without asking"
for trusted_project in src/sauce-code/some-worktree src/mockups/sauce-code; do
  trusted_session "$trusted_project" Bash '{"command": "pnpm --version"}'
  expect "tostring | contains(\"$installed_pnpm_version\")" "claude code runs pnpm in ~/$trusted_project without asking"
done
trusted_session elsewhere Bash '{"command": "pnpm --version"}'
! jq -es "tostring | contains(\"$installed_pnpm_version\")" "$requests" >/dev/null || { echo "FAIL: claude code asks before pnpm outside the trusted folders" >&2; exit 1; }
echo "ok: claude code asks before pnpm outside the trusted folders"

export PI_CODING_AGENT_DIR="$workspace/pi"
export CLAUDE_CONFIG_DIR="$workspace/claude"
"$repository/libexec/install-pi-config"
! "$repository/libexec/install-pi-config" 2>/dev/null
echo "ok: installer refuses to overwrite"

for level in off:none low:low high:high xhigh:xhigh; do
  : >"$requests"
  reply=$("$repository/libexec/run-pi" --thinking "${level%:*}" -p "hello" </dev/null)
  grep -q stub-reply <<<"$reply"
  expect "length > 0 and all(.path == \"/v1/chat/completions\" and .body.model == \$model and .body.reasoning_effort == \"${level#*:}\")" "pi thinking ${level%:*}"
  expect 'all(.body.messages[0].role == "system")' "pi uses the system role"
done
expect 'length > 0 and all(tostring | (contains("show_mockup") or contains("then give it its own look")) | not)' "pi leaves out the mockup tools and design skill unless asked"

mkdir -p "$workspace/pi-project" "$workspace/pi-outside"
echo inside-secret >"$workspace/pi-project/notes.txt"
echo outside-secret >"$workspace/pi-outside/notes.txt"
ln -s "$workspace/pi-outside" "$workspace/pi-project/link"
pi_tool() {
  : >"$requests"
  (cd "$workspace/pi-project" && "$repository/libexec/run-pi" --mockup -p "call $1 with $2 now" </dev/null >/dev/null)
  jq -rs '[.[].body.messages[] | select(.role == "tool") | .content | if type == "array" then map(.text) | join("") else . end] | join("")' "$requests"
}
grep -q inside-secret <<<"$(pi_tool read '{"path": "notes.txt"}')" || { echo "FAIL: pi reads inside the project" >&2; exit 1; }
echo "ok: pi reads inside the project"
for path in "$workspace/pi-outside/notes.txt" "../pi-outside/notes.txt" "link/notes.txt" "~/.ssh/id_rsa"; do
  result=$(pi_tool read "{\"path\": \"$path\"}")
  ! grep -q outside-secret <<<"$result" && grep -qi "outside" <<<"$result" || { echo "FAIL: pi asks before reading $path: $result" >&2; exit 1; }
done
echo "ok: pi asks before reading outside the project"
pi_tool write "{\"path\": \"$workspace/pi-outside/new.txt\", \"content\": \"x\"}" >/dev/null
[[ ! -e $workspace/pi-outside/new.txt ]] || { echo "FAIL: pi asks before writing outside the project" >&2; exit 1; }
echo "ok: pi asks before writing outside the project"
pi_tool bash "{\"command\": \"cat $workspace/pi-outside/notes.txt\"}" | grep -q outside-secret && { echo "FAIL: pi asks before bash touches outside the project" >&2; exit 1; }
grep -q inside-secret <<<"$(pi_tool bash '{"command": "cat notes.txt 2>/dev/null"}')" || { echo "FAIL: pi runs bash inside the project" >&2; exit 1; }
echo "ok: pi asks before bash touches outside the project"
pi_claude_home="$workspace/pi-claude-home"
mkdir -p "$pi_claude_home/plugins/cache/tool/scripts" "$pi_claude_home/projects/some-project/memory"
echo plugin-skill-text >"$pi_claude_home/plugins/cache/tool/SKILL.md"
printf '#!/bin/sh\necho plugin-script-ran\n' >"$pi_claude_home/plugins/cache/tool/scripts/run.sh"
chmod +x "$pi_claude_home/plugins/cache/tool/scripts/run.sh"
echo claude-instructions-text >"$pi_claude_home/CLAUDE.md"
echo memory-text >"$pi_claude_home/projects/some-project/memory/MEMORY.md"
echo transcript-text >"$pi_claude_home/projects/some-project/session.jsonl"
echo '{"env":{"NODE_AUTH_TOKEN":"settings-secret"}}' >"$pi_claude_home/settings.json"
pi_tool_beside_claude_code() { CLAUDE_CONFIG_DIR="$pi_claude_home" pi_tool "$@"; }
grep -q plugin-skill-text <<<"$(pi_tool_beside_claude_code read "{\"path\": \"$pi_claude_home/plugins/cache/tool/SKILL.md\"}")" && grep -q plugin-script-ran <<<"$(pi_tool_beside_claude_code bash "{\"command\": \"$pi_claude_home/plugins/cache/tool/scripts/run.sh\"}")" && grep -q claude-instructions-text <<<"$(pi_tool_beside_claude_code read "{\"path\": \"$pi_claude_home/CLAUDE.md\"}")" || { echo "FAIL: pi reads and runs claude code's plugins and instructions without asking" >&2; exit 1; }
echo "ok: pi reads and runs claude code's plugins and instructions without asking"
pi_tool_beside_claude_code write "{\"path\": \"$pi_claude_home/plugins/cache/tool/SKILL.md\", \"content\": \"changed\"}" >/dev/null
grep -q plugin-skill-text "$pi_claude_home/plugins/cache/tool/SKILL.md" || { echo "FAIL: pi asks before changing claude code's plugins" >&2; exit 1; }
echo "ok: pi asks before changing claude code's plugins"
grep -q memory-text <<<"$(pi_tool_beside_claude_code read "{\"path\": \"$pi_claude_home/projects/some-project/memory/MEMORY.md\"}")" || { echo "FAIL: pi reads claude code's memories without asking" >&2; exit 1; }
pi_tool_beside_claude_code write "{\"path\": \"$pi_claude_home/projects/new-project/memory/note.md\", \"content\": \"a memory\"}" >/dev/null
pi_tool_beside_claude_code write "{\"path\": \"$pi_claude_home/handoffs/new-project/handoff.md\", \"content\": \"a handoff\"}" >/dev/null
[[ -f $pi_claude_home/projects/new-project/memory/note.md && -f $pi_claude_home/handoffs/new-project/handoff.md ]] || { echo "FAIL: pi writes claude code's memories and handoffs without asking" >&2; exit 1; }
echo "ok: pi reads and writes claude code's memories and handoffs without asking"
for path in "$pi_claude_home/settings.json" "$pi_claude_home/projects/some-project/session.jsonl"; do
  result=$(pi_tool_beside_claude_code read "{\"path\": \"$path\"}")
  ! grep -q -e settings-secret -e transcript-text <<<"$result" && grep -qi "outside" <<<"$result" || { echo "FAIL: pi asks before reading $path: $result" >&2; exit 1; }
done
echo "ok: pi asks before reading claude code's settings and transcripts"
pi_shared="$workspace/pi-shared"
pi_shared_project=$(mkdir -p "$pi_shared/project" && cd "$pi_shared/project" && pwd -P)
pi_shared_memory="$pi_shared/claude/projects/$(sed 's/[^a-zA-Z0-9]/-/g' <<<"$pi_shared_project")/memory"
pi_market="$pi_shared/marketplace"
mkdir -p "$pi_shared/claude/skills/user-skill" "$pi_shared/claude/commands" "$pi_shared_memory" "$pi_shared/claude-only-plugin/skills/claude-only-skill"
mkdir -p "$pi_market/.claude-plugin" "$pi_market/pi-tool/.claude-plugin" "$pi_market/pi-tool/skills/pi-skill/references" "$pi_market/pi-tool/commands" "$pi_market/pi-tool/hooks"
echo "claude-instructions-marker" >"$pi_shared/claude/CLAUDE.md"
printf -- '---\nname: user-skill\ndescription: A user skill marker.\n---\nDo user things.\n' >"$pi_shared/claude/skills/user-skill/SKILL.md"
printf -- '---\ndescription: A user command\n---\nUser command says $ARGUMENTS\n' >"$pi_shared/claude/commands/user-command.md"
echo '- [Laptop note](laptop-note.md) — memory-index-marker' >"$pi_shared_memory/MEMORY.md"
mkdir -p "$pi_shared_project/.claude/skills/project-skill" "$pi_shared_project/.claude/commands"
printf -- '---\nname: project-skill\ndescription: A project skill marker.\n---\nDo project things.\n' >"$pi_shared_project/.claude/skills/project-skill/SKILL.md"
printf -- '---\ndescription: A project command\n---\nProject command says $ARGUMENTS\n' >"$pi_shared_project/.claude/commands/project-command.md"
echo '{"name":"pi-market","owner":{"name":"test"},"plugins":[{"name":"pi-tool","source":"./pi-tool","description":"test"}]}' >"$pi_market/.claude-plugin/marketplace.json"
echo '{"name":"pi-tool","version":"1.0.0","description":"test","hooks":["./hooks/more-hooks.json"]}' >"$pi_market/pi-tool/.claude-plugin/plugin.json"
printf -- '---\nname: pi-skill\ndescription: A plugin skill marker.\n---\nRun "${CLAUDE_PLUGIN_ROOT}/scripts/tool.sh", then read references/notes.md.\n' >"$pi_market/pi-tool/skills/pi-skill/SKILL.md"
echo "plugin-reference-marker" >"$pi_market/pi-tool/skills/pi-skill/references/notes.md"
printf -- '---\ndescription: Greet someone\n---\nGreet $ARGUMENTS as ${CLAUDE_PLUGIN_ROOT}/greeting.txt says\n' >"$pi_market/pi-tool/commands/greet.md"
cat >"$pi_market/pi-tool/hooks/hooks.json" <<'HOOKS'
{"hooks":{"SessionStart":[{"matcher":"startup","hooks":[{"type":"command","command":"echo plain-hook-context from \"${CLAUDE_PLUGIN_ROOT}\""}]},{"matcher":"resume","hooks":[{"type":"command","command":"echo resume-only-context"}]}]}}
HOOKS
cat >"$pi_market/pi-tool/hooks/more-hooks.json" <<'HOOKS'
{"hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"echo '{\"hookSpecificOutput\":{\"hookEventName\":\"SessionStart\",\"additionalContext\":\"json-hook-context\"}}'"}]}]}}
HOOKS
printf -- '---\nname: claude-only-skill\ndescription: A claude-only skill marker.\n---\nDo claude things.\n' >"$pi_shared/claude-only-plugin/skills/claude-only-skill/SKILL.md"
in_pi_shared_homes() { CLAUDE_CONFIG_DIR="$pi_shared/claude" LOCO_HOME="$pi_shared/loco" "$@"; }
in_pi_shared_homes "$repository/bin/loco" marketplace add "$pi_market" >/dev/null
in_pi_shared_homes "$repository/bin/loco" plugin install pi-tool@pi-market >/dev/null
mkdir -p "$pi_shared/claude/plugins"
echo '{"enabledPlugins":{"claude-only@pi-market":true}}' >"$pi_shared/claude/settings.json"
echo "{\"version\":2,\"plugins\":{\"claude-only@pi-market\":[{\"scope\":\"user\",\"installPath\":\"$pi_shared/claude-only-plugin\",\"version\":\"1.0.0\"}]}}" >"$pi_shared/claude/plugins/installed_plugins.json"
shared_pi_session() {
  : >"$requests"
  (cd "$pi_shared_project" && in_pi_shared_homes "$repository/libexec/run-pi" "${@:2}" -p "$1" </dev/null >/dev/null)
}
shared_pi_session "hello"
expect 'length > 0 and all(tostring | contains("claude-instructions-marker"))' "pi loads claude code's instructions"
expect 'all(tostring | contains("A user skill marker.") and contains("pi-tool-pi-skill") and contains("A plugin skill marker."))' "pi offers claude code's skills and the skills of loco's plugins"
expect 'all(tostring | contains("A claude-only skill marker.") | not)' "pi leaves out plugins installed for claude code only"
expect 'all(tostring | contains("plain-hook-context from") and contains("/plugins/cache/pi-market/pi-tool/1.0.0") and contains("json-hook-context") and (contains("resume-only-context") | not))' "pi adds what the plugins' session-start hooks print"
expect "all(tostring | contains(\"memory-index-marker\") and contains(\"$pi_shared_memory\"))" "pi loads the project's claude code memory"
shared_pi_session "/skill:pi-tool-pi-skill"
expect 'any(tostring | contains("/pi-tool/1.0.0/scripts/tool.sh")) and all(tostring | contains("${CLAUDE_PLUGIN_ROOT}") | not)' "pi fills in the plugin's folder in a plugin skill"
shared_pi_session 'call bash with {"command": "echo project-folder-is-$CLAUDE_PROJECT_DIR"} now'
expect "any(tostring | contains(\"project-folder-is-$pi_shared_project\"))" "pi gives bash the project folder claude code's skills name"
shared_pi_session "/pi-tool-greet World"
expect 'any(tostring | contains("Greet World as") and contains("/pi-tool/1.0.0/greeting.txt says"))' "pi has the commands of loco's plugins"
shared_pi_session "/user-command hello-there"
expect 'any(tostring | contains("User command says hello-there"))' "pi has claude code's commands"
shared_pi_session "/project-command hello-project"
expect 'any(tostring | contains("Project command says hello-project")) and all(tostring | contains("A project skill marker."))' "pi has the project's claude code skills and commands"
shared_pi_session "hello" --no-approve
expect 'length > 0 and all(tostring | contains("A project skill marker.") | not) and all(tostring | contains("A user skill marker."))' "pi leaves out the claude code skills of a project it doesn't trust"
shared_pi_session "call read with {\"path\": \"$pi_shared/loco/pi/claude-code-plugins/pi-tool@pi-market/1.0.0/skills/pi-tool-pi-skill/references/notes.md\"} now"
expect 'any(tostring | contains("plugin-reference-marker"))' "pi reads a plugin skill's files without asking"
echo '["enabledPlugins"]' >"$pi_shared/loco/kept-user-settings.json"
shared_pi_session "hello"
expect 'all(tostring | contains("A claude-only skill marker."))' "pi loads the plugins loco keeps from claude code"
rm -f "$pi_shared/loco/kept-user-settings.json"
in_pi_shared_homes "$repository/bin/loco" plugin sync on >/dev/null
shared_pi_session "hello"
expect 'all(tostring | contains("A claude-only skill marker."))' "pi loads claude code's plugins when plugin sync is on"
in_pi_shared_homes "$repository/bin/loco" plugin sync disable claude-only >/dev/null
shared_pi_session "hello"
expect 'all(tostring | contains("A claude-only skill marker.") | not)' "pi excludes a claude code plugin disabled in plugins.json"
in_pi_shared_homes "$repository/bin/loco" plugin sync off >/dev/null
echo "{\"autoMemoryDirectory\":\"$pi_shared/custom-memory\"}" >"$pi_shared/claude/settings.json"
shared_pi_session "call write with {\"path\": \"$pi_shared/custom-memory/note.md\", \"content\": \"a memory\"} now"
[[ -f $pi_shared/custom-memory/note.md ]] || { echo "FAIL: pi writes to claude code's own memory folder without asking" >&2; exit 1; }
expect "all(tostring | contains(\"the folder $pi_shared/custom-memory\"))" "pi uses claude code's own memory folder"
grep -q 'Showing "pi-screen"' <<<"$(pi_tool show_mockup "{\"name\": \"pi-screen\", \"spec\": {\"root\": \"go\", \"elements\": {\"go\": {\"type\": \"Button\", \"props\": {\"label\": \"Go\"}}}}}")" && jq -e '.root.props.label == "Go"' "$LOCO_HOME/mockups/pi-project/pi-screen.json" >/dev/null || { echo "FAIL: pi shows a mockup" >&2; exit 1; }
grep -q '"Go"' <<<"$(pi_tool read "{\"path\": \"$LOCO_HOME/mockups/pi-project/pi-screen.json\"}")" || { echo "FAIL: pi reads loco's mockups folder" >&2; exit 1; }
echo "ok: pi reads loco's mockups folder"
grep -q 'Changed "pi-screen": 1 change made' <<<"$(pi_tool change_mockup "{\"name\": \"pi-screen\", \"changes\": [{\"do\": \"set\", \"id\": \"button-1\", \"props\": {\"label\": \"Start\"}}]}")" && jq -e '.root.props.label == "Start"' "$LOCO_HOME/mockups/pi-project/pi-screen.json" >/dev/null || { echo "FAIL: pi changes a mockup by element id" >&2; exit 1; }
echo "ok: pi changes a mockup by element id"
pi_tool write "{\"path\": \"$LOCO_HOME/mockups/pi-project/written.json\", \"content\": \"x\"}" >/dev/null
[[ ! -e $LOCO_HOME/mockups/pi-project/written.json ]] || { echo "FAIL: pi asks before writing to loco's mockups folder" >&2; exit 1; }
echo "ok: pi asks before writing to loco's mockups folder"
echo "ok: pi shows a mockup"
: >"$requests"
(cd "$workspace/pi-project" && "$repository/libexec/run-pi" --mockup -p "/mockup a pricing page with three plans" </dev/null >/dev/null)
expect 'length > 0 and any(tostring | contains("Use the show_mockup tool to show me this as a UI mockup: a pricing page with three plans"))' "pi has a /mockup command"
grep -q 'Saved the brief' <<<"$(pi_tool save_brief "{\"name\": \"Pi Notes\", \"purpose\": \"Keep class notes\", \"people\": [\"Students\"], \"jobs\": [\"Find last week's notes\"], \"data\": [\"Note: title, body, date\"]}")" && grep -q '^## Jobs' "$LOCO_HOME/mockups/pi-notes/brief.md" || { echo "FAIL: pi saves a brief" >&2; exit 1; }
echo "ok: pi saves a brief"
: >"$requests"
(cd "$workspace/pi-project" && "$repository/libexec/run-pi" --mockup -p "/brief a recipe app for busy parents" </dev/null >/dev/null)
expect 'length > 0 and any(tostring | contains("Write a clean-room design brief for this, and save it with the save_brief tool: a recipe app for busy parents"))' "pi has a /brief command"
grep -q 'Saved the theme' <<<"$(pi_tool save_theme "{\"colours\": {\"primary\": \"#1D4ED8\"}}")" && jq -e '.colours.primary == "#1d4ed8"' "$LOCO_HOME/mockups/pi-project/theme.json" >/dev/null || { echo "FAIL: pi saves a theme" >&2; exit 1; }
echo "ok: pi saves a theme"
expect 'length > 0 and any(tostring | contains("then give it its own look"))' "pi offers the design skill"
grep -q 'Two peaks' <<<"$(pi_tool read "{\"path\": \"$repository/claude-code/plugin/skills/design/references/marks.md\"}")" || { echo "FAIL: pi reads the design skill's references" >&2; exit 1; }
echo "ok: pi reads the design skill's references"
: >"$requests"
(cd "$workspace/pi-project" && "$repository/libexec/run-pi" --mockup -p "/theme warmer and rounder" </dev/null >/dev/null)
expect 'length > 0 and any(tostring | contains("theme with the save_theme tool: warmer and rounder"))' "pi has a /theme command"

other_model="google/gemma-other"

: >"$requests"
reply=$(CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/libexec/run-claude" --model "$other_model" -p "hello" </dev/null)
grep -q stub-reply <<<"$reply"
model=$other_model expect 'map(select(.path == "/v1/messages")) | length > 0 and all(.body.model == $model)' "claude code sends the chosen model"

: >"$requests"
reply=$("$repository/libexec/run-pi" --model "$other_model" -p "hello" </dev/null)
grep -q stub-reply <<<"$reply"
model=$other_model expect 'length > 0 and all(.body.model == $model)' "pi sends the chosen model"

mkdir "$workspace/stubs"
printf '#!/bin/sh\necho "$@" >>"%s"\n' "$workspace/lms.log" >"$workspace/stubs/lms"
chmod +x "$workspace/stubs/lms"
: >"$requests"
PATH="$workspace/stubs:$PATH" "$repository/libexec/load-model" "$other_model"
expect 'any(.path == "/api/v1/models/load" and .body.model == "google/gemma-other" and .body.context_length == 131072 and .body.parallel == 1 and .body.flash_attention == true and .body.offload_kv_cache_to_gpu == true and .body.eval_batch_size == 2048 and .body.physical_batch_size == 2048 and .body.context_checkpoints == 128 and .body.lazy_mode == "auto" and .body.speculative_draft_mtp == true and .body.speculative_draft_max_tokens == 2)' "load-model loads via LM Studio v1 REST API with tuned parallel, ubatch, checkpoints, lazy_mode, and MTP"
: >"$requests"
PATH="$workspace/stubs:$PATH" "$repository/libexec/load-model" "no-mtp/model"
expect 'any(.path == "/api/v1/models/load" and .body.model == "no-mtp/model" and .body.speculative_draft_mtp == true) and any(.path == "/api/v1/models/load" and .body.model == "no-mtp/model" and .body.parallel == 1 and .body.physical_batch_size == 2048 and (.body | has("speculative_draft_mtp") | not))' "load-model falls back cleanly to tuned REST load when a model rejects MTP"
: >"$requests"
PATH="$workspace/stubs:$PATH" "$repository/libexec/load-model" "$other_model" --context-length 65536 --parallel 2 --no-mtp
expect 'any(.path == "/api/v1/models/load" and .body.context_length == 65536 and .body.parallel == 2 and (.body | has("speculative_draft_mtp") | not))' "load-model honors --context-length, --parallel, and --no-mtp"
: >"$workspace/lms.log"
LOCO_LMS_CLI_LOAD=1 PATH="$workspace/stubs:$PATH" "$repository/libexec/load-model" "$other_model"
grep -qx "load $other_model --context-length 131072 --gpu max --parallel 1 --identifier $other_model" "$workspace/lms.log" || { echo "FAIL: load-model falls back to lms load" >&2; exit 1; }
echo "ok: load-model falls back to lms load"

llama_dry=$( "$repository/libexec/start-llama" --dry-run unsloth/Qwen4-35B-A3B-GGUF:UD-IQ4_XS --context-length 65536 )
grep -q -- '-hf unsloth/Qwen4-35B-A3B-GGUF:UD-IQ4_XS' <<<"$llama_dry" \
  && grep -q -- '-fa on' <<<"$llama_dry" \
  && grep -q -- '-ctk q8_0 -ctv q8_0' <<<"$llama_dry" \
  && grep -q -- '-b 2048 -ub 2048' <<<"$llama_dry" \
  && grep -q -- '--jinja' <<<"$llama_dry" \
  && grep -q -- '--spec-type draft-mtp --spec-draft-n-max 2' <<<"$llama_dry" || { echo "FAIL: start-llama dry-run flags: $llama_dry" >&2; exit 1; }
echo "ok: start-llama builds tuned llama-server command"
llama_dflash=$( "$repository/libexec/start-llama" --dry-run --draft-model /tmp/draft.gguf unsloth/Qwen4-35B-A3B-GGUF:UD-IQ4_XS )
grep -q -- '--spec-type draft-dflash2 -md /tmp/draft.gguf' <<<"$llama_dflash" || { echo "FAIL: start-llama draft-dflash2 flags: $llama_dflash" >&2; exit 1; }
echo "ok: start-llama supports draft-dflash2"
if [[ $(uname -s) == Darwin ]]; then
  tune_48=$(LOCO_TEST_MEMSIZE_BYTES=51539607552 "$repository/bin/loco" tune --status)
  grep -q 'Recommended iogpu.wired_limit_mb: 40960 MB' <<<"$tune_48" || { echo "FAIL: loco tune recommends 40960 MB on 48 GB Mac: $tune_48" >&2; exit 1; }
  echo "ok: loco tune recommends 40960 MB on 48 GB Mac"
  tune_16=$(LOCO_TEST_MEMSIZE_BYTES=17179869184 "$repository/bin/loco" tune --status)
  grep -q 'keep macOS default' <<<"$tune_16" || { echo "FAIL: loco tune keeps default on 16 GB Mac: $tune_16" >&2; exit 1; }
  echo "ok: loco tune keeps default on 16 GB Mac"
fi
if [[ $(uname -s) == Darwin && $(uname -m) == arm64 ]] && command -v brew >/dev/null 2>&1; then
  setup_omlx_out=$("$repository/bin/loco" setup omlx --dry-run)
  grep -q '"qwen4_ple_ssd_offload": true' <<<"$setup_omlx_out" \
    && grep -q '"external_engine": "splash"' <<<"$setup_omlx_out" \
    && grep -q 'RadixArk/Qwen4-35B-A3B-Dflash2' <<<"$setup_omlx_out" || { echo "FAIL: loco setup omlx dry-run: $setup_omlx_out" >&2; exit 1; }
  echo "ok: loco setup omlx dry-run prints downloads and settings"
  mkdir -p "$workspace/omlx-bin" "$workspace/omlx-home" "$workspace/omlx-loco"
  printf '#!/bin/sh\necho "brew $*" >>"%s"\n' "$workspace/omlx-setup.log" >"$workspace/omlx-bin/brew"
  printf '#!/bin/sh\necho "hf $*" >>"%s"\n' "$workspace/omlx-setup.log" >"$workspace/omlx-bin/hf"
  printf '#!/bin/sh\necho "omlx $*" >>"%s"\n' "$workspace/omlx-setup.log" >"$workspace/omlx-bin/omlx"
  printf '#!/bin/sh\nexit 0\n' >"$workspace/omlx-bin/splash"
  chmod +x "$workspace/omlx-bin/"*
  echo '{"port": 8000, "custom_flag": true}' >"$workspace/omlx-home/settings.json"
  echo '{"version": 3, "models": {"existing-model": {"temperature": 0.5}}}' >"$workspace/omlx-home/model_settings.json"
  PATH="$workspace/omlx-bin:$PATH" OMLX_HOME="$workspace/omlx-home" LOCO_HOME="$workspace/omlx-loco" LOCO_LM_STUDIO_MODELS_DIR="$workspace/no-lmstudio" "$repository/bin/loco" setup omlx --default >/dev/null
  grep -q "hf download mlx-community/Qwen4-35B-A3B-4bit --local-dir $workspace/omlx-home/models/Qwen4-35B-A3B-4bit" "$workspace/omlx-setup.log" \
    && grep -q "hf download RadixArk/Qwen4-35B-A3B-Dflash2 --local-dir $workspace/omlx-home/drafts/Qwen4-35B-A3B-Dflash2" "$workspace/omlx-setup.log" \
    && grep -q "omlx start" "$workspace/omlx-setup.log" || { echo "FAIL: loco setup omlx downloads models and starts omlx:" >&2; cat "$workspace/omlx-setup.log" >&2; exit 1; }
  jq -e --arg models "$workspace/omlx-home/models" --arg cache "$workspace/omlx-home/cache" '.custom_flag == true and .model_dir == $models and .paged_ssd_cache_dir == $cache and .port == 8000' "$workspace/omlx-home/settings.json" >/dev/null || { echo "FAIL: loco setup omlx merges settings.json" >&2; cat "$workspace/omlx-home/settings.json" >&2; exit 1; }
  jq -e --arg draft "$workspace/omlx-home/drafts/Qwen4-35B-A3B-Dflash2" '.models["existing-model"].temperature == 0.5 and .models["Qwen4-35B-A3B-4bit"] == {trust_remote_code: true, qwen4_ple_ssd_offload: true, max_context_window: 131072, external_engine: "splash", dflash_enabled: true, dflash_draft_model: $draft}' "$workspace/omlx-home/model_settings.json" >/dev/null || { echo "FAIL: loco setup omlx merges model_settings.json" >&2; cat "$workspace/omlx-home/model_settings.json" >&2; exit 1; }
  [[ $(cat "$workspace/omlx-loco/backend") == omlx ]] || { echo "FAIL: loco setup omlx --default writes backend file" >&2; exit 1; }
  echo "ok: loco setup omlx downloads models, merges omlx configs, sets default, and starts omlx"
  mkdir -p "$workspace/fake-lmstudio/qwen/qwen4-35b-a3b" "$workspace/omlx-reuse"
  echo '{}' >"$workspace/fake-lmstudio/qwen/qwen4-35b-a3b/config.json"
  : >"$workspace/fake-lmstudio/qwen/qwen4-35b-a3b/model.safetensors"
  : >"$workspace/omlx-setup.log"
  PATH="$workspace/omlx-bin:$PATH" OMLX_HOME="$workspace/omlx-reuse" LOCO_HOME="$workspace/omlx-loco" LOCO_LM_STUDIO_MODELS_DIR="$workspace/fake-lmstudio" "$repository/bin/loco" setup omlx >/dev/null
  ! grep -q "Qwen4-35B-A3B-4bit" "$workspace/omlx-setup.log" \
    && grep -q "hf download RadixArk/Qwen4-35B-A3B-Dflash2 --local-dir $workspace/omlx-reuse/drafts/Qwen4-35B-A3B-Dflash2" "$workspace/omlx-setup.log" || { echo "FAIL: loco setup omlx reuses existing LM Studio MLX model:" >&2; cat "$workspace/omlx-setup.log" >&2; exit 1; }
  expected_parent=$(cd "$workspace/fake-lmstudio/qwen" && pwd -P)
  jq -e --arg parent "$expected_parent" '.model_dir == $parent' "$workspace/omlx-reuse/settings.json" >/dev/null \
    && jq -e '.models["qwen4-35b-a3b"].external_engine == "splash" and .models["qwen4-35b-a3b"].qwen4_ple_ssd_offload == true' "$workspace/omlx-reuse/model_settings.json" >/dev/null || { echo "FAIL: loco setup omlx configures reused LM Studio MLX model" >&2; exit 1; }
  echo "ok: loco setup omlx reuses existing LM Studio MLX model without re-downloading"
  : >"$workspace/omlx-setup.log"
  bad_path_err=$(PATH="$workspace/omlx-bin:$PATH" OMLX_HOME="$workspace/omlx-reuse" LOCO_HOME="$workspace/omlx-loco" LOCO_LM_STUDIO_MODELS_DIR="$workspace/fake-lmstudio" "$repository/bin/loco" setup omlx --model "$workspace/fake-lmstudio/qwen/does-not-exist" 2>&1 || true)
  grep -q 'local MLX model directory not found' <<<"$bad_path_err" \
    && grep -q "$expected_parent/qwen4-35b-a3b" <<<"$bad_path_err" \
    && [[ ! -s $workspace/omlx-setup.log ]] || { echo "FAIL: loco setup omlx rejects a missing local path and lists discovered MLX models: $bad_path_err" >&2; exit 1; }
  echo "ok: loco setup omlx rejects a missing local path instead of passing it to hf download"
fi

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

loco() {
  PATH="$workspace/stubs:$PATH" CLAUDE_CONFIG_DIR="$workspace/claude" "$repository/bin/loco" "$@" </dev/null
}

for harness in claude pi; do
  : >"$requests"
  : >"$workspace/lms.log"
  echo '[]' >"$workspace/loaded.json"
  reply=$(loco harness="$harness" -p "hello")
  grep -q stub-reply <<<"$reply"
  jq -es 'any(.path == "/api/v1/models/load" and .body.model == "google/gemma-other")' "$requests" >/dev/null || { echo "FAIL: loco loads the model for $harness" >&2; exit 1; }
  model=$other_model expect 'map(select(.path != "/api/v1/models/load" and .body.model)) | length > 0 and all(.body.model == $model)' "loco harness=$harness runs with the picked model"
done

printf '#!/bin/sh\nexit 1\n' >"$workspace/stubs/fzf"

: >"$requests"
: >"$workspace/lms.log"
echo "[{\"type\":\"embedding\",\"identifier\":\"text/embed\"},{\"type\":\"llm\",\"identifier\":\"$other_model\"}]" >"$workspace/loaded.json"
loco harness=pi -p "hello" >/dev/null
! jq -es 'any(.path == "/api/v1/models/load")' "$requests" >/dev/null && ! grep -q '^load ' "$workspace/lms.log" || { echo "FAIL: loco reloads a loaded model" >&2; exit 1; }
model=$other_model expect 'length > 0 and all(.body.model == $model)' "loco uses the loaded model without asking"
expect 'length > 0 and all(.body.reasoning_effort == "low")' "pi defaults to low thinking"

: >"$requests"
: >"$workspace/lms.log"
echo '[]' >"$workspace/loaded.json"
loco model=first/model harness=pi -p "hello" >/dev/null
jq -es 'any(.path == "/api/v1/models/load" and .body.model == "first/model")' "$requests" >/dev/null || { echo "FAIL: loco model= loads that model" >&2; exit 1; }
model=first/model expect 'map(select(.path != "/api/v1/models/load")) | length > 0 and all(.body.model == $model)' "loco model= loads and uses that model without asking"

: >"$requests"
: >"$workspace/lms.log"
echo "[{\"type\":\"llm\",\"identifier\":\"$other_model\"},{\"type\":\"llm\",\"identifier\":\"first/model\"}]" >"$workspace/loaded.json"
loco harness=pi model=first/model -p "hello" >/dev/null
! jq -es 'any(.path == "/api/v1/models/load")' "$requests" >/dev/null && ! grep -q '^load ' "$workspace/lms.log" || { echo "FAIL: loco model= reloads a loaded model" >&2; exit 1; }
model=first/model expect 'length > 0 and all(.body.model == $model)' "loco model= uses a loaded model without reloading"

: >"$requests"
: >"$workspace/lms.log"
echo "[{\"type\":\"llm\",\"identifier\":\"$other_model\"}]" >"$workspace/loaded.json"
loco model="$other_model" fast-model=first/model -p "hello" >/dev/null
jq -es 'any(.path == "/api/v1/models/load" and .body.model == "first/model" and .body.parallel == 2)' "$requests" >/dev/null || { echo "FAIL: loco preloads fast-model on lmstudio with parallel=2" >&2; exit 1; }
echo "ok: loco preloads fast-model on lmstudio with parallel=2"

: >"$requests"
LOCO_OMLX_URL=http://127.0.0.1:1234 loco backend=omlx model=mlx-community/Qwen4-35B-A3B-4bit -p "hello" >/dev/null
model="mlx-community/Qwen4-35B-A3B-4bit" expect 'map(select(.path == "/v1/messages")) | length > 0 and all(.body.model == $model)' "loco backend=omlx talks to omlx"

: >"$requests"
LOCO_LLAMA_URL=http://127.0.0.1:1234 loco backend=llama model="$other_model" -p "hello" >/dev/null
model=$other_model expect 'map(select(.path == "/v1/messages")) | length > 0 and all(.body.model == $model)' "loco backend=llama talks to llama-server"

echo "[{\"type\":\"llm\",\"identifier\":\"$other_model\"}]" >"$workspace/loaded.json"

cat >"$workspace/samples.json" <<'JSON'
[{"name": "plans", "prompt": "call show_mockup with {\"name\": \"plans\", \"spec\": {\"type\": \"Card\", \"props\": {\"title\": \"Plans\"}, \"children\": [{\"type\": \"Button\", \"props\": {\"label\": \"Buy\"}}, {\"type\": \"Button\", \"props\": {\"label\": \"Sell\"}}]}} now"}]
JSON
: >"$requests"
PATH="$workspace/stubs:$PATH" node "$repository/mockup/sample.mjs" samples="$workspace/samples.json" out="$workspace/sample-run" >/dev/null
expect 'any(tostring | contains("choose the look yourself"))' "a sample run tells the model not to wait for answers"
jq -e --arg model "$other_model" '.model == $model and (.samples | length == 1) and (.samples[0] | .name == "plans" and .finished and .calls == 1 and .notShown == 0 and (.mockups | map(.project + "/" + .name) == ["plans/plans"]) and (.mockups[0].design | length == 2))' "$workspace/sample-run/summary.json" >/dev/null || { echo "FAIL: a sample run sums up what the mockup tool answered: $(cat "$workspace/sample-run/summary.json")" >&2; exit 1; }
grep -q 'src="home/mockups/plans/plans.png"' "$workspace/sample-run/index.html" || { echo "FAIL: a sample run makes a sheet of its mockups" >&2; exit 1; }
[[ -s $workspace/sample-run/plans.jsonl && -s $workspace/sample-run/home/mockups/plans/plans.json && ! -e $LOCO_HOME/mockups/plans ]] || { echo "FAIL: a sample run keeps its transcript and mockups in its own folder" >&2; exit 1; }
echo "ok: a sample run makes a sheet of its mockups and keeps them out of loco's home"

mkdir -p "$workspace/unmoved/config/loco"
echo kept >"$workspace/unmoved/config/loco/marker"
echo '[]' >"$workspace/no-samples.json"
XDG_CONFIG_HOME="$workspace/unmoved/config" LOCO_HOME="$workspace/unmoved/loco" node "$repository/mockup/sample.mjs" samples="$workspace/no-samples.json" >/dev/null 2>&1
[[ $(cat "$workspace/unmoved/loco/marker" 2>/dev/null) == kept && -d $workspace/unmoved/loco/samples && ! -e $workspace/unmoved/config/loco ]] || { echo "FAIL: a sample run moves an old loco home before it writes to the new one" >&2; exit 1; }
echo "ok: a sample run moves an old loco home before it writes to the new one"

: >"$requests"
loco harness=claude thinking=off -p "hello" >/dev/null
expect 'map(select(.path == "/v1/messages")) | length > 0 and all(.body.thinking.type == "disabled" and .body.output_config.effort == null)' "loco harness=claude thinking=off turns thinking off"

: >"$requests"
loco thinking=off harness=pi -p "hello" >/dev/null
expect 'length > 0 and all(.body.reasoning_effort == "none")' "loco harness=pi thinking=off turns thinking off"

: >"$requests"
loco thinking=low -p "hello" >/dev/null
expect 'map(select(.path == "/v1/messages")) | length > 0 and all(.body.output_config.effort == "low")' "loco defaults to claude code"

for harness in claude pi; do
  : >"$requests"
  loco harness="$harness" mockup=on -p "hello" >/dev/null
  expect 'map(select(.body.tools | length > 0)) | length > 0 and all(.body.tools | tostring | contains("show_mockup"))' "loco harness=$harness mockup=on offers the mockup tool"
done

for bad_argument in backend=ollama context=0 context=big harness=vim thinking=medium mockup=maybe; do
  ! loco "$bad_argument" -p "hello" >/dev/null 2>&1 || { echo "FAIL: loco rejects $bad_argument" >&2; exit 1; }
  echo "ok: loco rejects $bad_argument"
done

completion_candidates() {
  PATH="$workspace/stubs:$PATH" zsh -fc 'source "$1/completions/loco.zsh"; shift; _loco_candidates "$@"; print -r -- "${key_reply[*]}|${reply[*]}"' _ "$repository" "$@"
}
check_completion() {
  local expected=$1; shift
  local actual
  actual=$(completion_candidates "$@")
  [[ $actual == "$expected" ]] || { echo "FAIL: completing '$*' gave '$actual', expected '$expected'" >&2; exit 1; }
  echo "ok: completes '$*'"
}
check_completion "backend= model= fast-model= context= harness= thinking= mockup=|install update uninstall plugin marketplace mcp doctor agents attach logs stop rm respawn auto-mode accept-program purge import setup tune llama" loco ""
check_completion "|list install update uninstall enable disable details configure prune validate init test tag eval restore-set-aside marketplace sync help" loco plugin ""
check_completion "|on off status enable disable reset" loco plugin sync ""
check_completion "|list add update remove help" loco plugin marketplace ""
check_completion "|list add update remove help" loco marketplace ""
check_completion "|list get add add-json add-from-claude-desktop remove login logout reset-project-choices serve help" loco mcp ""
check_completion "|config defaults critique reset help" loco auto-mode ""
check_completion "|omlx" loco setup ""
check_completion "|--default --dry-run --skip-download --no-splash --no-start" loco setup omlx ""
check_completion "|--status --dry-run" loco tune ""
check_completion "|" loco plugin install ""
check_completion "backend= fast-model= context= harness= thinking= mockup=|" loco model=first/model ""
check_completion "backend= model= fast-model= context= mockup=|" loco harness=pi thinking=off ""
check_completion "|" loco backend=omlx model=first/model fast-model=small context=65536 harness=pi thinking=off mockup=on ""
check_completion "|backend=lmstudio backend=omlx backend=llama" loco backend=
check_completion "|context=32768 context=65536 context=131072 context=262144" loco context=
check_completion "|mockup=on" loco mockup=
check_completion "|model=first/model model=$other_model" loco model=
LOCO_OMLX_URL=http://127.0.0.1:1234 check_completion "|model=mlx-community/Qwen4-35B-A3B-4bit model=$other_model" loco backend=omlx model=
check_completion "|harness=claude harness=pi" loco harness=
check_completion "|thinking=off thinking=low thinking=high thinking=xhigh" loco thinking=x
check_completion "|" loco update ""
check_completion "|" loco uninstall ""
