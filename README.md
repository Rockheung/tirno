# tirno

[![ci](https://github.com/Rockheung/tirno/actions/workflows/ci.yml/badge.svg)](https://github.com/Rockheung/tirno/actions/workflows/ci.yml)
![node](https://img.shields.io/badge/node-%3E%3D22-brightgreen)
![license](https://img.shields.io/badge/license-ISC-lightgrey)

**A CLI that runs many browsers as named sessions.** Chrome is driven over raw CDP; Firefox and
Safari over WebDriver BiDi. There is no LLM inside: tirno looks, writes down what it saw, and hands
it back later. What to do next is up to the caller.

The goal is to let an agent journal what it learns while working through a site and reuse it on the
next attempt. How far the code has got is written down in
[Not implemented yet](#not-implemented-yet-drift).

```bash
# Download and run. No Node needed (macOS arm64 shown; other targets are on the releases page)
mkdir -p ~/.local/bin && curl -fsSL https://github.com/Rockheung/tirno/releases/latest/download/tirno-bun-darwin-arm64 -o ~/.local/bin/tirno
chmod +x ~/.local/bin/tirno       # not on PATH? export PATH="$HOME/.local/bin:$PATH"

tirno setup                                     # make sure a Chrome is available (see below)
tirno new demo https://example.com --headless   # one session
tirno snapshot                                  # the a11y tree, numbered as @refs
tirno click @7                                  # act without knowing a selector
tirno kill demo --clean
```

**Requirements**: one browser. Chrome is the default engine; Firefox and Safari are opt-in per
session with `--browser` (see [Browser engines](#browser-engines)). The binary bundles its own
runtime, so Node does not need to be installed.

**Nothing needs sudo.** The tool lives in `~/.local/bin` and a downloaded browser in
`~/.tirno/chrome/`. Moving the binary into a system path (`sudo mv ~/.local/bin/tirno /usr/local/bin/`)
is an option, not a prerequisite.

There are four release binaries: `tirno-bun-darwin-arm64`, `tirno-bun-darwin-x64`,
`tirno-bun-linux-x64`, `tirno-bun-linux-arm64`. Each release also carries a `SHA256SUMS` file to
verify them against. `tirno update` replaces the running binary with the latest release.
**Windows is not a target**: the ownership check reads `lsof` and `ps` (on Linux it reads `/proc`
directly).

<details>
<summary>From source (for contributors)</summary>

```bash
git clone https://github.com/Rockheung/tirno.git && cd tirno
npm install && npm run build && npm link
```

Requires Node 22+. tirno is not published to the npm registry.
</details>

## Browser engines

The engine is chosen when the session is created, with `tirno new <name> --browser chrome|firefox|safari`
(default `chrome`). It is stored in the session metadata, so every later command and `restart` follow
it; `tirno ls` shows it in the `ENGINE` column. A command an engine cannot run yet fails with
`code: capability_unsupported`, and the JSON error's `data.engine` says which engine refused.

| | Chrome / Chromium | Firefox | Safari |
|---|---|---|---|
| Protocol | CDP | Marionette + WebDriver BiDi (no geckodriver) | safaridriver's WebDriver BiDi, plus classic WebDriver for input |
| Platforms | macOS, Linux | macOS, Linux | macOS, Safari Technology Preview by default |
| Commands | all | `nav` `eval` `screenshot` `snapshot` `click` `fill` `type` `press` `wait-for` `pages` `new-tab` `select` `close-tab` `ls` `restart` `kill` | same as Firefox |
| `--headless` | yes | yes | no, the automation window is always shown |
| Flags after `--` | passed to Chrome | passed to Firefox | refused |
| `--port`, `--extensions`, policies | yes | not yet | not yet |
| Sessions at once | many | many | one (a safaridriver limit) |
| Binary lookup | see below | `--executable-path`, `$TIRNO_FIREFOX`, then `/Applications/Firefox.app`, `/usr/bin/firefox`, `/snap/bin/firefox` | `--executable-path`, `$TIRNO_SAFARI`, then the Safari Technology Preview `safaridriver` |
| Downloaded by `tirno setup` | yes | no, install it yourself | no, install it yourself |

### Chrome (default)

`tirno new <name>` launches Chrome or Chromium. The binary is resolved in this order; the first
match wins:

1. `--executable-path <path>` on `new` / `restart`
2. `$TIRNO_CHROME`, then `$CHROME_PATH`, then `$PUPPETEER_EXECUTABLE_PATH`
3. the path saved in `~/.tirno/config.json` by `tirno chrome set <path>` (or by `tirno setup`)
4. a search list. On macOS: Chrome for Testing downloaded by tirno (`~/.tirno/chrome/`), the
   Chrome for Testing build agent-browser keeps in `~/.agent-browser/browsers/`, Google Chrome,
   Chromium, `~/Applications/Google Chrome.app`, Playwright's Chromium cache and Puppeteer's cache.
   On Linux: tirno's download, `google-chrome`, `google-chrome-stable`, `chromium`,
   `chromium-browser`, `/snap/bin/chromium`, `/usr/lib/chromium/chromium`, then the Playwright and
   Puppeteer caches.

A path you named explicitly (flag, env var or config) that does not exist is an error, not a reason
to fall through to the next candidate.

- `tirno setup` reports the resolved browser and does nothing if it is already a test build or one
  you pointed at. Otherwise (nothing found, or the search list only found a non-test build such as
  your everyday Google Chrome or a distro Chromium) it
  downloads one into `~/.tirno/chrome/`, checks that it runs, and saves it as the configured
  Chrome. It asks before downloading (~200 MB); outside a terminal pass `--yes`. `--force` downloads
  even when a browser is already resolved.
- `tirno setup --check` only diagnoses: every candidate in search order, its status, what tirno has
  downloaded, and on Linux whether the kernel blocks Chromium's sandbox (with an AppArmor snippet or
  the `-- --no-sandbox` workaround).
- `tirno chrome` (alias of `tirno chrome show`) shows the same resolution without launching
  anything; `tirno chrome set <path>` remembers a binary; `tirno chrome rm` forgets it.
- What `setup` downloads depends on the platform. macOS arm64/x64 and Linux x64 get the Stable
  channel of **Chrome for Testing**. **Linux arm64 has no Google Chrome at all** (Google only ships
  amd64, and Chrome for Testing has no linux-arm64 build), so there `setup` downloads the Chromium
  build Playwright publishes for linux-arm64. Other platforms get no download; install a browser and
  use `tirno chrome set`.

Chrome sessions open at a fixed 1920x1080 viewport. A browser tirno did not launch (an
adb-forwarded Android Chrome, an ssh tunnel, a container) can be registered with
`tirno connect <name> <endpoint>`; reads and actions work, while `kill` and `restart` only drop the
entry and never touch the browser.

### Firefox

`tirno new x --browser firefox` speaks Marionette and WebDriver BiDi directly, without geckodriver.
It launches Firefox with its own profile, a 1920x1080 window, and `--headless` if asked; flags after
`--` go to Firefox. Point it at a binary with `--executable-path` or `$TIRNO_FIREFOX`.

Limits:

- Only the commands in the table above run. `snapshot` options, `fill --batch`,
  `wait-for --network-idle`, `restart --keep-cookies` and webp screenshots are Chrome-only for now.
- `snapshot` computes roles and names inside the page from HTML implicit roles and ARIA attributes.
  It is not the browser's own accessibility tree, so results can differ from Chrome's. The `@ref`
  registry lives in a page global (`Symbol.for('tirno.refs')`), so page scripts can see it, and it
  is gone after a navigation.
- `--port`, `--extensions` and the policies (`--allow`, `--read-only`, `--confirm`) are not
  supported yet.

### Safari

`tirno new x <url> --browser safari` starts the `safaridriver` of Safari Technology Preview and
speaks its WebDriver BiDi directly. It runs separately from the Safari you use, so Safari can stay
open. If STP is not installed, use `--executable-path /usr/bin/safaridriver` (Safari itself must
then be closed) or `$TIRNO_SAFARI`.

Limits:

- The same command set and the same in-page role computation as Firefox.
- safaridriver opens one session at a time; a second `new --browser safari` is refused until the
  first is killed. Use `new-tab` and `--tab` to run several windows inside that one session.
- No headless mode and no browser flags after `--`. `--port`, `--extensions` and policies are not
  supported yet.
- Input (`click`, `fill`, `type`, `press`) goes over classic WebDriver: STP's BiDi does not accept
  pointer input, and its key input passes through the OS input method (with a Korean input source,
  `a` becomes `ㅁ`). Classic WebDriver has one current window per session, so tirno switches to the
  target window under a session lock; concurrent commands are serialized.
- A Safari window covered by another app becomes `hidden`. Timers and key input still work, but
  pointer clicks report success without landing. Bring STP to the front, or use `click --synthetic`.
- The Web Inspector protocol is not used: only programs with a private Apple entitlement may
  attach to it.

Sessions on all three engines open with `acceptInsecureCerts` (Chrome: `--ignore-certificate-errors`),
so self-signed local certificates such as mkcert's do not stop a page.

### Tabs on every engine

`pages`, `select <id>`, `new-tab [url]` and `close-tab <id>` work on all three engines. Tab IDs are the
first 8 characters of the engine's own identifier (Chrome target ID, BiDi context), stable while tabs
open and close; any prefix of 4+ characters works. `new-tab` opens a **new window** by default,
because background tabs in one window are `hidden` and steal focus from each other (concurrent
input to tabs stalled; to windows it did not); `--same-window` opens a tab instead. Every command
that takes a session also takes `--tab <id>`, which acts on that tab for this command only, without
changing the selected tab, so several workers can share one session.

## Why it's different

| | |
|---|---|
| **Many sessions, isolated** | Each has its own `user-data-dir`, so cookies and logins do not mix. Log in once and the session keeps it |
| **Ownership is judged by observation** | The pid is alive, that pid listens on that port, and its `--user-data-dir` matches. If any of the three fails, tirno **neither attaches nor kills**, so it cannot drive or kill someone else's browser. **If it could not observe, it says so** (`unknown`). On Linux it reads `/proc` directly, no `lsof` needed |
| **Acts without selectors** | `snapshot` numbers the a11y tree `@1 @2 …`. `click @7`, `fill @39 "..."` |
| **Writes down what it saw** | `snapshot` stores a11y (role, name), selector, bbox and a screen fingerprint under a URL x viewport key. On a revisit `cache load` **compares against the current screen (`STALE` if it drifted) and resolves the refs again (selector, then a11y, then bbox)**: in a new session, `cache load` and then `click @7` straight away. What it cannot find it names as `UNRESOLVED` |
| **Many sessions at once** | `broadcast … --group <g>` sends a command to every session in the group concurrently, not one after another |
| **The story is kept** | `journal`: one line per command saying how it ended and what changed. `--as-recipe` extracts a recipe. With `TIRNO_JSON=1`, success and failure alike print one `{ok, cmd, data\|output, delta}` envelope |
| **The binary holds only tirno** | One downloaded file runs it; no Node or npm install. Only `audit` (Lighthouse) is added separately with `tirno plugin install audit`, and that one runs on the Node in your PATH |
| **Built-in MCP server** | `tirno mcp`. Tools are generated from `tirno schema`, so a new command becomes a new tool. `readOnlyHint` comes from `effects`, `destructiveHint` from `destructive`. No anchor workaround needed |
| **Policies are declared per session** (Chrome) | `new --allow bank.com` (CLI pre-check plus a request-blocking extension, WebRTC included), `--read-only` (observe only), `--confirm destructive` (targets named delete, pay, remove and the like are not clicked without `--confirm`). Refusals carry `code: policy_denied` |
| **Ask for a purpose, get only that** | `snapshot --interactive`, `forms`, `links`, `table`, `read`, `explain @7` (why won't it click: covered, visible, enabled, field state and cache history on one screen), `watch` (an NDJSON event stream) |
| **Declare in a file, judge before running** | `plan checkout.json` says for each step whether it will work against the current page and cache (found, ambiguous, missing, unknown until N), and `apply` runs it. `apply --group qa` is a sessions x steps matrix, the declarative form of `broadcast` |
| **Remembers procedures** | `recipe begin login` … `recipe end` records the action commands run in this session, and `recipe run login EMAIL=…` replays them, with no judgment needed from the second visit on. `@N` is recorded as role + name, and secrets given with `--var` are stored only as `$VAR`. On failure it stops at that step and says what differed |
| **Checks accessibility, zero dependencies** | `a11y` runs 10 rules (name, label, alt, headings, contrast, lang, title, tabindex, aria references, duplicate ids) over the a11y tree and in-page computation, and tags each violation with `@N`. `--tab-order` **actually presses** Tab to catch focus order, traps and invisible focus, which static analysis cannot. `expect a11y clean` is the gate |
| **Every failure is exit 1; the kind is in `code:`** | A refused kill, a partial `broadcast` failure, an exception `eval` got from the page: `$?` is 1 for all. The kind is on the last stderr line, like `code: session_not_owned`, and with `--json`/`TIRNO_JSON=1` it is one `{ok:false, code, message, data}` line, so retryable and non-retryable failures can be told apart without parsing sentences |

## Skills: handing tirno to an agent

This repo is also the marketplace for its own skills.

```bash
claude plugin marketplace add Rockheung/tirno
claude plugin install tirno@tirno
```

Five skills come in: `tirno` (command reference), `tirno-runbook` (working procedure),
`tirno-mcp` (mapping from chrome-devtools-mcp), `tirno-sw-override` (overlay a pre-release build on
the real origin) and `tirno-origin-relay` (a resident host-resolver plus origin-fallback relay
without a service worker, for late-registering service workers and pages behind a login).

`tirno update` refreshes both the binary and the skill plugin (`--binary-only`, `--skills-only`).
By hand: `claude plugin marketplace update tirno && claude plugin update tirno`. Without pulling the
marketplace first, Claude Code reads the old manifest and answers "already latest".

The canonical skill text is in `.claude/skills/`; `plugins/tirno/skills/` holds **real copies**.
Symlinks break in a GitHub install, because only the plugin subtree is cached and a link up to the
repo root points outside it. The copies stay current not because they are links but because
`test/plugin-skills.test.ts` fails when the two differ.

## Where to start

The documents below are written in Korean.

| Document | What |
|---|---|
| [docs/ONBOARDING.md](docs/ONBOARDING.md) | **Start here if you are new.** From install to a first session, the usual snags and their messages |
| [docs/COMMANDS.md](docs/COMMANDS.md) | Command reference, ownership, anchors, data locations, environment variables. Count with `tirno schema \| jq '.commands\|length'` |
| [AGENTS.md](AGENTS.md) | For agents: commands, boundaries, pitfalls |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Development, tests, CI |
| [docs/research-sw-cdn-proxy.md](docs/research-sw-cdn-proxy.md) | Overlaying a pre-release build on the real origin: the service-worker overlay design |
| [docs/JOURNAL.md](docs/JOURNAL.md) · [docs/RESEARCH.md](docs/RESEARCH.md) | Work log · research on comparable tools |

**The canonical command surface is `tirno schema`.** It is generated at run time from the commander
tree, so it cannot lag behind the docs, and each command carries `effects` and `destructive`, so you
know what gets removed before you run it.

```bash
tirno schema | jq '.commands[] | select(.destructive) | .name'
```

## Core concepts

| Concept | Description |
|---|---|
| **Multi-session** | `tirno new <name>` starts an independent browser. tmux style |
| **Stateless CLI** | Connect and disconnect on every command. No daemon; metadata is restored from `~/.tirno/sessions/<name>.json` (`$TIRNO_DIR` moves `~/.tirno`). A Firefox session keeps one small helper process that holds the Marionette socket |
| **a11y `@ref`** | Numbers assigned by `snapshot`. **Re-taken per session and per page** |
| **Visual cache** | Keyed by URL **and** viewport. The bbox depends on the viewport, so the split is required |
| **Multi-channel fallback** | `cache load` finds targets again via `dom.selector → a11y → bbox`; `replay` and `trail replay` add `recorded coordinates` on top |
| **Persistent emulation** | device/network/cpu/dpr, once applied, stay in effect for later commands |
| **Anchor** | Pins what a browser MCP attaches to by directory rather than by port |

The default viewport is fixed at **1920x1080**, for screenshot reproducibility and consistent
viewport keys in the cache. Change it with `tirno emulate --viewport <wxh>`.

The name is Elvish for *one who watches* (`tir-`: to watch, to guard). The renaming history is in
[docs/JOURNAL.md](docs/JOURNAL.md).

## Not implemented yet (drift)

The goals stand, but this is where the code is today.

| Want | Today | Evidence |
|---|---|---|
| Store a **selector** in the cache more often | `snapshot` writes `dom.selector` only when there is an `id`, `data-testid`, `aria-label` or `name` (stable ones only). Other elements are found again by `a11y` (role, name) and `bbox`. Measured on Hacker News: of 971 elements, dom 32 · a11y 770 · bbox 128 · unresolved 41 (5px spacer rows). Whether to store less stable selectors such as short CSS paths is undecided | The `cache load` summary line |
| Full command set on Firefox and Safari | Only the 16 commands listed under [Browser engines](#browser-engines). The rest, plus `--port`, `--extensions`, policies and `snapshot` options, fail with `capability_unsupported` | `src/core/chrome-connector.ts`, `src/commands/session.ts` |

The cache path resolves with three channels, leaving out `recorded coordinates`. The remaining gap is
how often a selector is written (first row above).

## Report problems as issues

**If you get stuck or something looks off, open an issue right away.** Small annoyances,
confusing output, "why does it behave like this": all welcome. Most improvements come from exactly
there.

The format is not enforced, but these four parts make reproduction and triage fast:

```markdown
## What happened
What went wrong, and how. One or two lines.

## Reproduce
$ tirno ...
<actual output>
Include the version: `tirno --version` (e.g. 0.13.0).

## Cause (if you can guess)
Which code or behavior looks responsible. Leave it empty if unsure.

## Suggestion (if any)
What you would like instead. "Just recording it" is fine too.
```

**Keep guesses and measurements apart.** "Confirmed by …" and "looks like …" are different; issues
with a reproduction log get closed fastest.

## License

ISC
