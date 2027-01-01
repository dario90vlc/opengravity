# Changelog

All notable changes to Opengravity are documented here.

## [0.4.1] — 2027-01-01

Patch release on the 0.4 line (Electron 44.13.4 / Chromium 152). It supersedes
0.4.0 and includes every 0.4.0 change listed below; the shell and agent loop
are otherwise unchanged.

### Fixed

- The Replace field of the search panel showed an empty icon:
  `data-icon="edit"` had no glyph in `renderer/icons.js`. The `edit` icon is
  added, and `test/icons.test.mjs` now fails if any `data-icon` in
  `index.html`, any literal `Icon('…')` in `renderer/*.js` or any inline SVG
  path is missing or malformed (the previous test only walked `ICON_NAMES`, so
  the missing glyph passed in green).
- Release docs: `docs/estado.md` quotes the real `verify:release` output (242
  files in the asar) and the real test count (751 pass, 1 skip);
  `docs/release-0.4.0.md` no longer lists artifacts that are not in `release/`
  and is marked as superseded by 0.4.1.

### Changed

- `engines.node` is `>=22.12` (README included) to match Electron 44's tooling
  (`@electron/get`).
- README wording (EN/ES) for notebook execution: one process per execution (the
  chosen cells), not a shared process per notebook.
- Artifacts: `Opengravity-Setup-0.4.1.exe` (NSIS), `Opengravity-0.4.1.exe`
  (portable), blockmap, `latest.yml` and `SHA256SUMS.txt`; the 0.4.0 release
  stays published as historical.

### Included from the 0.4 line (detailed in 0.4.0)

- **Shell aligned with Antigravity 2.43.1**: 46 px header, compact application
  menu (logo trigger, File and Zoom submenus, version and update check),
  Maximize panel button, environment pill in the composer (Local copy / New
  Worktree), Local permissions popover, sectioned Settings with sidebar search,
  grouped Customize sidebar, conversation menu (Open, Rename, copy ID, Export
  Markdown, Delete), side-panel new-tab cards, Plugins naming and the extra
  shortcuts (`Ctrl+B`, `Ctrl+Shift+B`, `Ctrl+J`, `Ctrl+,`, `Ctrl+Alt+,`,
  `Ctrl+/`, `Ctrl+;`, `Ctrl+T`, `Ctrl+W`, `Ctrl+L`, `Ctrl+F`, `Ctrl+D`).
- **Permissions**: `VETTED` / `AUTO` / `NONE` presets (UI names as aliases;
  unknown values fail closed to `VETTED`), risk-based Automatic preset,
  workspace-scoped tool permissions (`prefs.workspacePermissions`, key resolved
  with `realpath`) editable from Settings › Permissions › Tool Permissions with
  the effective permission shown, `tools:set-permission` IPC with scope
  validation, `swarm` create/battle and `edit_notebook(execute)` gated as
  commands, undo snapshot before notebook writes.
- **Settings › Environments**: user environment variables for `run_command`,
  network rules shortcut, New Project / SSH Host, WSL distro list and
  **Conectar** probe; Settings › Application: saved SSH hosts.
- **Agent tools**: `update_steps`, `update_focus`, `skill_search`,
  `task_boundary`, `workspace_api` (`info`, `changed_files`, `outline`),
  `render_ui`, `swarm` (Swarm and Battle Mode with worktrees, judge and
  cleanup, behind a cost-warned flag) and `edit_notebook(execute)` running the
  selected cells in one process per run (Python, JavaScript, Bash) in the
  notebook folder, with outputs, `execution_count`, approval dialog showing the
  cells and hooks/monitor integration.
- **Hooks**: `PreToolUse` (blocking), `PostToolUse`, `Stop` read from
  `.opengravity/hooks.json` or `.claude/settings.json` (project and user).
- **Teamwork**: templates (`revision-paralela`, `implementar-y-verificar`,
  `investigar`), per-role models and built-in templates editable from Settings
  › Plugins › Teamwork (create, reset, delete, sanitized).
- **MCP Apps**, fork conversation (`sessions:fork`), sidebar counters and the
  collapsible Inactive section.
