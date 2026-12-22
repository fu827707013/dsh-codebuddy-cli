# DSH CodeBuddy CLI Connect

[中文](./README.md) | English

Reuse the CodeBuddy CLI (CodeBuddy Code) sign-in to bring its current models (GLM-5.4, GLM-5.3, DeepSeek-V4.1-Flash, DeepSeek-V4-Pro, Kimi-K3.1-Pro, MiniMax-M4, Hy4, Step-5, and more — always according to the live server roster) into DeepSeek Harness — zero configuration, ready out of the box.

## Features

- **Zero configuration**: sign in once with the CodeBuddy CLI, install the plugin, and the models appear in DSH.
- **Follows re-login**: the plugin reads the CLI's own auth file (`CodeBuddyExtension/Data/Public/auth/Tencent-Cloud.coding-copilot.info`); signing in again in the CLI is picked up automatically. Other products' `.info` files in the same directory (e.g. the desktop IDE) rank as fallbacks by the `lastLogin` flag and file recency.
- **Image input**: every current `cli` model declares image support — paste or drag images into the conversation. If upstream later marks a model text-only, the picker and request handling follow that declaration and report it clearly.
- **Thinking effort**: supported models expose a thinking-level selector (MiniMax-M4 offers low / medium / high / xhigh / max, GLM-5.4 offers low / high / max). The control offers exactly the model's declared ladder; models without a declared ladder use the upstream default.
- **Credits and badges**: the billing multiplier (e.g. `GLM-5.2 · x0.79`) and promo badges ride the model name, synced from the server. The plugin refreshes the roster at startup and after account changes, then announces `llm/models-updated` so DSH reloads model pickers without a restart or page refresh. Display only — it never affects the request that is sent.
- **In-chat credit line**: one row always sits right below the composer box (next to the session stats strip), naming the current provider and model. On a CodeBuddy model it prefixes the remaining credit and appends the billing multiplier when the catalog knows one — e.g. `Credits 1,642 · Provider CodeBuddy · Model GLM-5.3 · x0.79` — and clicking it opens a details panel: total credit, per-package progress rows, the current model's rate, and a manual refresh. With another provider (say llm-pi-ai) the row reads `Provider llm-pi-ai · Model gpt-4o` - no multiplier, since the generic DSH model catalog carries no rate field, and no credit request. Because it shares the dock's flex line with the session stats, on a narrow window that extra segment can squeeze the host's rounds and token figures into ellipsis; the **Also show the line on other providers** switch at the top of the Available models tab (on by default) is how you reclaim that width ([#6](https://github.com/fu827707013/dsh-codebuddy-cli/issues/6)). Loading, signed-out and credit-error states each have their own wording, so the row never collapses while a CodeBuddy model stays selected.
- **Daily check-in**: the account cards of Settings → Plugins → DSH CodeBuddy CLI Connect carry a Check in button that calls the daily check-in endpoint and shows the outcome — success, already checked in today, or the failure reason — plus a checked-in badge per account. CN CodeBuddy accounts and TRAE accounts are supported (workbuddy.ai global accounts are told it is unavailable). The check-in reuses each account's local sign-in; the browser never sees token material.
- **Daily auto check-in**: the Accounts tab can enable a once-per-day automatic check-in and pick a local time (off by default, default `09:00`). While DSH is running it attempts at most one run per day across all stored CodeBuddy and TRAE accounts; accounts already checked in today are skipped, and a failed run is not retried every minute. The same preference is available as the `autoCheckIn` / `autoCheckInTime` settings, and the card and settings stay in sync.
- **Multi-account management**: the Accounts tab of the settings card supports adding multiple CodeBuddy accounts via **OAuth QR-code/link sign-in**. Credentials for OAuth-added accounts are stored under `$DSH_HOME/.codebuddy-cli-accounts.json` and can be freely switched or deleted from the card.
- **TRAE accounts**: the Accounts tab's sign-in method selector also offers TRAE, importing the local sign-in state of desktop TRAE (China edition; sign in there first). TRAE and CodeBuddy accounts share one account list and can be switched, removed, enabled per model and checked in. The model picker groups models by account and labels their owner; model ids route as `account:<account>:<model>`, so models from any account can be used without switching the managed active account. TRAE exposes only package balances and daily chat-operation counts — daily and per-model usage detail is unavailable and is shown as `—` in the statistics view.
- **Account switching**: the Accounts tab lists every stored account with the active one marked **Current**; one click switches the plugin to that account — models, credit and check-in all follow the switched account immediately. With no OAuth-added account the original behavior is preserved (follow the CLI sign-in).
- **Credit statistics**: the Credit statistics tab aggregates official request usage across all accounts — a summary of remaining/today/7-day/month usage, a daily stacked trend chart (hover a column to see that day's per-model usage), a per-model breakdown, and a credit-package / request-usage detail panel. Each card has its own account filter and range switch (30 days / today / 7 days / this month).
- **Status card**: Settings → Plugins → DSH CodeBuddy CLI Connect shows the account, token expiry, remaining credit, and the models currently on a promo. The body is organized into four tabs — Accounts, Available models, Credit statistics, Remaining credit — with the remaining-credit tab switchable per account.
- **Available models**: the same settings card lets you check which models the model pickers offer (setting `enabledModels`). CodeBuddy ships 18+ models and listing all of them fills the picker; uncheck the ones you do not use and only your own shortlist remains. Unchecking only stops a model from being *offered* — sessions and agent presets already pinned to it keep working — and checking nothing is the same as offering everything. When none of the saved model ids exist in the current catalog (retired/renamed upstream, or migrated from an old config), the plugin no longer treats that as "nothing selected" and widens to every model: the selection stays empty, the card lists the unknown ids, and you re-check what you want (#18).
- **Per-model context limits**: the `modelOverrides` setting maps a model id to a lower `contextWindow` and/or `maxTokens` (only narrowing applies; values at or above the catalog value and malformed values are ignored). A lower contextWindow makes DSH's compaction threshold fire earlier (local only — the upstream request is unchanged); unset means the catalog value (#19).

## Install

Prerequisite: the CodeBuddy CLI is installed and signed in (the plugin reuses that sign-in).

> **Install this local checkout (while 0.5.0 is not on npm yet)**: call `plugin_manager(action: "install_bundle", target: "<clone>/dsh-codebuddy-cli")` in DSH, or run `dsh plugin --profile <profile> add <clone>/dsh-codebuddy-cli`. Directory installs are links — do not move or delete the clone afterwards. After changing source, run `pnpm run build` and reload the plugin.

This plugin `0.5.0` targets **DSH `0.3.0-rc.2` and above, below `0.4.0`** (`engines.dsh: ^0.3.0-rc.2`) and follows the DSH 0.3 plugin contract:

- Client plugins run on React 19 and register the 0.3 slot set; the removed `@deepseek-ai/dsh-client-ui-settings-plugins` package is no longer referenced.
- The `dsh-llm-pi-ai` resolved profile supplies the 0.3 image-budget fields (`maxRequestImages`, `imageOffloadCountQuantum`, `requestImageBudgetCount`, `maxImageBytes`), fixing image-bearing requests that DSH 0.3 rejected.
- After the live catalog replaces the static fallback, the plugin emits `llm/models-updated` so DSH 0.3's model directory refreshes immediately; account switches/logins also re-fetch the catalog.

**On DSH `0.2.x`? Install `0.4.16` instead** (`npm i dsh-codebuddy-cli@0.4.16`): that release targets `0.2.1-rc.2` through `<0.4.0` (including 0.3.x) and is the last of the 0.4 line. Older `0.1.x` hosts can install `0.3.0`. `0.5.0` onwards targets DSH 0.3 only and no longer supports older hosts.

`0.4.16` fixes two issues: the model catalog was fetched only once at startup and a failed fetch left the static fallback serving indefinitely with no provenance ([#18](https://github.com/fu827707013/dsh-codebuddy-cli/issues/18)), and DSH 0.3.0's new required `requestImageBudgetCount` was missing from the hand-built provider profile, making every image-bearing request fail with `INVALID_ATTACHMENT_REF` ([#22](https://github.com/fu827707013/dsh-codebuddy-cli/issues/22)). The catalog now refreshes on a TTL, retries with backoff and can be refreshed manually; an `enabledModels` selection that matches nothing in the catalog is no longer treated as unset. `engines.dsh` now covers DSH `<0.4.0` (including the 0.3.x line).

```sh
# Web (recommended, ships prebuilt artifacts)
dsh plugin --profile web add dsh-codebuddy-cli
dsh web

# Or install from GitHub source
dsh plugin --profile web add github:fu827707013/dsh-codebuddy-cli
dsh web

# Desktop
dsh plugin --profile desktop add dsh-codebuddy-cli
dsh --profile desktop
```

**Manual update** to the latest release (`update` refreshes the version range in the profile's `package.json` and reinstalls):

```sh
# Web
dsh plugin --profile web update dsh-codebuddy-cli
dsh web

# Desktop
dsh plugin --profile desktop update dsh-codebuddy-cli
dsh --profile desktop
```

Restart the matching entry point afterwards (`dsh web` / DSH Desktop) so the new module is loaded; the version shown on the settings card confirms the update landed.

After installing, switch to a CodeBuddy model in that interface's model picker. Under Web the settings card shows the account, token expiry, and remaining credit; under TUI the `authFile` path is configurable in `/settings`.

> **TUI is unverified.** The plugin is verified on the **Web** and **Desktop** profiles; the TUI profile remains untested, so confirm it works there first if you rely on it.
>
> As of **0.4.5**, write operations work in DSH Desktop (add/switch/delete accounts, save model selection, check in, read credit stats). Earlier versions answered `403 {"error":"origin-required"}` on save because the desktop shell strips the `Origin` header when forwarding to the Host.

## Auth-file location

The plugin discovers the CodeBuddy CLI sign-in in this order:

1. the plugin's configured `authFile` path (editable in the Web settings card / `/settings`);
2. the `CODEBUDDY_CLI_AUTH_FILE` environment variable;
3. the platform default auth directory (scanning every `*.info` file: the CLI's own `Tencent-Cloud.coding-copilot.info` first, then files whose account carries `lastLogin: true`, then the most recently written):
   - Windows: `%LOCALAPPDATA%\CodeBuddyExtension\Data\Public\auth\` (falls back to `%APPDATA%`)
   - macOS: `~/Library/Application Support/CodeBuddyExtension/Data/Public/auth/`
   - Linux: `~/.config/CodeBuddyExtension/Data/Public/auth/`
   - WSL: the mounted Windows profile first

Token refreshes are stored in `$DSH_HOME/.codebuddy-cli-auth.json`; the CLI's own auth file is **never written** — whichever side holds the fresher token wins.

## Command line

```sh
dsh plugin --profile <web|desktop|dsh-tui> exec dsh-codebuddy-cli status          # sign-in state and remaining credit
dsh plugin --profile web exec dsh-codebuddy-cli status --json                     # machine-readable output
dsh plugin --profile web exec dsh-codebuddy-cli doctor                            # secret-free environment diagnostics
dsh plugin --profile web exec dsh-codebuddy-cli logout                            # clear the plugin-owned credential copy
```

`doctor` also reports whether the auth file was found and whether the host bundle process is alive (pid), and prints a hint for the next step. `logout` removes only the plugin's own copy; the CodeBuddy CLI keeps its sign-in.

## Known limitations

- Verified on the **Windows** DSH Desktop profile (`0.3.0-rc.2`, Node 24.22+); macOS and Linux follow the same directory-probing logic but are untested. Under WSL the Windows environment variables must be visible, or set `CODEBUDDY_CLI_AUTH_FILE` explicitly.
- Relies on the CodeBuddy CLI's client interface (not an official open API); CLI updates may require plugin adjustments.
- The model list comes from the server: fetched at startup and refreshed on a TTL afterwards (a successful fetch also emits `llm/models-updated` so DSH reloads its model directory); a failed fetch retries with backoff, and account changes trigger another attempt. Meanwhile the plugin serves its built-in static list (18 models, updated per release) and the card marks it as the static fallback. The fallback never decides whether a saved `enabledModels` selection is stale, and the Available models tab has a **Refresh catalog** button for an immediate retry without restarting DSH (#18). The static list is an offline fallback only, not the installed CLI's live roster.
- TRAE accounts rely on the local desktop TRAE (China edition) sign-in; the plugin does not provide a separate TRAE QR-code login. If TRAE changes its local credential format, signing in again or a plugin update may be required. TRAE statistics cover package balances and chat-operation counts only; daily/per-model detail is unavailable.

## Disclaimer

- This project is **for personal learning and research only**. It drives the user's own CodeBuddy account on their own machine; do not use it commercially or beyond reasonable personal use.
- Users must comply with CodeBuddy's terms of service; any consequences (account restrictions, quota resets, service interruptions) are the user's own responsibility.
- The author is not liable for any direct or indirect losses caused by using or misusing this project.
- This project is not affiliated with, endorsed by, or connected to Tencent, CodeBuddy, or DeepSeek; names mentioned only describe compatibility and belong to their respective owners.

## Acknowledgments

- [dsh-workbuddy-connect](https://github.com/corrinehu/dsh-workbuddy-connect) (MIT) — the reference for the upstream protocol implementation, DSH plugin structure, and provider registration.
- [Sliverkiss/workbuddy2api](https://github.com/Sliverkiss/workbuddy2api) (MIT) — the original reference implementation of the upstream protocol.
- [dsh-connect-trae](https://github.com/fu827707013/dsh-connect-trae) (MIT) — reference implementation for TRAE account integration, protocol adaptation and check-in.

## License

[MIT](./LICENSE)
