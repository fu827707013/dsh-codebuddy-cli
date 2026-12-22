# DSH CodeBuddy CLI Connect

[English](./README.en.md) | 中文

复用 CodeBuddy CLI（CodeBuddy Code）的登录态，把 CodeBuddy 当前提供的模型（GLM-5.4、GLM-5.3、DeepSeek-V4.1-Flash、DeepSeek-V4-Pro、Kimi-K3.1-Pro、MiniMax-M4、Hy4、Step-5 等，以服务端实时清单为准）自动接入 DeepSeek Harness，实现在 DSH 对话窗口里零配置使用。

## 功能

- **开箱即用**：只要在本机用 CodeBuddy CLI 登录过一次，安装并启用插件后即可在 DSH 中直接使用，无需额外配置。
- **登录跟随**：插件读取 CodeBuddy CLI 自己的认证文件（`CodeBuddyExtension/Data/Public/auth/Tencent-Cloud.coding-copilot.info`），在 CLI 里重新登录后自动跟随；同一目录里其他产品的 `.info` 文件（如桌面 IDE）会按 `lastLogin` 标记与文件新旧排序兜底。
- **多账号管理**：设置 → 插件 → DSH CodeBuddy CLI Connect 卡片的「账号管理」分区支持通过 **OAuth 扫码/链接登录**添加多个 CodeBuddy 账号。每个通过 OAuth 添加的账号凭证保存在 `$DSH_HOME/.codebuddy-cli-accounts.json`（可从卡片自由切换、删除）；无主动添加的账号时保持原行为（跟随 CLI 登录态）。
- **TRAE 账号**：账号管理分区的「登录方式」可选 TRAE，导入本机 TRAE 国内版的登录态（需先在本机 TRAE 国内版登录）。TRAE 账号与 CodeBuddy 账号共用同一账号列表，可切换、删除、勾选模型和签到。模型选择器按账号分组并标注所属账号，模型 id 使用 `account:<账号>:<模型>` 路由，因此不切换当前管理账号也能调用其他账号的模型。TRAE 接口只提供积分包余额与每日操作次数，不提供按日/按模型的请求明细，统计页会用 `—` 标明不可用部分。
- **粘贴 Token 添加账号**：同一分区还提供「粘贴 Token 添加」入口，直接贴 `refresh_token` 即可加入一个身份，无需扫码。**`refresh_token` 是必填项**——它是长期凭证且能换出新的访问令牌，而 `access_token` 只有固定寿命、无法反向续期，因此填它是可选的（填了能省一次刷新）。卡片会自动从 Token 里解析出 `uid` 与昵称，并在「登录区域」选择国内 / 国际站点。提交后插件**先向上游验证再落库**：验证不通过不会写入任何内容，失败原因就地显示，已粘贴的内容保留以便修改。验证成功时插件会把上游**轮换后的新令牌对**写入存储（而不是存回粘贴的旧值），避免在服务端留下一个本插件无法跟踪的长期有效凭证。验证通过后插件会**顺带读取一次积分**并随结果返回，同时写入按账号的积分缓存，因此新卡片**立刻显示余额与积分包**，不需要等下一轮轮询；积分读取失败不会影响导入本身（账号已确认可用，余额稍后补齐）。
- **账号切换**：设置卡片「账号管理」分区列出全部已存账号，当前生效的标「当前」；点击「启用」即切换，切换后插件立即用新账号出模型、拉积分、签到。
- **图片输入**：当前 `cli` 模型均声明支持图片，在对话里直接粘贴或拖入图片即可；若上游将某个模型标为纯文本，模型选择器与请求会按该模型声明处理并明确提示不支持。
- **思考强度**：模型选择器里可为支持的模型切换思考强度，选项严格等于该模型声明的档位清单，例如 MiniMax-M4 可选 low / medium / high / xhigh / max，GLM-5.4 可选 low / high / max。选择器里**不会出现 `off`**：CodeBuddy 的档位只有 low…max，没有 "关闭思考" 这个线上取值；不选（即 Default）时插件不发送该字段，由模型使用自己的默认档位。没有声明档位清单的旧式模型按上游接受的完整档位提供。
- **上游兼容兜底**：会话中途装/卸插件导致工具集变化时，DSH 会插入一条 `tool-addition` 内容块，上游不认（`11101 unsupported content type`），插件把它降级为 `[tool added: 工具名]` 文本；历史里的图片若是 `http(s)` URL，发送前会抓取并内联成 `data:` URL（上游只认 base64），抓不到时降级为 `[image unavailable: 原因]` 而不是让整轮失败（`11133`）。未知的新内容类型同样降级为文本，不会打断会话。
- **三个配置入口**：插件装好后可从三处进入配置，任一处都可用——①侧边栏「CodeBuddy CLI」行（点开在主区域渲染完整配置页）；②「插件」页里本插件卡片下的配置区；③设置 → CodeBuddy CLI（`settings.section`）。三处分别依赖宿主声明 `sidebar.panellist`/`main`、`plugins.bundle.config`/`plugins.row.config` 与 `settings.section`；DSH 0.3 已移除旧的 `settings.plugins.tab` / `ui-settings-plugins`，本插件不再引用它们。
- **积分倍率与徽章**：模型名后直接显示积分倍率（如 `GLM-5.2 · x0.79`）与促销徽章（限时免费、夜间折扣），以服务端数据为准。插件在启动、切换/登录账号等时机重新拉取清单，完成后通过 `llm/models-updated` 通知 DSH 刷新模型选择器，无需重启或刷新页面。倍率只是显示，不影响实际请求。
- **对话内积分条**：输入框正下方（统计条旁）显示一行，默认由「剩余积分 + Provider 名」组成（如 `积分 1,642 · Provider CodeBuddy`），点击弹出明细面板，可查看合计积分、各套餐剩余进度与当前模型倍率，支持手动刷新。显示哪些段落可在「可选模型」页顶部「输入框积分条」里逐项勾选：**剩余积分**、**Provider 名**（默认都开）、**模型名**、**每次调用积分倍率**（默认都关）。默认勾选 Provider 名，是因为模型选择器只显示模型、不显示它来自哪个 Provider。模型名与倍率默认关闭，是因为它们在选择器里已经显示，再重复一遍会把同一行的会话统计（轮次、token）挤成省略号。勾选只是「允许显示」：通用模型目录没有倍率字段时不会臆造倍率，选到别的 Provider 时也不会显示 CodeBuddy 的积分。加载中 / 未登录 / 积分查询失败各有独立文案，整行不会塌陷。切到其它 provider（如 llm-pi-ai）时默认显示 `Provider llm-pi-ai`，可用「切换到其它 provider 时也显示这一行」开关整体关闭（**默认开启**，即保持显示）（[#6](https://github.com/fu827707013/dsh-codebuddy-cli/issues/6)、[#14](https://github.com/fu827707013/dsh-codebuddy-cli/issues/14)）。
- **每日签到**：设置 → 插件 → DSH CodeBuddy CLI Connect 卡片的账号卡片提供「签到」按钮，结果显示为已签到 / 今天已签到 / 失败原因。CodeBuddy 中国大陆账号与 TRAE 账号均支持（workbuddy.ai 全球账号返回不支持）；签到复用各自的本地登录态，浏览器端不接触令牌。
- **每日自动签到**：账号管理分区可开启每日自动签到并设置本地时间（默认关闭，默认 `09:00`）。开启后仅在 DSH 运行时每天最多执行一次，覆盖所有已存的 CodeBuddy 与 TRAE 账号；当天已签到的账号会被跳过，失败不会每分钟重试。也可通过配置项 `autoCheckIn` / `autoCheckInTime` 设置，设置卡片与配置项双向生效。
- **信息查看**：设置 → 插件 → DSH CodeBuddy CLI Connect 卡片，可查看账号信息、令牌有效期、剩余积分，以及当前有优惠的模型。卡片正文分为「账号管理」「可选模型」「积分统计」「剩余积分」四个分区，账号信息常驻顶部，其余分区按需展开。
- **可选模型**：同一张设置卡片里可勾选要在模型选择器中出现的模型（配置项 `enabledModels`）。CodeBuddy 的模型有 18 个以上，默认全部列出会把选择器塞满；勾掉不常用的即可让选择器只留下自己要用的几个。未勾选的模型只是不再被"推荐"，已经选定它的会话、agent 预设仍可继续使用，不会中断；不勾任何模型等同于提供全部模型。若保存的 model id 在当前目录里一个都找不到（上游下架/改名、从旧配置迁移），插件不再把它当成"没做选择"而放开全部，也不会把未勾选的模型勾上：选择保持为空，卡片列出失效的 id，让你重新勾选保存（#18）。
- **每模型上下文上限**：配置项 `modelOverrides` 可按模型 id 设置 `contextWindow` / `maxTokens`（只向下生效：大于等于上游目录值的取值、0/负数/小数会被忽略）。降低 `contextWindow` 会让 DSH 的压缩阈值更早触发（本地行为，不改发给上游的请求）；未设置时使用目录值（#19）。

## 安装

前置：已安装 CodeBuddy CLI 并登录（插件复用 CLI 的登录状态，重新登录自动跟随）。

> **从本仓库的本地构建安装（尚未发布到 npm 时）**：在 DSH 中调用 `plugin_manager(action: "install_bundle", target: "<克隆目录>/dsh-codebuddy-cli")`，或执行 `dsh plugin --profile <profile> add <克隆目录>/dsh-codebuddy-cli`。目录安装是 link 方式，安装后不要移动或删除克隆目录；更新源码后重新 `pnpm run build` 并重载插件即可。

本插件 `0.5.0` 面向 **DSH `0.3.0-rc.2` 及以上、`0.4.0` 以下**（`engines.dsh: ^0.3.0-rc.2`），按 DSH 0.3 的插件契约适配：

- 客户端插件运行在 React 19，`settings.section` 等槽位按 0.3 声明；移除了已删除的 `@deepseek-ai/dsh-client-ui-settings-plugins` 引用。
- `dsh-llm-pi-ai` 的图片预算字段按 0.3 的 resolved profile 提供（`maxRequestImages`、`imageOffloadCountQuantum`、`requestImageBudgetCount`、`maxImageBytes`），修复 0.3 上带图片请求被拒绝的问题。
- 动态模型清单拉取完成后发出 `llm/models-updated`，让 DSH 0.3 的模型目录立即刷新；切换/登录账号后也会重新拉取。

**DSH `0.2.x` 用户请安装 `0.4.16`**（`npm i dsh-codebuddy-cli@0.4.16`）：那一版同时支持 `0.2.1-rc.2` 至 `<0.4.0`（含 0.3.x），也是 0.4 系列的最后一个版本。更早的 `0.1.x` 可安装 `0.3.0`。`0.5.0` 起只支持 DSH 0.3，不再向下兼容旧宿主。

```sh
# Web（推荐，自带预构建产物）
dsh plugin --profile web add dsh-codebuddy-cli
dsh web

# 或从 GitHub 源码安装
dsh plugin --profile web add github:fu827707013/dsh-codebuddy-cli
dsh web

# Desktop（DSH Desktop 桌面版）
dsh plugin --profile desktop add dsh-codebuddy-cli
dsh --profile desktop
```

**手动更新**到最新版（`update` 会把 `package.json` 里的版本范围刷新到最新并重装）：

```sh
# Web
dsh plugin --profile web update dsh-codebuddy-cli
dsh web

# Desktop
dsh plugin --profile desktop update dsh-codebuddy-cli
dsh --profile desktop
```

更新后需要重启对应入口（`dsh web` / DSH Desktop）让新模块生效；设置卡片显示的版本号变化即代表更新成功。

安装后，在对应界面的模型选择器里切换到 CodeBuddy 模型即可使用；Web 下设置卡片可查看账号信息、令牌有效期与剩余积分，TUI 下可在 `/settings` 里配置 `authFile`。

> **TUI 未验证**：本插件已在 **Web** 与 **Desktop** profile 下验证；TUI profile 仍为未验证状态，建议先在其他 profile 确认可用。
>
> 从 **0.4.5** 起，Desktop 桌面版的写操作（添加/切换/删除账号、保存模型选择、签到、读取积分统计）已可用。此前版本在桌面版保存配置会报 `403 {"error":"origin-required"}`，原因是桌面版转发请求时会移除 `Origin` 头。

## 认证文件位置

插件按以下顺序发现 CodeBuddy CLI 的登录态：

1. 插件设置里配置的 `authFile` 路径（Web 设置卡片、`/settings` 可改）；
2. 环境变量 `CODEBUDDY_CLI_AUTH_FILE`；
3. 平台默认认证目录（扫描目录内所有 `*.info`，优先 `Tencent-Cloud.coding-copilot.info`，其次 `lastLogin` 账号，再次最新写入的文件）：
   - Windows：`%LOCALAPPDATA%\CodeBuddyExtension\Data\Public\auth\`（旧版回退 `%APPDATA%`）
   - macOS：`~/Library/Application Support/CodeBuddyExtension/Data/Public/auth/`
   - Linux：`~/.config/CodeBuddyExtension/Data/Public/auth/`
   - WSL：优先从挂载的 Windows 用户目录读取

插件的令牌刷新结果保存在 `$DSH_HOME/.codebuddy-cli-auth.json`，**从不改写** CLI 自己的认证文件；两边哪边令牌更新就用哪边。

## 命令行

```sh
dsh plugin --profile <web|desktop|dsh-tui> exec dsh-codebuddy-cli status          # 登录状态与剩余积分
dsh plugin --profile web exec dsh-codebuddy-cli status --json                     # 机器可读输出
dsh plugin --profile web exec dsh-codebuddy-cli doctor                            # 无密钥的环境诊断
dsh plugin --profile web exec dsh-codebuddy-cli logout                            # 清除插件侧凭据副本
```

`doctor` 会一并报告认证文件是否存在、宿主 bundle 进程是否存活（pid），并给出下一步提示；`logout` 只删除插件自己的凭据副本，CodeBuddy CLI 的登录态不受影响。

## 已知限制

- 在 **Windows** 的 DSH Desktop profile（`0.3.0-rc.2`、Node 24.22+）下验证通过；macOS / Linux 走同样的目录探测逻辑但未做实测。WSL 需保证 Windows 环境变量可见，否则请用 `CODEBUDDY_CLI_AUTH_FILE` 指定实际位置。
- 依赖 CodeBuddy CLI 的客户端接口（非官方开放 API），CLI 更新后插件可能需要随之调整。
- 模型清单以服务端数据为准：启动后拉取并按 TTL 刷新，失败按退避间隔重试，拉取完成后会发出 `llm/models-updated` 通知 DSH 刷新选择器。拉取失败期间回退到内置的静态清单（18 个模型，随版本更新）并在卡片上标注「静态兜底」；「可选模型」页提供「刷新模型目录」按钮，可立即重试，不必重启 DSH。静态兜底不参与 `enabledModels` 的失效判定（#18）；它只作离线兜底，不代表已安装 CLI 的实时模型列表。
- 粘贴 Token 添加账号**不适用于**密码登录与企业 SSO：这两种方式都必须走浏览器交互，Token 无法替代。同时，若服务端已把该会话标记为失效（返回 `12153 Offline user session not found`），则 `access_token` 与 `refresh_token` 会一起失效，只能重新登录后再粘贴。
- 粘贴的 Token 以明文保存在本机 `$DSH_HOME/.codebuddy-cli-accounts.json`（权限 `600`），请勿把该文件提交到版本库或分享给他人；使用他人的 Token 会消耗对方账号的额度。
- 上游在每次刷新时**轮换 `refresh_token`，且旧值在服务端仍保持有效**。因此若同一个 `refresh_token` 被多个客户端（例如另一个脚本或另一台机器）同时使用，各方各自轮换出的新值互不知情，会持续互相作废。请确保一个账号的 Token 只被一处使用。
- TRAE 账号依赖本机 TRAE 国内版的登录态，插件不提供独立的 TRAE 扫码登录；TRAE 更新本地凭证格式后可能需要重新登录或更新插件。TRAE 的积分统计只覆盖积分包余额与操作次数，按日/按模型明细不可用。


## 免责声明

- 本项目**仅供个人学习和研究使用**，仅驱动使用者自己的 CodeBuddy 账号在本机调用，请勿用于商业用途或超出个人合理使用的场景。
- 使用者需遵守 CodeBuddy 的服务条款；因使用本项目产生的任何后果（包括但不限于账号被限制、额度被清空、服务中断），由使用者自行承担。
- 本项目作者不对任何因使用或滥用本项目产生的直接或间接损失负责。
- 本项目与腾讯、CodeBuddy、DeepSeek 均无关联，未获其授权或认可；文中出现的名称仅用于描述兼容关系，其商标权利归各自所有。

## 致谢

- [dsh-workbuddy-connect](https://github.com/corrinehu/dsh-workbuddy-connect)（MIT）— 本插件的上游协议实现、DSH 插件结构与 provider 注册均以其为参照。
- [Sliverkiss/workbuddy2api](https://github.com/Sliverkiss/workbuddy2api)（MIT）— 上游协议的原始参照实现。
- [dsh-connect-trae](https://github.com/fu827707013/dsh-connect-trae)（MIT）— TRAE 账号接入、协议适配与签到实现的上游参照。

## 许可证

[MIT](./LICENSE)
