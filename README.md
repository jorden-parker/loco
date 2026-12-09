# loco

Runs Claude Code or Pi on a model served by LM Studio. It comes configured for `qwen/qwen4-35b-a3b`.

## Requirements

- At least 22 GB of memory for the model ([model page](https://lmstudio.ai/models/qwen/qwen4-35b-a3b)). A 128K context needs more on top.
- LM Studio 0.4.30 or later, with the `lms` command
- Claude Code, Pi, or both

## Setup

```sh
git clone https://github.com/jorden-parker/local-qwen.git && cd local-qwen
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

## Claude Code

```sh
libexec/run-claude
```

The settings apply to that session only, so plain `claude` is unchanged. Every model alias and subagent points at the local model.

Thinking levels are `off`, `low`, `high` and `xhigh`, for example `libexec/run-claude --thinking off`. They set Claude Code's effort level, and `off` turns Claude Code's thinking off too. Without `--thinking`, Claude Code's own settings apply.

## Pi

```sh
libexec/install-pi-config
libexec/run-pi
```

If you already have `~/.pi/agent/models.json`, the installer leaves it alone; add the `lmstudio` provider from `pi/models.json` yourself.

Thinking levels are `off`, `low`, `high` and `xhigh`, for example `libexec/run-pi --thinking low`.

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

The context length and Pi's thinking levels stay as configured for Qwen, so they may not suit every model.

## Changing the context length

The default is 131072. Change it in all three places:

- `libexec/load-model`
- `claude-code/settings.json` (`CLAUDE_CODE_MAX_CONTEXT_TOKENS`)
- `pi/models.json` (`contextWindow`)

## LM Studio authentication

If "Require Authentication" is on, replace the `lmstudio` placeholder token in your local copy of `claude-code/settings.json` and Pi's `models.json`. Don't commit a real token.

## Testing

```sh
tests/test.sh
```

This needs `zsh`, `claude`, `pi`, `jq`, `python3` and a free port 1234. It checks the requests both tools send to a stand-in server. It does not run the model, and these configurations have not been run against the real model yet.
