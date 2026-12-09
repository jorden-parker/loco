# local-qwen

Claude Code and Pi configurations for `qwen/qwen4-35b-a3b` served by LM Studio.

## Requirements

- At least 22 GB of memory for the model ([model page](https://lmstudio.ai/models/qwen/qwen4-35b-a3b)). A 128K context needs more on top.
- LM Studio 0.4.30 or later, with the `lms` command
- Claude Code, Pi, or both

## Setup

```sh
git clone https://github.com/jorden-parker/local-qwen.git && cd local-qwen
lms get qwen/qwen4-35b-a3b
bin/load-model
```

To run the commands from any directory, with tab completion for their arguments (zsh):

```sh
bin/install-path
```

## Claude Code

```sh
bin/claude-qwen
```

The settings apply to that session only, so plain `claude` is unchanged. Every model alias and subagent points at the local model.

Thinking levels are `off`, `low`, `high` and `xhigh`, for example `bin/claude-qwen --thinking off`. They set Claude Code's effort level, and `off` turns Claude Code's thinking off too. Without `--thinking`, Claude Code's own settings apply.

## Pi

```sh
bin/install-pi-config
bin/pi-qwen
```

If you already have `~/.pi/agent/models.json`, the installer leaves it alone; add the `lmstudio` provider from `pi/models.json` yourself.

Thinking levels are `off`, `low`, `high` and `xhigh`, for example `bin/pi-qwen --thinking low`.

## Using another model

`qwen-local` starts on the model loaded in LM Studio. If several are loaded you choose one, and if none are you choose a downloaded model to load. Choosing needs [fzf](https://github.com/junegunn/fzf).

```sh
bin/qwen-local       # Claude Code
bin/qwen-local pi    # Pi
```

A thinking level after the tool sets thinking for both the model and the tool:

```sh
bin/qwen-local claude off
bin/qwen-local pi high
bin/qwen-local low   # Claude Code
```

Or do it by hand. Pass the model id shown by `lms ls`:

```sh
bin/load-model <model-id>
bin/claude-qwen --model <model-id>
bin/pi-qwen --model <model-id>
```

The context length and Pi's thinking levels stay as configured for Qwen, so they may not suit every model.

## Changing the context length

The default is 131072. Change it in all three places:

- `bin/load-model`
- `claude-code/settings.json` (`CLAUDE_CODE_MAX_CONTEXT_TOKENS`)
- `pi/models.json` (`contextWindow`)

## LM Studio authentication

If "Require Authentication" is on, replace the `lmstudio` placeholder token in your local copy of `claude-code/settings.json` and Pi's `models.json`. Don't commit a real token.

## Testing

```sh
tests/test.sh
```

This needs `zsh`, `claude`, `pi`, `jq`, `python3` and a free port 1234. It checks the requests both tools send to a stand-in server. It does not run the model, and these configurations have not been run against the real model yet.
