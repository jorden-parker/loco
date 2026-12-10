# loco

Runs Claude Code or Pi on a model served by LM Studio. It comes configured for `qwen/qwen4-35b-a3b`.

## Requirements

- At least 22 GB of memory for the model ([model page](https://lmstudio.ai/models/qwen/qwen4-35b-a3b)). A 128K context needs more on top.
- LM Studio 0.4.30 or later, with the `lms` command
- Claude Code, Pi, or both

## Setup

```sh
git clone https://github.com/jorden-parker/loco.git && cd loco
lms get qwen/qwen4-35b-a3b
libexec/load-model
```

To run `loco` from any directory, with tab completion for its arguments (zsh):

```sh
bin/loco install
```

Only `loco` goes on your PATH; the helper scripts stay in `libexec/`. To get the latest version later:

```sh
loco update
```

It keeps any local edits to the repository and puts them back on top of the new version.

To take `loco` off your PATH and remove its completions:

```sh
loco uninstall
```

This only removes the lines `loco install` added to `~/.zshrc`. The repository and `~/.config/loco` stay, so delete them yourself if you want them gone.

## Claude Code

```sh
libexec/run-claude
```

The settings apply to that session only, so plain `claude` is unchanged. Every model alias and subagent points at the local model.

Thinking levels are `off`, `low`, `high` and `xhigh`, for example `libexec/run-claude --thinking off`. They set Claude Code's effort level, and `off` turns Claude Code's thinking off too. Without `--thinking`, Claude Code's own settings apply.

The settings also adapt Claude Code to LM Studio:

- An `ANTHROPIC_API_KEY` exported in your shell is not sent to the local server, and neither are other Anthropic, Bedrock, telemetry and package-registry variables exported there.
- Claude Code waits up to 30 minutes for a silent server instead of 5, because LM Studio sends nothing while it reads a long prompt.
- Every tool is sent with each request. LM Studio rejects the tools Claude Code would otherwise load on demand.
- Web search is off, because it runs on Anthropic's servers.
- Claude Code's bundled skills are off, because their descriptions take up context in every request.
- Tools a local session rarely needs are off, because every tool takes up context: Monitor, SendMessage, Workflow, ScheduleWakeup, CronCreate, EnterWorktree, ExitWorktree, ReportFindings, ListAgents and NotebookEdit.
- Replies are capped at 16384 tokens and file reads at 10000, so more of the context is left for the conversation before Claude Code compacts it.

### Your Claude Code settings

`loco` gives Claude Code its own home, `~/.config/loco/claude-code`, in place of `~/.claude`. Its settings live in `~/.config/loco/claude-code/settings.json`: `loco install`, `loco update` and every session write loco's settings from `claude-code/settings.json` into that file. Settings you change in a `loco` session, for example with `/statusline` or `/config`, are saved there too, and plain `claude` never sees them. A status line script that `/statusline` writes is saved in loco's home as well, not in `~/.claude`.

You can edit the file yourself. When an update changes one of loco's settings, the new value replaces the old one only if you never changed it, and your additions to lists such as `permissions.deny` stay. The model you pick, `thinking=` and the context length LM Studio reports are set for each session and win over the file. Project settings win over it, as they do over `~/.claude/settings.json` for plain `claude`.

Your `CLAUDE.md`, skills, agents and commands in `~/.claude` are linked into loco's home the first time you run it. To give `loco` its own, delete the link and put your own file or folder there. `loco` also shares Claude Code's auto memory: it reads and writes the same `~/.claude/projects/<project>/memory` folder, or the `autoMemoryDirectory` set in `~/.claude/settings.json`. Sessions, history and folder trust are kept apart, so `loco` asks to trust each folder once.

`loco` doesn't read `~/.claude/settings.json`, so the env vars, plugins and hooks set there stay with plain `claude`. To keep some of them, list their top-level keys in `~/.config/loco/kept-user-settings.json`:

```json
["permissions", "statusLine"]
```

`env` is never kept. Where a kept setting is also in loco's settings file, loco's wins; lists such as `permissions.allow` are combined.

### Plugins

`loco` keeps its own marketplaces and plugins in `~/.config/loco/claude-code/plugins`, so the ones registered for plain `claude` don't appear in it. To give `loco` its own:

```sh
loco marketplace add <source>
loco plugin install <plugin>@<marketplace>
```

`loco plugin` also takes `update`, `uninstall`, `enable` and `disable`, and `loco marketplace` takes `update` and `remove`. To get a plugin's latest version, run `loco marketplace update` (one name, or all of them without a name), then `loco plugin update <plugin>@<marketplace>`, and restart `loco`. These commands record the plugin in `~/.config/loco/claude-code/.claude/settings.local.json`, so plain `claude` doesn't load it. Marketplaces and plugins your organization sets in managed settings still appear in both.

## Pi

```sh
libexec/install-pi-config
libexec/run-pi
```

If you already have `~/.pi/agent/models.json`, the installer leaves it alone; add the `lmstudio` provider from `pi/models.json` yourself.

Thinking levels are `off`, `low`, `high` and `xhigh`, for example `libexec/run-pi --thinking low`. Without `--thinking`, Pi asks for `high`.

`run-pi` loads `pi/safe-settings.ts`, an extension that asks you before Pi:

- reads, writes, edits or lists a path outside the folder you started Pi in. Symlinks and `..` are followed to where they really point.
- runs a bash command that names a path outside that folder (an absolute path, `~` or `..`), or one that starts with `sudo`, `rm -r`/`rm -f`, `git push --force` or `chmod 777`.

In print mode (`-p`) there is no one to ask, so those tool calls are blocked. The bash check reads the command's words, so a command that builds a path at run time, such as `cat $HOME/x`, can get past it. The extension applies to `run-pi` and `loco harness=pi` sessions only, not to plain `pi`.

Pi gives up on a server that stays silent for 5 minutes, and LM Studio sends nothing while it reads a long prompt. To wait longer, set `httpIdleTimeoutMs` in `~/.pi/agent/settings.json`, for example to `1800000`. That file applies to every Pi session, so the installer doesn't change it.

## Using another model

```sh
loco model=<model-id> harness=claude|pi thinking=off|low|high|xhigh
```

Every setting is optional and they can come in any order; press Tab to see them, and Tab after `model=` to list your LM Studio models.

- `model=` loads that model if it isn't loaded yet. Without it, `loco` uses the model loaded in LM Studio. If several are loaded you choose one, and if none are you choose a downloaded model to load. Choosing needs [fzf](https://github.com/junegunn/fzf).
- `harness=` is `claude` (Claude Code, the default) or `pi`.
- `thinking=` sets thinking for both the model and the harness. Without it, the harness's own settings apply.

Anything else is passed to the harness, for example `loco harness=pi thinking=off -p "hello"`.

Or do it by hand. Pass the model id shown by `lms ls`:

```sh
libexec/load-model <model-id>
libexec/run-claude --model <model-id>
libexec/run-pi --model <model-id>
```

Pi's context length and thinking levels stay as configured for Qwen, so they may not suit every model.

## Changing the context length

The default is 131072. Change it in all three places:

- `libexec/load-model`
- `claude-code/settings.json` (`CLAUDE_CODE_MAX_CONTEXT_TOKENS`)
- `pi/models.json` (`contextWindow`)

Claude Code uses the context length LM Studio reports for the loaded model (`lms ps`), and falls back to the value in `~/.config/loco/claude-code/settings.json` when the model isn't loaded. Pi always uses `contextWindow`, so check `lms ps` if LM Studio loaded the model with a different length.

## LM Studio authentication

If "Require Authentication" is on, replace the `lmstudio` placeholder token in `~/.config/loco/claude-code/settings.json` and in your local copy of Pi's `models.json`. Don't commit a real token.

## Testing

```sh
tests/test.sh
```

This needs `zsh`, `claude`, `pi`, `jq`, `python3` and a free port 1234. It checks the requests both tools send to a stand-in server. It does not run the model. The Claude Code settings have been run against `qwen/qwen3.5-9b` on LM Studio 0.4.20, but not against `qwen/qwen4-35b-a3b` yet.