- **Electron 44.13.4** (Chromium 152) replaces Electron 33; icon path fixes
  (`Z|M` → `Z M` in `terminal` and `addProject`) with the icon test covering
  every icon, `data-icon`, literal `Icon(...)` and inline SVG path.

### Known limitations

- WSL execution requires nested virtualization enabled on the machine (distro
  listing and error reporting work without it).
- SSH remote needs a real host and keys to validate end to end.
- Updates from 0.3.1/0.4.0 via `electron-updater` follow `latest.yml`; the
  portable build does not self-update.
- No Authenticode signature: verify SHA-256 hashes from `SHA256SUMS.txt`.

## [0.4.0] — 2027-01-01

### Added

- Shell aligned with Antigravity 2.43.1: 46 px header, compact application menu
  (logo trigger, File and Zoom submenus, version and update check) and a
  **Maximize panel** button that appears while a side panel is open.
- Composer measured against 2.43.1: the branch pill becomes the **environment**
  pill (Local copy / New Worktree, with the Git note) and the permissions pill
  opens **Local permissions** with three described options (Request review /
  Automatic / Turbo, with the From settings tag).
- Settings: sidebar search box, grouped navigation (Preferences / Agent /
  System) and a **Permissions** section with the per-tool and network subviews.
- Conversation menu gains Open, Rename, Copy name, Copy conversation ID,
  Export as Markdown and Delete; **Customize sidebar** now groups by project or
  none and sorts by last update or oldest first.
- Keyboard shortcuts aligned with 2.43.1 where they do real work: `Ctrl+B`
  (sidebar), `Ctrl+Shift+B` (side panel), `Ctrl+J` (terminal), `Ctrl+,`
  (settings), `Ctrl+Alt+,` (settings search), `Ctrl+/` (model selector) and
  `Ctrl+;` (project selector); the Shortcuts page lists them by section.
- Side panel new-tab: search reads “Search or enter a URL” and the cards are
  Open File / Terminal / Browser / Plugins; **More actions** opens Plugins, and
  the sidebar entry is Plugins (Complementos in Spanish) as in 2.43.1.
 - **Automatic** permission preset now decides by risk: routine commands and
   in-workspace writes run without asking, destructive commands, paths outside
   the workspace and MCP tools ask for review (Turbo unchanged).
- Permission gate accepts the 2.43 preset names (`VETTED`/`AUTO`/`NONE`, with
  the UI names as aliases) and **workspace-scoped tool permissions**
  (`prefs.workspacePermissions[workspace][tool]`, precedence workspace > global
  per-tool > preset; a global deny cannot be lifted from a workspace). Unknown
  preset values fail closed (`VETTED`) instead of degrading to Turbo;
   `swarm` create/battle and `edit_notebook(execute)` are gated as commands,
   and notebook runs record an undo snapshot before writing outputs.
   `normalizarWorkspace` resolves links via `realpath`.
- Settings → **Environments**: user environment variables (KEY=value per line,
  secret-looking keys dropped) passed to `run_command`, plus a shortcut to the
  network access rules. Projects “+” opens New Project / SSH Host…
- Settings → **Environments → WSL**: lists installed distros (`wsl.exe -l -q`)
  and runs `run_command` inside the chosen distro when enabled.
- Shortcuts `Ctrl+T` (new conversation), `Ctrl+W` (close tab/panel), `Ctrl+L`
  (focus input), `Ctrl+F` (search conversations) and `Ctrl+D` (cancel turn);
  the Shortcuts page lists them.
- Sidebar section counters and a collapsible **Inactive** section for
  conversations untouched for more than 7 days.
- Agent tools `update_steps` and `update_focus` (Antigravity 2.43.1): publish
  the turn checklist and current focus; the conversation shows a live task list
  above the composer.
- Agent tools `skill_search` (ranked search over project skills) and
  `task_boundary` (phase change notice).
- Lifecycle hooks: `PreToolUse` (can block), `PostToolUse` (adds notes) and
  `Stop` (notice at end of turn; a blocking Stop chains one more turn), read
  from `.opengravity/hooks.json` or `.claude/settings.json` in Claude Code
  format, both per project and per user (`~/.claude`, `~/.opengravity`).
