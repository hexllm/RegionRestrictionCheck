# Surge 流媒体 & AI 解锁检测（9 项）

检测 **YouTube Premium / Netflix / HBO Max / TikTok / Disney+ / Prime Video / ChatGPT / Claude / Gemini** 在 Surge 当前出口（或指定策略）下的解锁状态与落地区。检测逻辑参考本仓库的 `check.sh`，改写为 Surge 面板脚本。

## 安装

Surge → 配置（Configure）→ 模块（Modules）→ 安装新模块，粘贴：

```
https://raw.githubusercontent.com/hexllm/RegionRestrictionCheck/main/surge/StreamingUnlock.sgmodule
```

安装后启动 Surge，进入 **Proxy / 策略** 页，滑到策略组列表底部，打开「流媒体 & AI 解锁 9 项」面板并下拉刷新。

> 信息面板需要有效的 Surge 功能订阅（到期日晚于 2021-09-22）。

## 用法

默认跟随当前分流规则，测的是这些域名实际走到的出口。如果 netflix / hbo / youtube / tiktok / disney / primevideo / chatgpt / claude / gemini 被规则单独指到某个策略组，请先切换那个组。

也可以固定测某个策略/节点：编辑模块参数 `POLICY`，填 Surge 里的策略名或节点名（需完全一致）；留 `current` 则跟随规则。面板首行会显示实际测试的出口。

## 结果说明

- `YouTube: 已解锁 SG` — YouTube Premium 在该区可订阅；`不可用 CN` 表示被送中。
- `Netflix: 已解锁 US` — 授权剧与自制剧都可播；`仅自制剧 US` — 参考脚本使用的两部授权剧在该区不可播，只能确认自制剧；`未解锁` — 连自制剧页面都不可播。
- `HBO Max: 已解锁 SG` — 完成 token → bootstrap → 播放鉴权链路，未被地区/VPN 拦截；`VPN拦截` 表示 HBO 识别到代理；`未解锁` 表示地区不支持。
- `TikTok: 已解锁 SG` — 首页未被重定向到落地页/关于页；`抖音 CN` 表示被识别为中国大陆并落到抖音；`不可用` 表示地区受限。
- `Disney+: 已解锁 SG` — 完成设备注册 → token → GraphQL 地区查询，`inSupportedLocation=true`；`即将上线` 表示地区已识别但服务未上线；`不可用 (IP被禁)` 表示 token 接口返回 forbidden-location（机房 IP 常见）；`未解锁` 表示未取到地区。
- `Prime Video: 已解锁 SG` — 首页识别到 currentTerritory 且播放接口未出现 VPN/代理提示；`VPN拦截` 表示 Amazon 识别到代理。
- `ChatGPT: 可用 SG` — `/api/auth/session` 返回正常 JSON 且未被标记 ISP 限制；`仅网页 (ISP1/2)` 表示 App/API 受限但网页可用；`不支持地区` 表示 OpenAI 按地区拒绝。
- `Claude: 可用` — 首页未重定向到 unavailable 页面；`不可用` 表示 Anthropic 按地区拒绝。
- `Gemini: 落地 Singapore` — 用 Google 的 batchexecute 接口读取 Google 判定的出口位置；`不可用` 表示地区被拒。

## 注意

- Netflix 的授权剧库按区差异很大，`仅自制剧` 只代表参考脚本选用的两部授权剧（`70143836`、`81280792`）在该区不可播，不等于该区一定没有完整解锁；要确认请实际打开一部非自制剧试播。
- HBO Max 检测包含一次播放鉴权请求（不涉及账号登录），用于识别只拦播放链路的 VPN 风控。
- Disney+ 对机房 IP 的风控较严，`不可用 (IP被禁)` 通常代表该出口被 Disney 拒绝，换住宅/移动出口再测。
- Prime Video 的 VPN 判断使用 Amazon 的播放接口提示，接口失败时按地区结果输出。
- 所有请求都可通过 `$httpClient` 的 `policy` 参数固定到指定策略，不会改动你的分流规则。
