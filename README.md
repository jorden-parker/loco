# loco

Runs Claude Code or Pi on a local model served by LM Studio, [oMLX](https://omlx.ai) (+ Splash / DFlash2 on Apple Silicon), or `llama-server` (`llama.cpp`). It comes configured for `qwen/qwen4-35b-a3b`.

## Requirements

- At least 22 GB of memory for the model ([model page](https://lmstudio.ai/models/qwen/qwen4-35b-a3b)). A 64K–128K context needs more on top (on 48 GB Apple Silicon Macs, `oMLX` with `qwen4_ple_ssd_offload` frees ~11–18 GB by keeping Qwen4's N-gram table on SSD).
- One local backend: LM Studio 0.4.30+ (with `lms`), `oMLX` + `Splash` (recommended for maximum speed on Apple Silicon), or `llama-server` (`brew install llama.cpp`)
- Claude Code, Pi, or both
- Node.js 18 or later, so Claude Code counts the context correctly (see [Claude Code](#claude-code)), and for the mockup tool
- Optional: Chrome, Chromium, Brave or Edge, so the mockup tool can check layouts and accessibility, and take screenshots

## Setup

```sh
git clone https://github.com/jorden-parker/loco.git && cd loco
lms get qwen/qwen4-35b-a3b
libexec/load-model
```

`libexec/load-model` loads the model at 131072 context by default (override with `context=65536` or `--context-length 65536`). It first calls LM Studio's `POST /api/v1/models/load` API with `parallel: 1`, Flash Attention, GPU KV cache offload, `eval_batch_size` and `physical_batch_size` of 2048, `context_checkpoints: 128`, `lazy_mode: "auto"`, and Draft MTP (`max_tokens: 2`), falling back cleanly for models without MTP or older LM Studio builds, and to `lms load --gpu max --parallel 1` if needed.

To run `loco` from any directory, with tab completion for its arguments (zsh):

```sh
bin/loco install
```

Only `loco` goes on your PATH; the helper scripts stay in `libexec/`. To get the latest version later:

```sh
loco update
```

It keeps any local edits to the repository and puts them back on top of the new version.

loco keeps its own files in `~/.loco` (set `LOCO_HOME` to use another folder). Older versions used `~/.config/loco`: the next `loco` command, `loco update` included, moves it to `~/.loco` and updates the plugin paths inside it. If both folders exist, it leaves `~/.config/loco` alone and says so. Close running `loco` sessions before updating, so none of them keeps writing to the old folder.

To take `loco` off your PATH and remove its completions:

```sh
loco uninstall
```

This only removes the lines `loco install` added to `~/.zshrc`. The repository and `~/.loco` stay, so delete them yourself if you want them gone.

## Claude Code

```sh
libexec/run-claude
```

The settings apply to that session only, so plain `claude` is unchanged. Every model alias and subagent points at the local model.

Thinking levels are `off`, `low`, `high` and `xhigh`, for example `libexec/run-claude --thinking high`. They set Claude Code's effort level, and `off` turns Claude Code's thinking off too. Without `--thinking`, `loco` defaults to `low` effort so routine tool calls stay fast like a frontier model; pass `thinking=high` or `thinking=xhigh` when you want deeper reasoning.

The settings also adapt Claude Code to LM Studio:

- An `ANTHROPIC_API_KEY` exported in your shell is not sent to the local server, and neither are other Anthropic, Bedrock, telemetry and package-registry variables exported there.
- Claude Code waits up to 30 minutes for a silent server instead of 5, because LM Studio sends nothing while it reads a long prompt.
- Every tool is sent with each request. LM Studio rejects the tools Claude Code would otherwise load on demand.
- Web search is off, because it runs on Anthropic's servers.
- Claude Code's bundled skills are off, because their descriptions take up context in every request.
- Tools a local session rarely needs are off, because every tool takes up context: Monitor, SendMessage, Workflow, ScheduleWakeup, CronCreate, CronDelete, CronList, EnterWorktree, ExitWorktree, ReportFindings, ListAgents, NotebookEdit, TaskStop, RemoteTrigger, PushNotification and Artifact.
- Background model calls (terminal title updates, subagent progress summaries, away recaps, feedback surveys, next-prompt suggestions and auto-mode permission classifiers) are off, so they don't queue behind or stall the local model.
- Built-in git instructions, background-task schemas, cron/workflow/ship/advisor features and per-turn token/todo reminders are off (`includeGitInstructions: false`, `ENABLE_TOOL_SEARCH=false`, etc.), trimming ~1,100 tokens off every cold start and keeping git changes from busting the prompt cache across sessions.
- Dynamic per-folder sections (working directory, memory paths and environment info) are moved from the system prompt into the first user message (`--exclude-dynamic-system-prompt-sections`), so LM Studio can reuse the cached system prompt and tool definitions across sessions.
- Replies are capped at 16384 tokens, file reads at 10000, Bash output at 10000 characters and MCP tool output at 8000 tokens, so noisy commands don't flood the context and slow every following turn.
- Requests to local `http://` backends (`lmstudio`, `omlx` and `llama`) go through a small HTTP keep-alive relay that `run-claude` starts on a free local port. It rewrites any mid-conversation `role: "system"` message to `"user"` so local engines and Jinja templates don't hoist it to the front and invalidate the KV cache (`#2739`), strips historical `thinking` blocks from earlier assistant turns (avoiding Qwen's mid-session cache cliff and LM Studio Splash `#2727`), explicitly sends `thinking: {"type": "disabled"}` when `thinking=off`, and caps `low` effort thinking with `budget_tokens: 1024` (override with `LOCO_LOW_THINKING_BUDGET`, or `0` to pass `adaptive` through unchanged) so local servers that ignore `output_config.effort` stay fast. For `lmstudio`, it also subtracts `cache_read_input_tokens` from `input_tokens` so Claude Code doesn't double-count cached tokens and compact at half context; `omlx` and `llama` already use native Anthropic token accounting so the relay leaves their token counts untouched (`--no-token-adjust`). Set `LOCO_PERF_LOG=/path/to/perf.jsonl` to log TTFT, total latency, and cache hit percentage per turn across all three backends. It stops when the session ends, and an `https://` address is used directly without the relay. The relay needs Node.js: without it, `loco` talks to the server directly (and warns for LM Studio that Claude Code will compact early).

### Your Claude Code settings

`loco` gives Claude Code its own home, `~/.loco/claude-code`, in place of `~/.claude`. Its settings live in `~/.loco/claude-code/settings.json`: `loco install`, `loco update` and every session write loco's settings from `claude-code/settings.json` into that file. Settings you change in a `loco` session, for example with `/statusline` or `/config`, are saved there too, and plain `claude` never sees them. A status line script that `/statusline` writes is saved in loco's home as well, not in `~/.claude`.

You can edit the file yourself. When an update changes one of loco's settings, the new value replaces the old one only if you never changed it, and your additions to lists such as `permissions.deny` stay. The model you pick, `thinking=` and the context length LM Studio reports are set for each session and win over the file. Project settings win over it, as they do over `~/.claude/settings.json` for plain `claude`.

Your `CLAUDE.md`, skills, agents, commands and hooks folder in `~/.claude` are linked into loco's home the first time you run it. To give `loco` its own, delete the link and put your own file or folder there. `loco` also shares Claude Code's auto memory: it reads and writes the same `~/.claude/projects/<project>/memory` folder, or the `autoMemoryDirectory` set in `~/.claude/settings.json`. Sessions, history and folder trust are kept apart, so `loco` asks to trust each folder once.

`loco` doesn't read `~/.claude/settings.json`, so the env vars, plugins and hooks set there stay with plain `claude`. To keep some of them, list their top-level keys in `~/.loco/kept-user-settings.json`:

```json
["permissions", "statusLine"]
```

`env` is never kept. Where a kept setting is also in loco's settings file, loco's wins; lists such as `permissions.allow` are combined.

### MCP servers

The MCP servers you add with `claude mcp add` are kept in `~/.claude.json` (or `.claude.json` in `CLAUDE_CONFIG_DIR`), which `loco` doesn't read, so they don't appear in it. Every tool takes up context, so pick the ones to keep by name in `~/.loco/kept-mcp-servers.json`:

```json
["codegraph"]
```

`loco` passes each one with `--mcp-config`, with the settings it has for plain `claude`: user-scope servers, and local-scope servers added in the folder you start `loco` in. Names that aren't found are skipped. A project's `.mcp.json` is read as usual and needs no entry here. You can also manage `loco`-only MCP servers directly with `loco mcp` (`list`, `get`, `add`, `add-json`, `add-from-claude-desktop`, `remove`, `login`, `logout`, `reset-project-choices`, `serve`), which stores them in `~/.loco/claude-code/.claude.json` without touching plain `claude`. Pi sessions don't get MCP servers.

### What it does without asking

Claude Code doesn't ask before it:

- reads, edits or creates a file in `~/src/sauce-code` or `~/src/mockups`, at any depth and from any session.
- runs a `pnpm` command in a session started inside one of those two folders. That covers every `pnpm` command, including `pnpm add` and `pnpm dlx`, which download and run packages. In any other folder it still asks.
- reads a file in `~/.claude/skills`, also through the link in loco's home.

The file rules are in `permissions.allow` in loco's settings, so you can remove them or add your own in `~/.loco/claude-code/settings.json`. The two folders for `pnpm` are set in `libexec/run-claude`, because Claude Code can't limit a command rule to a folder.

### Package registry tokens

Some companies give Claude Code a `refresh-env.sh` PreToolUse hook that writes a fresh CodeArtifact token into the `env` of `~/.claude/settings.json`. `loco` keeps every PreToolUse hook there whose command contains `refresh-env.sh`, without the rest of your hooks, so the token is refreshed in `loco` sessions too. Before each Bash command, `loco` then reads `NODE_AUTH_TOKEN`, `UV_INDEX_CODEARTIFACT_USERNAME` and `UV_INDEX_CODEARTIFACT_PASSWORD` from that file as it is at that moment, so `npm` and `uv` get the token the hook has just written. No other variable is read from it.

### Plugins

`loco` keeps its own marketplaces and plugins in `~/.loco/claude-code/plugins`, so the ones registered for plain `claude` don't appear in it by default. To give `loco` its own:

```sh
loco marketplace add <source>
loco plugin install <plugin>@<marketplace>
loco plugin list
```

`loco plugin` (or `loco plugins`) supports all Claude Code plugin commands against `loco`'s plugin cache: `list`, `install` (`i`), `update`, `uninstall` (`remove`), `enable`, `disable`, `details`, `configure`, `prune` (`autoremove`), `validate`, `init` (`new`), `test`, `tag`, `eval`, `restore-set-aside`, `marketplace` and `help`. `loco marketplace` (and `loco plugin marketplace`) supports `list`, `add`, `update`, `remove` (`rm`) and `help`. To get a plugin's latest version, run `loco marketplace update` (one name, or all of them without a name), then `loco plugin update <plugin>@<marketplace>`, and restart `loco`. These commands record the plugin in `~/.loco/claude-code/.claude/settings.local.json`, so plain `claude` doesn't load it. Marketplaces and plugins your organization sets in managed settings still appear in both.

Other Claude Code subcommands that apply to `loco` are forwarded to `loco`'s isolated home (`~/.loco/claude-code`) too: `loco mcp`, `loco doctor`, `loco agents`, `loco attach`, `loco logs`, `loco stop` (`kill`), `loco rm`, `loco respawn`, `loco auto-mode`, `loco accept-program`, `loco purge` and `loco import`.

To keep `loco`'s plugins synced with plain `claude`'s instead (both Claude Code and Pi sessions), turn on plugin sync:

```sh
loco plugin sync on                     # mirror claude's enabled plugins on every launch
loco plugin sync off                    # stop syncing and remove synced entries from loco
loco plugin sync status                 # show sync state and per-plugin overrides
loco plugin sync disable <plugin>       # exclude a specific claude plugin in loco
loco plugin sync enable <plugin>        # include a specific claude plugin even when sync is off
loco plugin sync reset <plugin>         # remove a per-plugin override
```

These commands write `~/.loco/plugins.json`, which you can also edit directly:

```json
{
  "sync": true,
  "plugins": {
    "some-plugin@marketplace": false
  }
}
```

Synced plugins are resolved straight from `~/.claude/plugins` on every `loco` launch, so installs, updates and removals in plain `claude` show up automatically without touching plugins installed with `loco plugin install`.

A `loco harness=pi` session loads these plugins too, as far as Pi can: see [What Pi loads from Claude Code](#what-pi-loads-from-claude-code).

## Pi

```sh
libexec/install-pi-config
libexec/run-pi
```

If you already have `~/.pi/agent/models.json`, the installer leaves it alone; add the `lmstudio`, `omlx` and `llama` providers from `pi/models.json` yourself.

Thinking levels are `off`, `low`, `high` and `xhigh`, for example `libexec/run-pi --thinking high`. Without `--thinking`, `run-pi` defaults to `low` for faster tool turns.

`run-pi` loads `pi/safe-settings.ts`, an extension that asks you before Pi:

- reads, writes, edits or lists a path outside the folder you started Pi in. Symlinks and `..` are followed to where they really point. Reading loco's mockups folder and its design skill is allowed without asking.
- runs a bash command that names a path outside that folder (an absolute path, `~` or `..`), or one that starts with `sudo`, `rm -r`/`rm -f`, `git push --force` or `chmod 777`.

Some of Claude Code's files are the exception, so Pi can work with what you set up for Claude Code. In `~/.claude`, or `CLAUDE_CONFIG_DIR` if you set it, Pi doesn't ask before it:

- reads or lists `plugins`, `skills`, `agents`, `commands`, `hooks`, `rules` or `CLAUDE.md`, or runs a bash command that names a path there, such as a plugin's script. The same goes for those names in loco's Claude Code home, `~/.loco/claude-code`, and for the plugin copies in `~/.loco/pi/claude-code-plugins`. It still asks before its write and edit tools change a file there; a bash command can change one without a question.
- reads, writes or edits `handoffs`, the `memory` folder of any project in `projects`, or the memory folder that `autoMemoryDirectory` in `~/.claude/settings.json` names.

It still asks for the rest of that folder, such as `settings.json`, which can hold tokens, and the session transcripts in `projects`.

In print mode (`-p`) there is no one to ask, so those tool calls are blocked. The bash check reads the command's words, so a command that builds a path at run time, such as `cat $HOME/x`, can get past it. The extension applies to `run-pi` and `loco harness=pi` sessions only, not to plain `pi`.

### What Pi loads from Claude Code

`run-pi` also loads `pi/claude-code.ts`, an extension that gives a Pi session what a `loco` Claude Code session has:

- **Instructions:** the `CLAUDE.md` in loco's Claude Code home, which is your `~/.claude/CLAUDE.md` unless you gave loco its own. Pi reads a project's `CLAUDE.md` and `AGENTS.md` by itself.
- **Skills and commands:** the ones in loco's Claude Code home (`skills` and `commands`, your `~/.claude` ones unless you gave loco its own), and the project's own in `.claude/skills` and `.claude/commands`. Run a skill with `/skill:<name>` and a command with `/<name>`. The project's are left out when you decline Pi's project trust or start with `--no-approve`.
- **Plugins:** the plugins a `loco` Claude Code session loads: the ones installed with `loco plugin install`, the ones synced from Claude Code via `~/.loco/plugins.json` (`loco plugin sync`), and Claude Code's own if `enabledPlugins` is listed in `~/.loco/kept-user-settings.json`. Pi gets each plugin's skills and commands under the plugin's name: the skill `save` of a plugin `notes` is `/skill:notes-save`, where Claude Code has `/notes:save`. A name that already starts with the plugin's name stays as it is. `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}` and `${CLAUDE_SKILL_DIR}` are filled in, so a skill can run the plugin's scripts, and `CLAUDE_PROJECT_DIR` is set to the folder Pi started in for the commands it runs. The filled-in copies are written to `~/.loco/pi/claude-code-plugins` each time Pi starts.
- **Session-start hooks:** each plugin's `SessionStart` command hooks run when a Pi session starts, is resumed or is cleared with `/new`. They get Claude Code's hook input on stdin, with `CLAUDE_PLUGIN_ROOT`, `CLAUDE_PLUGIN_DATA` and `CLAUDE_PROJECT_DIR` set. What they print, or return as `additionalContext`, is added to the system prompt, and Pi waits for them before the first reply. A hook that fails or runs past its timeout adds nothing. A plugin's own options (`CLAUDE_PLUGIN_OPTION_…`) and `CLAUDE_ENV_FILE` are not set.
- **Memory:** the system prompt names the project's Claude Code memory folder, shows its `MEMORY.md`, and says how to save a memory in Claude Code's file format. It is the folder a `loco` Claude Code session uses, so both harnesses read and write the same memories.

Pi has nothing to run the rest with, so these are not loaded: a plugin's agents, MCP servers, hook modules (`.tsx`) and hooks for other events (`PreToolUse`, `PostToolUse`, `Stop` and so on), the agents in `~/.claude/agents`, hooks from settings files, and the plugins your organization sets in managed settings. Skills and commands a plugin keeps outside its `skills` and `commands` folders are not found. `$ARGUMENTS` in a skill is left as written; Pi adds what you type after `/skill:<name>` below the skill. `@` imports in `CLAUDE.md` are not followed.

Pi gives up on a server that stays silent for 5 minutes, and LM Studio sends nothing while it reads a long prompt. To wait longer, set `httpIdleTimeoutMs` in `~/.pi/agent/settings.json`, for example to `1800000`. That file applies to every Pi session, so the installer doesn't change it.

## Mockups

Mockups are off unless you ask for them, because their tools, commands and design skill take up context in every request. Start the session with `mockup=on`:

```sh
loco mockup=on
```

With the scripts in `libexec/`, pass `--mockup`: `libexec/run-claude --mockup` or `libexec/run-pi --mockup`.

Both harnesses then get a `show_mockup` tool, so the model can show you a UI mockup without writing code. It describes the screen as a short JSON tree of components: shadcn/ui ones (Card, Table, Input, Tabs and 28 more) rendered by [json-render](https://github.com/vercel-labs/json-render), plus four page pieces of loco's own (AppShell, PageHeader, Stat, Logo). The tool:

1. reads the spec forgivingly (see [Forgiving input](#forgiving-input)) and checks every element against the component catalog. It rejects a spec only when nothing in it can be shown.
2. saves it to `~/.loco/mockups/<project>/<name>.json`, so mockups stay out of your repositories. Each project gets its own folder; the model passes a project name, or the tool uses the name of the folder you started the session in. The file holds the tree with only the props the model set, one element per line, so it is short for the model to read back.
3. serves a viewer at `http://127.0.0.1:4747` (or a free port if 4747 is taken) and returns the link, with a list of the mockups already in that project. The page lists every mockup, grouped by project, and switches to a new one as soon as the model shows it. Its toolbar shows the mockup at desktop, tablet (768 px) or phone (390 px) width, as designed or in light or dark mode, and in any colour theme or [look](#looks). Grids collapse to one column at phone width. The tool also returns a link to the mockup as a [prototype](#prototype).
4. checks the design against its own rules and tells the model what to fix (see [Design rules](#design-rules)).
5. checks the result in a headless browser, if you have one (see [Checking its own work](#checking-its-own-work)).

Ask in plain words, or use the commands, which tell the model what to do step by step. Claude Code puts the plugin's name in front of plugin commands, so they are `/loco:mockup`, `/loco:theme` and `/loco:brief` there; typing `/mockup`, `/theme` or `/brief` in the `/` menu finds them. In Pi they are `/mockup`, `/theme` and `/brief`.

| To | Run |
| --- | --- |
| Mock up a new idea | `/loco:mockup a habit tracker home screen` |
| Mock up every page and component in a spec or brief | `/loco:mockup docs/spec.md` |
| Change a mockup, even from an earlier session | `/loco:mockup add a cancel button to page-billing` |
| Write a brief for a new project | `/loco:brief a recipe app for busy parents` |
| Write a clean-room brief of an existing app, to redesign it from scratch | `/loco:brief ~/src/my-app` |
| Change a brief | `/loco:brief add to invoicing-app's brief: invoices over $10k need approval` |

From a spec, the model shows each page as `page-<name>` and each key component as `component-<name>` with its main states side by side. To change a mockup it didn't make in this session, it reads `~/.loco/mockups/<project>/<name>.json` first and then changes it with `change_mockup`, so nothing you already have is lost.

The tool runs its own viewer, and its description and `/loco:mockup` tell the model to pass on the link exactly as returned, start no dev server and never rewrite the link to match the project's own dev URLs.

### Prototype

Each mockup also has a prototype link, `http://127.0.0.1:4747/?prototype=1#<project>/<name>`: the mockup alone in the window, with no list of mockups and no toolbar. The tool returns it beside the viewer link, and the Prototype button in the viewer's toolbar opens the mockup you are looking at in a new tab.

Clicking a nav item, a button or a link opens the mockup in the same project that is named after its label: "Invoices" opens `page-invoices` (or `invoices`), and "New invoice" opens `page-new-invoice`. This works in the prototype and in the viewer. The tool's description and `/loco:mockup` tell the model to name pages to match.

A control with no mockup named after it does nothing. Neither does a table row, since it has no label of its own, so a detail page is reached by its link, not by clicking through.

### Forgiving input

A local model writes slowly, so a rejected spec costs minutes. The tool asks for the spec as a JSON string, because a slip inside an object argument makes the harness drop the whole call before the tool sees it. It then repairs what it can and shows the result, with a short note for each repair so the model can tell you or fix it:

- JSON slips: trailing commas, missing or extra closing brackets, an element closed before its `children`, and children listed under several `children` keys. If the JSON breaks beyond repair, everything before the break is still shown.
- Shape: it takes a nested tree, the older flat `{root, elements}` form, or a mix. A child that isn't defined is left out, and a missing root is replaced by the elements nothing else contains.
- Props: props written beside `props` are moved into it, numbers are turned into text where text is expected, an optional prop with a wrong value is left out, and form fields get a `name`. A required text given under another name is used, such as a Badge's `label` for its `text`. An element that still lacks a required prop is left out, and the rest of the page is shown.
- Components: a type in the wrong case is corrected. An unknown type is shown as a plain column if it has children, as an input if it has a label and a placeholder, and as plain text if it has other words. Otherwise it is left out.

It still rejects a spec that isn't JSON at all, or where the page itself or an element with children lacks a required prop, such as an AppShell with no nav.

### Changing a mockup

A small model that sends a whole page again to fix one thing makes new bracket slips somewhere else, and can go round that loop for a whole session. So a fix doesn't send the page again. Every reply of `show_mockup` lists the page's elements by id, such as `appshell-1 [pageheader-1, grid-1 [stat-1, stat-2, stat-3], card-1 "In progress" [table-1]]`, and `change_mockup` takes the mockup's name and a list of changes, each naming an element by its id:

| `do` | What it does | Fields |
|---|---|---|
| `set` | Changes props of an element. `null` takes a prop away | `id`, `props` |
| `remove` | Takes an element out, with what it holds | `id` |
| `unwrap` | Takes an element away and leaves what it holds in its place | `id` |
| `replace` | Puts a new element where one is. A new element with no children of its own keeps what the old one held | `id`, `element` |
| `add` | Adds a new element after another, or into one as its last child | `element`, and `after` or `into` |
| `move` | Moves an element after another, or into one | `id`, and `after` or `into` |

The changes are made in order on the saved mockup, then the page is shown and checked again, so the reply is `show_mockup`'s reply with the ids as they are now. If any change can't be made, such as an id that doesn't exist, a missing field or removing the root, nothing is changed and the reply says why for each one. An `element` can be an object or a JSON string. When a spec was cut short, the reply's first line says only the first part is shown and gives the call that adds the next section after the last one shown, such as `{"name": "job-board", "changes": [{"do": "add", "after": "board-1", "element": {…}}]}`. It used to say "don't send the whole spec again", and the 9B model sent the whole spec again. It then said the first part "is saved" beside the file's path, and the model opened the saved file to edit it by hand, so that line no longer names the file. The changes may be sent as a JSON string, the way a spec is: the first time the 9B model called the tool, it sent them that way. In the same session it tried to swap the page's outer Card for a Stack by listing the ids of what the Card held as the new element's children. No change could do that, so `replace` now keeps what the old element held when the new one gives no children. In the next session it did the same with a Grid for three Stats. Naming what is there by id is how this model writes "a box around these", so a new element's `children` may name elements on the page by id, which moves them into it, and ids written without quotes in a string of changes are read as ids. A `remove` of an element the same call has just moved into a new element leaves it there, because the model adds the box and then removes what it takes to be the originals. Ids in a list of props, such as `"items": [stat-1, stat-2]`, are answered with the `children` list to write. In the next session it was told to take a Card away and leave what it held, and sent `remove` for the Card followed by a `move` for each thing in it, which the tool refused because `remove` had taken them out too. That is what `unwrap` is for, and such a refusal now names it.

### Design help

Small models lay out screens badly from primitives, so the tool does part of the design for them:

- `AppShell` is an app frame whose navigation is a sidebar, a top bar or phone tabs, `Logo` the product's mark and name, `PageHeader` a title with action buttons, and `Stat` a key number with its change.
- `List`, `Timeline`, `Calendar`, `Board` and `Chart` are whole parts of a page that take their content as data, the way `Table` does: rows with a tick box, initials or a number; moments down a line; days in rows of 7, each done, missed or today; a column per stage holding small cards; a bar or line chart. A `Progress` with `shape` ring is a ring with the number inside. These are the parts a small model kept asking for: in the first 16 runs it made up a `List` or `ListItem` 22 times, a `Calendar`, `WeekBar` or `DayBox` 16 times, a `ProgressRing` 8 times and a `Timeline` 6 times, and was sent back to Table and Stat each time, so every page came out with the same structure.
- Status words in a table cell, such as Paid, Pending or Overdue, become coloured badges. A `status` in a List, in a Timeline or on a Board's card is a badge too.
- A Progress given a `max` is filled to its share of that max: `value` 3 with `max` 8 is a bar three eighths full. With no `max`, `value` is out of 100.
- A column fills the page width, and cards and form fields in a row share it. Before, a grid inside a column was squashed to the width of its text.
- The description carries a few short design rules, such as one primary button per screen and each section in its own titled card.
- Dialog, Drawer, Popover and Tooltip are left out of the description, because they show nothing until clicked. A spec that uses them is still accepted.

### Themes

`show_mockup` takes a `theme`: `neutral`, `blue`, `green`, `orange`, `rose` or `violet`. It sets the accent colour of buttons, the sidebar and focus rings, in light and dark mode. A mockup sent without one takes the theme of the newest mockup in its project, so a project stays consistent. The viewer's toolbar has a colour menu to try any mockup in another theme; "As designed" shows the saved one. These are loco's own colour values, in the style of shadcn's themes, not copies of them.

These six are presets. A project can have a theme of its own instead, which the model designs (see [A project's own theme](#a-projects-own-theme)).

### Looks

`show_mockup` also takes a `look`, which restyles the whole screen: type, corners, spacing, borders and shadows. The same spec looks like a different product in each one, so mockups of different products stop looking alike.

| Look | What it changes | Meant for |
| --- | --- | --- |
| `classic` | Nothing: shadcn's plain style | Business tools |
| `friendly` | Round corners, pill buttons, soft shadows, more room, a rounded typeface, a tinted background | Consumer apps |
| `technical` | Square corners, monospaced type, tighter spacing, small capital titles, no shadows | Developer and data tools |
| `editorial` | Serif headings, flat sections under a rule, a paper background, a narrower page | Content and premium brands |
| `bold` | Heavy headings, thick outlines with hard shadows, a sidebar in the accent colour | Playful brands |

A look is saved with the mockup and works like the theme: a mockup sent without one takes the look of the newest mockup in its project, and the viewer's toolbar has a Look menu to try any mockup in another one. Each look works in light and dark mode and with every theme. Looks use fonts already on your machine, so `friendly` and `editorial` differ a little between macOS, Windows and Linux.

`/loco:mockup` is six numbered steps, because a small model follows a list better than a paragraph: work out the kind of request, load the design skill, build the brand and save its theme, plan and show each page, check each result, and finish with the links. Before each spec the model writes the page's plan in three lines taken from the brand: who it is for (which decides the sidebar, top bar or phone tabs), what they come for (which goes first), and the 2 to 4 sections after it. That is what keeps two products' pages from coming out with the same structure. For a new idea it first asks you who will use it and on what device, the one thing it must do better than what they use now, three words for how it should feel, and its name if it has one. It then works out the product's brand from your answer, shows it to you in seven lines, writes the look in five lines (logo, heading, body, colour, shape) that each end with the brand line they come from, and saves the brand and the look as the project's own theme. To skip the questions, say how it should feel in the prompt, or add "don't ask". Given a brief, it reads the brief's Feel section instead.

### A project's own theme

The presets above make every product look like one of a few. So the model builds a brand for each project and saves it as a theme with the `save_theme` tool: its logo, typefaces, colours and corners. `/loco:mockup` does this before the first mockup of a project that has none, and `/loco:theme <what you want>` creates or changes one at any time, such as `/loco:theme warmer, and a serif for headings`.

The theme is saved to `~/.loco/mockups/<project>/theme.json`, and every mockup in the project is shown in it, in place of the presets. Saving it again restyles them all, and open viewers update by themselves.

| Field | What the model sets |
| --- | --- |
| `brand` | The product in seven lines, written first: `product`, `people`, `promise`, `personality`, `world`, `name` and `signature`. The look comes from these lines, and they are saved at the top of `theme.json` |
| `colours`, `dark` | shadcn/ui colour tokens as hex, for light and dark mode. It sets `primary`, `background` and `foreground`; the tool works out the other tokens (card, muted, border, sidebar and the rest) from those, and the text colour on `primary`. Any token it does set wins |
| `fonts` | `heading` and `body`, as CSS font-family lists |
| `headingWeight`, `radius` | The weight of headings, and the corner radius in pixels |
| `logo` | Up to 12 shapes (circle, rect, path, text) on a 32 by 32 grid. `AppShell` shows the mark beside the app name, and the `Logo` component shows it large with the name, for sign-in and landing pages |
| `look` | The preset look underneath |
| `mode` | `dark` for a product that is dark by default |

- **Brand first:** the brand is the first field of `save_theme`, with a line of guidance for each of its seven lines, so the model writes the product's world before it picks a typeface or a colour. A theme saved with no brand gets the reply "Brand first", which asks for the seven lines and for a heading typeface and a primary colour taken from the things on its world line. A missing line is named. The reply also names a personality every product claims (simple, modern, professional), a world of fewer than three things, a world made of parts of the app ("streak counters") instead of real things, a world that names no colour ("Bike frames, repair tools, customer delivery notes"), because primary is taken from one of its things, a People line that names two places of use ("on phone or desktop"), because the page's navigation follows from where the product is used, a name that describes, is more than one word or comes from an example in the instructions, and lines copied from the tool's own examples, which are all Kiln's, a pottery studio.
- **Changing a theme:** the model sends only what changes, and `null` removes a value. Everything else keeps its saved value.
- **Typefaces come from your computer.** The tool downloads nothing, so a font list names typefaces that ship with macOS, Windows or Linux. When a mockup is shown, the tool checks whether the first typeface in each list is installed, and tells the model if it isn't.
- **Readable colours:** the tool tells the model when text has less than 4.5:1 contrast with its background, when `primary` has less than 4.5:1 with the page (links are written in it), and when it set a surface such as `muted`, `card` or `sidebar` to a colour its text can't be read on. Each report says which way to move the colour and the nearest shade of it that passes ("so make primary darker: #8e6b10 is the nearest shade of it that passes"), because the model can't work a contrast out: told only "darker", the 9B model saved a yellow four times, a little darker each time, before it passed. Each report also shows a contrast that falls just short to two decimals, so 4.46 is never reported as 4.5. It also works out the secondary text that is mixed from `foreground` and `background`, and when a grey `foreground` leaves it under 4.5:1 on a muted surface, it says so and to make `foreground` darker. A dark page saved as `colours`, the palette of light mode, is answered with the same colours written out as `"mode": "dark"` and `"dark"`, because badges and other status colours are worked out for a light page and can't be read on it. The tool reports and the model fixes: it never changes a colour the model chose.
- **A logo you can see:** the model can't see what it draws, so the tool measures the logo and says so in words: a shape drawn in `primary-foreground` or `background` with no filled shape before it, a shape hidden under one of its own colour, a detail that reaches outside the filled shape under it, a mark that sits off-centre or small on its 32 by 32 grid, and one that runs off the grid. The reply says which shapes and how to fix them. For a mark that is off-centre or off the grid it gives the exact move ("subtract 1 from every x and 4 from every y"), because a model that can't see will otherwise guess for several tries, and it offers the way out: name a part in place of the shape. A shape with a made-up name, such as `disc` or `gear`, is answered with that name, the four real shapes and the parts by name.
- **Logo parts by name:** a small model can't work out the points of a path, so the tool holds 29 parts it draws itself (`mockup/logo-parts.mjs`): line parts such as `check`, `wheel`, `spanner`, `receipt` and `clock`, and filled parts such as `arch`, `leaf`, `house`, `flame` and `bell`. The model writes `{"shape": "wheel"}` and the tool saves it as a centred path. A part takes `size` (its width on the 32 by 32 grid, 8 to 28) and `colour`, so it can sit on a disc or a tile. Which part, and whether it stands alone or on a disc, stays the model's choice, made from its brand lines. A logo copied from the skill's example is reported as a copy. Two parts in one logo are reported, because every part is drawn centred and they would lie on top of each other. A tile or disc written after the part, in the part's colour, is reported too, because it is drawn over the part and hides it. So is a part given another shape's numbers, such as `cx`, `cy` and `r`: a part takes `size` and `colour` only.
- **A colour from the brand's world:** when the brand's world line names a colour, such as "bike frames in primer blue", and `primary` is another hue, the reply names both ("primary #256a57 is teal, but brand.world names blue") and asks for a blue, or for the world line to say which of its things is teal. The skill's list of hues by field is for a world with no colour in it.
- **A look from the brand's personality:** the skill, the command and the `look` and `radius` fields of `save_theme` pick the preset and the corners by the brand's personality line: `classic` for careful and official, `friendly` for warm and personal, `technical` for exact and efficient, `editorial` for calm and thoughtful, `bold` for loud and young.
- **A body you can read:** a typeface the skill marks for headings only, such as American Typewriter or Didot, is reported when it is set as `fonts.body`, with where it belongs.
- **Not the skill's example:** a small model copies the example it is shown. A theme with the colours of Kiln, the example theme on the skill's page, is saved, and the reply says whose colours they are and to take the hue from the product's own World line. The same goes for Kiln's pair of typefaces when they come with its colours.
- **Not like your other products:** when a theme is saved, the tool compares it with the themes of the other projects in the mockups folder. If it shares two of three things with one of them (the heading typeface, the hue of `primary`, or the look with its radius), the reply names what is shared and with which project, and asks for a choice from this product's own brand lines. Two projects whose brand has the same name are left alone.
- **Not the defaults:** a theme whose heading typeface is Inter or the system font, or whose primary is the default blue, is saved, and the reply asks the model for a typeface with character and a hue that comes from the product.
- **Nothing forgotten:** the tool's reply names what the theme still lacks (brand lines, colours, typefaces or a logo) and the project to show mockups in, so the model's next call is spelled out.
- **Dark mode:** without `dark` colours, the tool makes a dark version from `primary`. The viewer's Mode control shows a mockup as designed, or in light or dark mode.
- **Forgiving, and safe to draw:** a value that can't be used is left out and reported, and the rest is saved. A logo shape given another shape's numbers, such as a `rect` with `cx`, `cy` and `r`, is answered with the numbers it lacks and the shape they make. Colours must be hex, font lists plain typeface names, and logo shapes numbers and SVG path commands, so a theme can't carry CSS or markup of its own into the viewer.
- The viewer's Colour menu still shows any mockup in a preset colour, and the Look menu in another look.

### Design skill

How well the model designs depends on what it knows, so the plugin has a `design` skill (`claude-code/plugin/skills/design/`). `/loco:mockup` and `/loco:theme` tell the model to use it, and the model can also load it by itself when you ask about a project's look. The skill file is enough on its own, because a small model follows one page better than eight. It starts from the product, not from the look: the model first writes the brand in seven lines (product, people, promise, personality, world, name, signature) and shows them to you. The World line is three real things found where the product is used, such as a rubber stamp, ruled ledger paper and a brass paperclip. The heading typeface is the lettering on those things and the brand colour is the colour of one of them, which is what stops two products from sharing a typeface and a hue. Every later choice has to follow from one of those lines: the logo (three ideas from what the product handles, what it does for its people and its name, with the clichés crossed out, then one line saying what the mark shows, which it builds from parts the tool draws by name, because it can't see what it draws), the typefaces (16 font lists by character and by where that lettering is seen, whose first typeface ships with macOS), the colours (a hue named after a thing on the World line, and a `primary` deep enough to read as a link), then corners and a look, each with the kind of product it suits. It ends with one whole theme to save and what to do with each thing the tool reports. Seven references go deeper:

| Reference | What it teaches |
| --- | --- |
| `themes.md` | Every field of `save_theme`, and how to create, change and fix a theme |
| `typography.md` | Font lists by character that work without downloads, the typefaces that ship with macOS and Windows, and pairings |
| `colour.md` | A palette from one brand colour, for light and dark mode, with contrast rules |
| `brand.md` | How to get the seven brand lines from a product, how to name it, what each kind of personality means for typeface, colour, corners and logo, and what the brand means for the page itself |
| `logos.md` | The kinds of logo and when each suits, six steps from the brand's idea to a mark, seven tests, and the clichés to avoid |
| `marks.md` | The shapes, rules for drawing on the grid, and fourteen marks drawn out, grouped by where the idea came from |
| `directions.md` | Four finished brands for four products, each with its brand lines and the theme that follows from them |

A test saves every theme and logo written in the skill with the real tool, so the examples can't drift from what the tool accepts. A second test shows every component in each whole theme of the skill, in light and dark mode, and fails if the accessibility check finds a problem. `SOURCES.md` in the same folder lists where the rules come from: for brand, Marty Neumeier's onliness statement, Aaker's dimensions of brand personality and Nielsen Norman Group on tone of voice; for logos, Paul Rand, Michael Bierut, Sagi Haviv and the icon grids of Lucide and Material Design; and shadcn/ui's theming docs, WCAG 2.2, Modern Font Stacks, Radix Colors, and Apple's and Microsoft's design guidelines. The rules are written in loco's own words.

Claude Code loads the skill with the plugin, and gets a `Read` permission rule for the skill folder so the model can read the references without asking. It can't write there. Pi gets it with `--skill`, and its path guard lets the `read` tool into the folder.

### Design rules

A local model knows the components but not how to compose them, so the tool teaches it in two places.

The tool description gives the rules in terms of the components, with one example that follows them. It is only the frame of a page, an AppShell and a PageHeader with no sections, and there are no whole-page recipes, because a small model copies a page part for part: with an invoicing page as the example, every page in 16 runs was a sidebar, a row of Stat and a Card with a Table, whatever the product. With no page example at all it built the nav out of made-up `NavItem` elements and wrote a Table as a list of objects, so the frame stays. It is the only example: when a form was shown as a second, larger example, the model copied the form's Card and Grid as the page. Instead of a whole page, the description says which component each kind of section takes, by what the section holds, and gives a small snippet of that component to copy with the product's own content: things to tick off are a List with tick boxes, things that move through stages are a Board, what happens when is a Timeline, days are a Calendar, people or messages are a List with initials, things with the same facts are a Table, things chosen by looking are a Grid of Cards, numbers to watch are a Grid of Stat, one number over time is a Chart, and one goal with an end is a Progress. The model is told to put what the product's people come to do first and to name sections after the product's own things, so the product decides the structure:

| Rule | What it tells the model |
|---|---|
| Structure | PageHeader first, each section in its own titled Card, what matters most first |
| Navigation | `AppShell` puts the nav in a sidebar, a top bar or phone tabs along the bottom. The model chooses from who uses the product: a desk tool with many sections, a product people browse, or a phone app |
| Hierarchy | Three sizes of text only: page title, Card titles, body. Supporting detail in muted text |
| Even | The items in a Grid are a multiple of its columns, and built the same way |
| Width | Fields are paired in a 2-column Grid, never stretched across the page. A short form is one narrow, centred Card. A Table of more than 3 columns gets the full width |
| Emphasis | One primary button per screen, the rest secondary, danger only for deleting |
| Numbers | Key numbers are Stat, not text in a Card. A Stat's `trend` is the colour of its change: up for good news, down for bad |
| Content | Specific, realistic sample data, 5 to 8 table rows, button labels that say what happens |

After each mockup the tool checks the spec against those rules and adds what it finds to its answer, such as `the Grid starting with "Users" has 4 items in 3 columns, which leaves a gap in its last row; set columns to 2 or 4`. It reports at most 6 problems, and asks the model to fix them once with `change_mockup`. It checks for:

- a Grid whose last row is part empty
- more than one primary button, and buttons stacked in a column
- an Input or Select stretched across the page
- a Table of more than 3 columns inside a Grid of 2 or more columns, which cuts its last columns off
- a Table of more than 3 columns on a phone page (`navigation` tabs), which scrolls sideways
- a number shown as plain text in a Card
- a box in a box: Stats inside a Card, a Board inside a Card, or a Card inside a Card. The report names the Cards by id and gives the change that fixes it: `unwrap` for a Card around a Board or around a Grid of Stats, the swap of the Card for a Grid when all it holds is Stats, a move for a Card inside a Card, or, when the outer Card is the whole page, the swap of that Card for a Stack
- a page whose navigation is a sidebar or a top bar in a project whose brand says, on its People line, that the product is used on a phone, with the change that sets `tabs`. Both pages of one round had copied `"navigation": "top"` from the page example, and one of them was a phone app
- a page with a PageHeader and no AppShell around it, where the app's name, logo and nav don't show, with the one change that makes an AppShell the root and keeps what the page holds
- a Card, Stack or Grid with nothing to show in it, which is an empty box on the page (a narrow Card with only a title and a description is an empty state, and is fine)
- a List of one or two rows, or a Timeline of one or two moments, which reads as a stub
- a Chart whose labels and values don't line up
- a title written beside the props of a List, Timeline or other part that takes none, inside a Card with no title, with the change that gives the Card that title
- two or more Stats stacked in a column, each as wide as the page, with the Grid to put them in
- an app name that is a description with Flow, Hub, Pro, App or -ify on the end, such as `InvoiceFlow`, or that is the name in one of the instructions' examples, such as `Ledger`
- a Table with only 1 or 2 rows
- three or more Tables with the same columns, which show one kind of list several times
- two Stat that show the same value, which say one thing twice
- an `active` item that is not one of the nav items, which leaves no item marked as the current page
- elements put inside a component that can't hold any, such as a PageHeader or a Button, which are not shown
- a Table column that says the same thing in every row, which tells no row from another
- a Logo inside an AppShell, which already shows the mark and the name beside its nav
- a level 1 Heading used as the page title, and a page in an app frame with no PageHeader
- filler data, such as "John Doe", "Item 1" or lorem ipsum

A slip in the spec is answered the same way, in words the model can act on. A component it made up, such as `StatsGrid`, is shown as a plain column, and the answer names the nearest real one (`Grid`) and lists the real ones once, as general parts with none named after a product's own things. A made-up part that holds others, such as `StatGroup` or `Row`, is answered with Grid or Stack. JSON that breaks because an element was never closed is shown up to the break, and the answer names that slip and how an element ends. Its first line then says that only the first part is shown and that the mockup is not done. An extra `}` after an element is ignored, and the answer counts them and says that the children list stayed open, so what follows is still inside it. Children written as one element in place of a list are shown, and the answer says how a list is written. Children written inside `props` are shown too, and the answer says to close `props` first. A spec or a theme sent again with nothing changed is answered with "Nothing changed", so a model that is repeating itself is told so. Quotes that start to carry extra backslashes partway through the spec are counted, and the answer says where they start and to write every quote as the first ones are written. A prop a component doesn't have, such as an Alert's `description`, is named once per component along with the props it does take. An AppShell with no `appName` or `nav` is not shown, and the answer says how its props are written and that it draws the name and the nav itself. Nav items written as objects, such as `{"label": "Jobs", "active": true}`, are read by their label, and the answer says how `nav` and `active` are written. A slip inside one item of a List, Timeline, Calendar, Board or Chart is named by its place, such as `the List was left out, because items[2].title is missing; give it one`. An optional value an item can't take, such as a made-up `state` for a day, is left out and the rest is shown, and numbers written as text are read as numbers. A made-up name for a part the tool has is pointed to it: `WeekBar` and `DayBox` to Calendar, `Kanban` to Board, `TaskList` to List. Children written inside props as one quoted string are read as the elements they spell and moved out, with how to write them. A PageHeader `action` written as a Button element is read as its label. When most of the quotes after the place a spec broke carry backslashes, that is named as the cause, not an element left open.

These checks read the spec, so they need no browser. The viewer does its part too: a field shows the `value` it was given, an Avatar shows the initials of its `name`, and a button in a full-width Card keeps its own width.

### Checking its own work

After saving a mockup, the tool opens it in a headless Chrome, Chromium, Brave or Edge, if one is installed, and adds three things to its answer:

- Layout problems in words, measured at desktop (1280 px) and phone (390 px) width, such as `phone width: the part showing "Outstanding" is squeezed into 58px and its content spills out by 43px`.
- Accessibility problems against WCAG 2.2 AA, found by [axe-core](https://github.com/dequelabs/axe-core) running in that page, such as `"Paid" and 2 more like it has a contrast of 3.9:1 (#766d64 on #e8e1d8) and needs 4.5:1`. It reports at most 8, and says so when it finds none. Colours are the model's to fix with `save_theme`, and everything else with `change_mockup`. What the model can't set is the tool's to get right: a Table's scroll area can be reached and scrolled with the keyboard, so a table too wide for a phone page is not reported as a keyboard problem (it is reported as a design problem, above). The check sees the page at its full height, so a phone page's tab bar, which stays at the bottom of the screen, covers nothing: before, a tick box half under it was reported as a touch target that is too small. axe-core is built into the tool (MPL-2.0), so nothing is downloaded, and it runs with stylesheet preloading off, so it makes no requests of its own.
- The path of a screenshot, `~/.loco/mockups/<project>/<name>.png`, at desktop width. The model reads it with its own read tool, and the tool tells it to improve the mockup once if it looks wrong, and that the mockup is done if it looks right, so it gives you the links instead of building the other pages in the nav. This needs a model that takes images, and LM Studio 0.4.20 rejects an image in a tool result, so use the version listed under Requirements or newer.

The browser runs with a throwaway profile that is deleted afterwards, with every host name except 127.0.0.1 made unresolvable, and it only ever opens the tool's own viewer. Without a browser the tool skips all three and says nothing about them. A check takes about 3 seconds.

### Briefs

`/loco:brief` writes a brief with the `save_brief` tool: what a product is for, with nothing about how it looks. For an existing app, the model reads its code, routes, data models and fixtures. It describes the jobs people do and the data the app holds, with real sample values, and lists the current screens, navigation and layout under "Left out on purpose" without describing them. For a new idea, it asks you up to 5 questions first, one of them how the product should feel.

The tool saves `~/.loco/mockups/<name>/brief.md`, in the folder the product's mockups will go in, with these sections: purpose, people, jobs, data (all required), then rules, states, constraints, feel, links and references, left out on purpose and open questions. Feel holds how the product should feel in your own words, such as three adjectives and a product it should feel like; the model that designs picks the [look](#looks) from it. Links are copied whole into links and references. It rejects interface words (page, screen, sidebar, modal, dialog, popup, tab, button, dropdown, dashboard, navbar, toolbar, layout, widget, wizard, click) in everything except constraints, feel, links and the left-out list (words inside a URL don't count), and sends them back to the model as problems to fix. That keeps the brief about the product, not the old design.

To change a brief, run `/loco:brief` with the change and the product's name, even a loose one such as "the billing app": the tool tells the model which briefs exist when the session starts, and the model reads the brief before saving the whole updated version.

Then start a **new session** and run `/loco:mockup ~/.loco/mockups/<name>/brief.md` (the tool gives the exact command), so the model that designs never saw the old app. Its mockups go in the same folder as the brief:

```
~/.loco/mockups/
  invoicing-app/
    brief.md
    page-invoices.json
    component-invoice-row.json
```

Older versions saved mockups in a `mockups/` folder inside each project. Those don't show in the viewer; move a project's folder into `~/.loco/mockups/` to see it again.

Claude Code sessions get `--add-dir ~/.loco/mockups`, and Pi's path guard lets the `read` tool into that folder, so the model can read an earlier mockup or the project's theme without asking. Writing there with other tools still asks.

Claude Code asks before the first call of each tool, like any MCP tool. The four tool descriptions (`show_mockup`, `change_mockup`, `save_theme` and `save_brief`) add about 5,000 tokens to every request, about 1,300 of them the design rules, examples and snippets. They leave out the props and advice a static mockup can't use, such as validation checks and state binding.

The tool is built to stay on your machine:

- It makes no network requests, and the headless browser it starts for the layout check can't resolve any host but 127.0.0.1. The server and the viewer are built into tree-shaken bundles in `mockup/dist/`, so library code the tool never uses isn't shipped, such as json-render's optional evaluator that calls Vercel's AI Gateway. A test fails if the bundle holds any URL beyond a short list of inert ones (schema IDs, XML namespaces, links in error messages). The viewer listens on 127.0.0.1 only and refuses requests addressed to any other host name, so a web page can't read your mockups through DNS rebinding.
- The viewer's Content Security Policy lets the page load only its own files, and only the viewer itself can frame it (for the width preview). An image or link URL in a spec can't fetch anything from the internet, and clicking a link to another site does nothing.
- It writes only `.json` files, `.png` screenshots and `brief.md` inside project folders in `~/.loco/mockups/`, with names reduced to `a-z`, `0-9` and `-`. If that folder or a project folder is a symlink it refuses to write, and the viewer neither lists nor serves anything through a symlink, and it replaces a symlinked file rather than writing through it to the file the link points to.
- Using it installs nothing. The built bundles in `mockup/dist/` are committed, so `loco install` and `loco update` download no npm packages and run no build, and the tool needs only Node.js. If `node` isn't on your PATH, `run-claude` starts the session without the tool and says so. A test fails if the committed bundles don't match a fresh build of their source, and the build is reproducible.
- The packages are only needed to change the tool, and they are pinned in `mockup/pnpm-lock.yaml`. `mockup/pnpm-workspace.yaml` makes pnpm refuse versions published less than 7 days ago, since most malicious releases are caught within days; a package whose publishing became less trusted than in earlier versions (for example, losing its provenance); subdependencies fetched from git or tarball URLs; and packages that want to run build scripts. It also leaves out `fsevents`, which only file watching needs.
- It keeps the package count small: 121 packages, all pinned. Direct dependencies are pinned to exact versions, and the MCP server speaks the protocol itself in about 80 lines of Node.js instead of using the MCP SDK, which would add 90 packages for HTTP and OAuth features the tool doesn't use. Every package has a verified npm registry signature. Three build tools ship native binaries; two have build provenance, and `lightningcss`, which Tailwind and Vite need, has never published any. It runs only when you rebuild the bundles while changing the tool, never on a machine that just uses it.

Claude Code starts the tool as an MCP server over stdin and stdout (`mockup/dist/mcp.mjs`, built from `mockup/mcp.mjs`). It exits when Claude Code closes the connection, so the viewer doesn't outlive the session. Pi has no MCP support, so `run-pi` loads the three tools as an extension (`pi/mockup.ts`), the three commands as prompt templates from `claude-code/plugin/commands/`, and the design skill from `claude-code/plugin/skills/`. Both harnesses use the bundled `mockup/studio.mjs` and `mockup/brief.mjs`. To change the tool you need pnpm 10.26 or later, since older versions ignore the settings above. Run `pnpm install` in `mockup/`, make the change, then run `pnpm --dir mockup test`: it rebuilds the bundles and tests them. Commit `mockup/dist/` with the change.

To audit the packages again, run these in `mockup/`: `pnpm audit` (known vulnerabilities), `npm audit signatures` (registry signatures and provenance) and `pnpm install --frozen-lockfile` (checks the lockfile against the settings above). To update a package, change its exact version in `mockup/package.json` to one that is at least 7 days old, run `pnpm install` there, then `pnpm --dir mockup test`.

### Sample run

To judge a change to the tool, its rules or its components, run the same prompts before and after the change and compare the two results:

```sh
node mockup/sample.mjs
```

It runs 8 fixed prompts through `/loco:mockup`, each in a `loco mockup=on` session, one after another: a dashboard, a list, a detail page, settings, a sign-in page, a phone home screen, a pricing page and a short product spec that needs several pages. Each prompt ends with "Don't ask me anything first; choose the look yourself.", because nobody is there to answer the model's questions. The model may use the design skill and `save_theme`, as in a normal session. It then writes a sheet, `index.html`, and prints its path. The sheet shows a screenshot of every mockup with the design, layout and accessibility problems the tool still found in it, and these counts for each prompt and for the whole run: mockups, calls to `show_mockup`, calls that showed nothing, calls that needed repairs, problems left and seconds.

| Setting | What it does |
| --- | --- |
| `only=dashboard,pricing` | Runs only those samples |
| `out=<folder>` | Puts the run in that folder. The default is `~/.loco/samples/<date and time>` |
| `samples=<file.json>` | Runs your own prompts: a JSON list of `{"name": "...", "prompt": "..."}` |
| anything else | Is passed to `loco`, such as `model=` and `thinking=` |

A run's folder holds the sheet, `summary.json` with the same counts, the transcript of each prompt (`<name>.jsonl`) and the mockups (`home/mockups/`). The run uses that folder as loco's home and an empty Claude Code config folder, so your own mockups, settings and `CLAUDE.md` play no part, and runs on two machines can be compared. With the default folder it first moves an old `~/.config/loco` to `~/.loco`, as every `loco` command does, so the run doesn't create `~/.loco` ahead of that move.

It reads Claude Code's transcript, so it doesn't work with `harness=pi`. The screenshots need a Chrome-family browser. A prompt that takes more than 30 minutes is stopped and marked "did not finish". The sheet is rewritten after each prompt, so you can open it while the run is still going.

## Backends, models and speed tuning

```sh
loco backend=lmstudio|omlx|llama model=<model-id> fast-model=<small-model-id> context=131072 harness=claude|pi thinking=off|low|high|xhigh mockup=on
```

Every setting is optional and they can come in any order; press Tab to see them, and Tab after `model=` to list models from the active backend.

- `backend=` selects the local inference server:
  - `lmstudio` (default): LM Studio on `http://localhost:1234` (override with `LOCO_LM_STUDIO_URL`).
  - `omlx`: [oMLX](https://omlx.ai) on `http://localhost:8000` (override with `LOCO_OMLX_URL` / `LOCO_OMLX_API_KEY`). Starts `omlx start` automatically if needed.
  - `llama`: `llama-server` (`llama.cpp`) on `http://localhost:8080` (override with `LOCO_LLAMA_URL` / `LOCO_LLAMA_API_KEY`).
  - To change the default backend permanently, write `omlx`, `llama` or `lmstudio` to `~/.loco/backend` (or export `LOCO_BACKEND`).
- `model=` picks (or loads, on LM Studio) that model. Without it, `loco` uses the single available/loaded model, or opens [fzf](https://github.com/junegunn/fzf) if there are several.
- `fast-model=` (Claude Code only, or `LOCO_FAST_MODEL`) routes `ANTHROPIC_DEFAULT_HAIKU_MODEL` and `CLAUDE_CODE_SUBAGENT_MODEL` to a smaller fast model (useful when `oMLX` keeps a 4B–9B model loaded beside 35B).
- `context=` sets the context length in tokens (default `131072`, e.g. `context=65536`).
- `harness=` is `claude` (Claude Code, the default) or `pi`.
- `thinking=` sets thinking for both the model and the harness (default `low`).
- `mockup=on` adds the [mockup](#mockups) tools, commands and design skill to the session. Without it, the session has none of them.

Anything else is passed to the harness, for example `loco backend=omlx harness=pi thinking=off -p "hello"`.

### Fastest setup on Apple Silicon (e.g., 48 GB M4 MacBook Pro)

1. **Use `oMLX` + `Splash` + `DFlash2` (2×–5× decode + 1–3s cached TTFT + smooth 2-session concurrency):**

   ```sh
   loco setup omlx --default
   ```

   This single command:
   - Installs `omlx` (`jundot/omlx`) and `incoai/tap/splash` via Homebrew.
   - Reuses an existing local MLX `Qwen4-35B-A3B` folder automatically if one is already in `~/.lmstudio/models` or `~/.omlx/models` (or pass `--model /path/to/your/mlx-model`), avoiding a ~25 GB re-download. Otherwise downloads `mlx-community/Qwen4-35B-A3B-4bit` into `~/.omlx/models`.
   - Downloads the tiny DFlash2 drafter (`RadixArk/Qwen4-35B-A3B-Dflash2`) into `~/.omlx/drafts` (using `hf`, `huggingface-cli`, or `uvx`).
   - Merges `~/.omlx/settings.json` (`model_dir`, `port`, and `paged_ssd_cache_dir`) without overwriting your existing settings.
   - Merges `~/.omlx/model_settings.json` with `external_engine: "splash"`, `qwen4_ple_ssd_offload: true` (offloads Qwen4's ~20B N-gram table to SSD, freeing ~11–18 GB on a 48 GB Mac), `dflash_enabled: true`, `dflash_draft_model`, and `max_context_window: 131072`.
   - Sets `omlx` as your default `loco` backend (`--default` writes `omlx` to `~/.loco/backend`) and starts/restarts `omlx`.

   Pass `--dry-run` to preview every step first, `--skip-download` to update configs without downloading, or `--no-splash` to use oMLX's in-process MLX engine. Then just run:

   ```sh
   loco
   ```

2. **Alternative: direct `llama-server` (`llama.cpp`) with native MTP:**

   ```sh
   loco llama unsloth/Qwen4-35B-A3B-GGUF:UD-IQ4_XS
   loco backend=llama
   ```

   `loco llama` (`libexec/start-llama`) starts `llama-server` on port `8080` with `-ngl 99`, `-np 1`, `-fa on`, `-ctk q8_0 -ctv q8_0`, `-b 2048 -ub 2048`, `--jinja`, `--spec-type draft-mtp --spec-draft-n-max 2` (or `--draft-model <path>` for `draft-dflash2`), and `--slot-save-path ~/.loco/llama-cache`.

3. **If staying on LM Studio:**
   - Upgrade to **LM Studio 0.4.32+** (0.4.31 fixes Qwen4 tool use on Mac MLX and model-defined reasoning settings; 0.4.32 adds per-model oMLX RAM prompt-cache limits and automatic Flash Attention).
   - Check **Settings → Runtime → Experimental backends** in LM Studio to enable the built-in **oMLX** or **Splash (Metal)** runtimes directly inside LM Studio.
   - Use an **MLX 4-bit** quant of `Qwen4-35B-A3B` rather than GGUF or 6-bit/8-bit.
   - In LM Studio's per-model load preset, enable **Flash Attention** and **KV Cache Quantization (`Q8_0`)** for GGUF models (leave MLX KV cache unquantized on Qwen4 so continuous batching stays enabled; `libexec/load-model` automatically requests `parallel: 1`, `physical_batch_size: 2048`, `context_checkpoints: 128`, `lazy_mode: "auto"`, and Draft MTP with `max_tokens: 2`).
   - If using `fast-model=` on LM Studio (e.g. `Qwen3.5-9B` or `Gemma 4 E4B` on ≥48 GB Macs), turn off **Auto-Evict** (`Only Keep Last JIT Loaded Model`) in LM Studio Developer → Server Settings so the companion model doesn't evict the primary model; `loco` preloads `fast-model=` with `--parallel 2`.

4. **Raise macOS GPU wired memory limit (if hitting memory pressure on 48 GB):**

   macOS caps Metal wired memory at ~67–75% of RAM (~32–36 GB on 48 GB). Inspect or raise it safely (leaving 8 GB for macOS; resets on reboot):

   ```sh
   loco tune --status
   loco tune
   ```

Or run the helpers by hand:

```sh
libexec/load-model <model-id> --context-length 131072
libexec/run-claude --backend lmstudio --model <model-id>
libexec/run-pi --backend lmstudio --model <model-id>
```

Pi's context length and thinking levels stay as configured for Qwen, so they may not suit every model.

## Changing the context length

The default is `131072`. Pass `context=65536` for any session where you want a smaller window, or change the default in all three places:

- `libexec/load-model` (and `libexec/start-llama`)
- `claude-code/settings.json` (`CLAUDE_CODE_MAX_CONTEXT_TOKENS`)
- `pi/models.json` (`contextWindow`)

On LM Studio, Claude Code uses the context length LM Studio reports for the loaded model (`lms ps`), or the `context=` you pass, falling back to `~/.loco/claude-code/settings.json`. Pi always uses `contextWindow`.

## LM Studio authentication

If "Require Authentication" is on, replace the `lmstudio` placeholder token in `~/.loco/claude-code/settings.json` and in your local copy of Pi's `models.json`. Don't commit a real token.

## Testing

```sh
tests/test.sh
```

This needs `zsh`, `claude`, `pi`, `jq`, `python3`, `pnpm` and a free port 1234. It checks the requests both tools send to a stand-in server. It does not run the model. The Claude Code settings have been run against `qwen/qwen3.5-9b` on LM Studio 0.4.20, but not against `qwen/qwen4-35b-a3b` yet.