- Agent tool `workspace_api`: `info`, `changed_files` and `outline` for the
  active workspace.
- Agent tool `render_ui`: renders agent-authored HTML as an isolated card
  (sandboxed iframe, max 50 KB) or a public https URL, in the conversation.
- MCP Apps: MCP tool results carrying `text/html` resources or a public
  `resourceUri` render as an isolated card in the thread.
- Fork conversation (conversation menu → Fork conversation, IPC
  `sessions:fork`) creates a new session with the history up to that point.
- Teamwork templates (`revision-paralela`, `implementar-y-verificar`,
  `investigar`) and per-role model resolution via the `teamwork` agent tool.
- **Settings → Plugins → Teamwork**: edit team templates (name, description
  and each role's instructions), create custom teams, reset built-in ones and
  pick the model for each role (`principal` / `rapido` / `razonamiento`).
  Template ids, roles and lengths are sanitized before use.
- **Notebook execution**: `edit_notebook` gains `execute` (one cell or all code
  cells) running the selected cells in a single process per run (Python,
  JavaScript or Bash), in the notebook's folder, waiting for completion. Outputs and
  `execution_count` are written back; the permission prompt shows the code
  cells, and the run passes through the security monitor and `run_command`
  hooks.
- **Swarm and Battle Mode** (`swarm` agent tool, behind Settings → Plugins →
  Swarm with a cost warning): orchestrator + followers, and Battle Mode that
  creates one worktree per candidate (2–4) plus a judge, with partial-failure
  cleanup.
- Settings → Environments → WSL **Conectar** button: probes the distro
  (`wsl.exe -d <distro> -- echo ok`), enables WSL on success and shows the real
  error on failure (output decoded as UTF-16LE, as `wsl.exe` writes it).
  Settings → Application → SSH Remote: saved hosts (Save host / Use / Remove).
- **Workspace-scoped tool permissions from Settings**: Tool Permissions shows
  two selectors per tool (global and this project) and the effective permission
  with its source. `tools:set-permission` validates the scope (`GLOBAL` /
  `WORKSPACE`), persists it and returns the three permissions; the workspace key
  is resolved with `realpath` (junctions, 8.3 names).
- Notebook executions no longer leak the temporary script folder in stored
  error tracebacks (`<temporal>` placeholder).
- `run_command` spawns `wsl.exe` with `WSL_UTF8=1`, so WSL diagnostics are
  readable on any machine and the WSL test skips/works without `WSL_UTF8`
  already exported in the environment.

### Fixed

- Two icons (`terminal`, `addProject`) carried a stray `|` between subpaths
  (`Z|M`), which made Chromium log `<path> attribute d: Expected path command`
  and dropped the second part of the glyph; `test/icons.test.mjs` now validates
  every icon path, the inline SVG paths and that every `data-icon` used by the
  interface exists. The missing `edit` icon (Replace field of the search panel)
  was added.

### Changed

- Settings sidebar is 224 px wide, the modal grows to 80vh (max 812.8 px) and
  the window title-bar overlay is 46 px tall, matching 2.43.1.
- **Electron 44.13.4** (Chromium 152, same platform family as Antigravity
  2.43.1's Electron 44.9.1) replaces Electron 33. Native modules keep working
  (`@lydell/node-pty` is N-API and was exercised live: `Write-Output` in a
  PowerShell PTY), the unpacked app and both executables build, and
  `npm run verify:installer` installs, launches, runs a terminal command and
  uninstalls cleanly.

## [0.3.1] — 2026-11-30

### Added

- Window menu bar measured against Antigravity 2.36: version and update check,
  new conversation, create project, command palette, zoom and window controls.
- Composer context pills for runtime location, project and git branch, with
  **Work in a New Worktree** (isolated copy, checkout untouched).
- One instance per profile: a second launch focuses the open window.
- Command palette on `Ctrl+Shift+P`; `Ctrl+.` opens the branch/worktree menu.

### Changed

- **Extensions** is now **Plugins** in the sidebar, matching 2.36.

### Fixed

- **Sessions persist again.** 0.3.0 wrapped eight session-store writes in
  `enColaTienda` without defining it; the `ReferenceError`s were swallowed by
  best-effort catches, so no session was created, renamed, deleted or saved.
  A tested FIFO queue (`electron/session-queue.cjs`) now backs those writes.
- An aborted turn keeps the user message, Stop cancels subagents, and no
  `task:wake` fires after an abort.
- A provider response with `application/json` where a stream was expected now
  fails with a clear error instead of producing an empty turn.
- `memory.json` corruption is copied to `.corrupt-<date>` before starting
  empty; memory and trajectory writes are atomic.
- Context budgeting uses one formula; thinking blocks are trimmed and the last
  pass keeps `tool_call`/`tool_result` pairs together.
- The agent identifies itself as Opengravity, not another product.

### Security

- The security monitor inspects every string argument (all aliases included),
  and hooks normalize `cmd`/`CommandLine` before permissions and execution.
- CLI permission prefixes no longer match through `&&`, `||`, `|`,
  redirections, `cmd /c` or `sh -c`; `env`/`timeout`/`nice` are unwrapped.
- MCP plugins receive only their saved environment, filtered of variables that
  load code (`NODE_OPTIONS`, `PATH`, `LD_PRELOAD`…); the probe uses the saved
  plugin too.
- WebViews only attach `http(s)`/`about:blank`, guest navigation to `file://` is
  blocked, and browser permissions are denied except clipboard writes.

### Build

- `LICENSE` is included in `build.files`.
- `verify:release` compiles `src/` and compares it with `dist/`, checks `LICENSE`
  inside the asar and validates every `asarUnpack` entry.
- `npm run dist:sin-admin` packages NSIS installers without administrator
  rights, using the same static uninstaller extraction electron-builder uses on
  macOS.
- CI runs the suite on Linux as well (typecheck + tests).

## [0.3.0] — 2026-11-20

Security and reliability release: path and sandbox hardening, MCP permissions,
browser proxy with pinned connections, atomic JSONL storage, LSP/rename fixes
and a 601-test suite.

## [0.2.0] — 2026-11-19

### Added

- In-app updates from GitHub Releases (`electron-updater`).
- Manual update checks in **Settings › Application › Updates**.
- Background checks at startup and every six hours.
- Download progress, checksum verification, and restart-to-install flow.
- Portable-build detection with a link to the latest release.
- `Ctrl/Cmd+F` find-in-page for the built-in browser.
- Basic R syntax highlighting for `.r` files.
- Nord dark theme preset.
- Settings opens at the top instead of keeping the previous scroll position.
- Paste or drop images and files into the composer; attachments render as removable chips.
- Faster startup: native window first, background engine, lazy Monaco and non-blocking provider discovery.
- Nord surfaces: composer, segmented controls and editor tabs no longer keep the dark palette.
- `/btw` side questions in a floating panel, without touching the thread or tools.
- Read-only GitHub pull request list in Overview → Review, with encrypted token in Settings.
- Workflow list and run buttons in Overview → Review.
- Audio and PDF viewer in the editor pane (up to 50 MB).
- Dynamic workflows validate `workflow.json` args schemas and honor `WorkflowWaitMillis`.
- SSH remote: terminal, SFTP file browser, remote editor save and optional host fingerprint pinning.
- Remote project mirror: agent, LSP, index and git run locally; changes upload over SFTP.
- Direct remote project: SSHFS-Win mount, writable remote files, remote `run_command` and remote tests.
- Update configuration for GitHub Releases, including `latest.yml` and
  `.blockmap` artifacts.

### Changed

- The Windows release build no longer attempts to publish implicitly; releases
  are published explicitly.
- Version bumped to **0.2.0**.

### Fixed

- Workspace rule files saved with a UTF-8 BOM no longer inject U+FEFF into the
  system prompt.
- Checksum verification rejects a downloaded installer whose SHA-256 does not
  match the published `SHA256SUMS.txt`.

### Notes

- Windows builds are not code-signed. SmartScreen may show “unknown publisher”.
- Portable builds do not self-update; use the linked GitHub release.
- No telemetry is sent by the updater.

## [0.1.0] — 2026-11-18

Initial public release: multi-provider agent engine, Monaco editor, LSP,
terminal, git, MCP, project selector, bilingual UI and Windows packaging.
