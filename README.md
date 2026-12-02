# override-rules

[![](https://data.jsdelivr.com/v1/package/gh/Alex-WU-Gen-9-png/override-rules/badge?style=rounded)](https://www.jsdelivr.com/package/gh/Alex-WU-Gen-9-png/override-rules)

面向 Mihomo 和 SubStore 的覆写规则项目。当前由 `Alex-WU-Gen-9-png` 维护，主分支以 TypeScript 源码为准，发布时自动生成 JS 覆写脚本和静态 YAML 覆写文件。

本项目主要面向 Mihomo 系客户端和 SubStore，不建议用于 Stash。

## 特性

- 提供 JS 动态覆写脚本，支持通过 URL hash 传入功能参数。
- 按订阅节点自动识别国家/地区，只生成实际可用的地区策略组。
- 默认使用黑名单模式。海外 AI、已知受限服务走代理，其余流量直连。白名单模式提供按业务切换的策略组。
- 支持 `load-balance`、`url-test`、手动选择、低倍率节点、链式代理落地节点等代理组模式。
- 支持完整配置输出、FakeIP/RedirHost、TUN、局域网透明代理辅助配置、默认双栈、QUIC、DNS 泄漏保护及 STUN/TURN 防护。
- 发布流程自动生成 `convert.js`、`convert.min.js`、`yamls/` 和 `manifest.json`，源码分支不直接提交构建产物。

## 快速使用

推荐使用 JS 动态覆写：

```text
https://cdn.jsdelivr.net/gh/Alex-WU-Gen-9-png/override-rules/convert.min.js
```

固定到指定正式版本：

```text
https://cdn.jsdelivr.net/gh/Alex-WU-Gen-9-png/override-rules@vX.Y.Z/convert.min.js
```

体验 preview 分支产物：

```text
https://raw.githubusercontent.com/Alex-WU-Gen-9-png/override-rules/refs/heads/preview/convert.min.js
```

常用示例：

```text
# 启用落地节点和负载均衡
https://cdn.jsdelivr.net/gh/Alex-WU-Gen-9-png/override-rules/convert.min.js#landing=true&loadbalance=true

# 输出完整配置，并设置 MetaXD 面板端口和密码
https://cdn.jsdelivr.net/gh/Alex-WU-Gen-9-png/override-rules/convert.min.js#full=true&panelport=9090&panelsecret=your-password

# 启用完整配置、TUN 和局域网透明代理辅助配置，并指定局域网 DNS 监听地址
https://cdn.jsdelivr.net/gh/Alex-WU-Gen-9-png/override-rules/convert.min.js#full=true&tun=true&lan=true&dnslisten=192.168.50.42:53

# 指定 HTTP/SOCKS 入站认证
https://cdn.jsdelivr.net/gh/Alex-WU-Gen-9-png/override-rules/convert.min.js#full=true&inboundauth=proxy%3Ayour-password

# 黑名单模式（默认）：代理海外 AI 和已知受限服务
https://cdn.jsdelivr.net/gh/Alex-WU-Gen-9-png/override-rules/convert.min.js#type=blacklist

# 恢复完整分类分流
https://cdn.jsdelivr.net/gh/Alex-WU-Gen-9-png/override-rules/convert.min.js#type=whitelist

# 使用 Clash Verge 动态节点组和默认黑名单
https://cdn.jsdelivr.net/gh/Alex-WU-Gen-9-png/override-rules/convert.min.js#profile=clash-verge
```

## 客户端说明

**SubStore**

在脚本操作中填入 JS 覆写链接。需要参数时，在链接末尾使用 `#key=value&key2=value2`，例如：

```text
https://cdn.jsdelivr.net/gh/Alex-WU-Gen-9-png/override-rules/convert.min.js#landing=true&loadbalance=true
```

**Clash Party/Sparkle**

可直接导入无参数 JS 覆写链接。Clash Party 不支持向脚本传参，如需使用参数，建议通过 SubStore 处理订阅后再导入客户端。

部分客户端默认会接管 DNS 和域名嗅探。如果出现覆写配置被客户端设置覆盖的情况，请检查客户端的 DNS、SNI/域名嗅探和外部资源配置。

**Clash Verge 系客户端**

如果客户端无法执行 JS 覆写脚本，可以改用发布产物中的静态 YAML 覆写文件。静态 YAML 无法根据真实订阅节点动态裁剪策略组，优先推荐 JS 动态覆写。

## 可选 URL 参数一览

当前 JS 动态覆写支持的完整参数如下。布尔参数支持 `true`/`false` 和 `1`/`0`，未传入参数时使用默认值。

| 参数 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `profile` | 空 | `clash-verge` 按订阅节点名称构建 Clash Verge 风格的代理组，使用同一套默认黑名单。搭配 `type=whitelist` 可载入历史 Clash Verge 规则。 |
| `type` | `blacklist` | `blacklist` 代理海外 AI 和已知受限服务，其余流量 `DIRECT`。`whitelist` 使用完整分类分流。 |
| `loadbalance` | `false` | 国家/地区节点使用 `load-balance`。优先级高于 `countryselect`。 |
| `countryselect` | `true` | 国家/地区节点使用手动选择；当 `loadbalance=false&countryselect=false` 时改用 `url-test`。 |
| `fallback` | `false` | 将国家/地区节点组改为 `fallback`，并移除全局「故障转移」组；`loadbalance=true` 时仍优先使用 `load-balance`。 |
| `landing` | `false` | 启用落地节点和前置代理组，用于链式代理场景。 |
| `ipv6` | `true` | 控制 Mihomo 的顶层 IPv6 支持，可显式关闭。 |
| `dnsipv6` / `dns_ipv6` | `true` | 独立控制 `dns.ipv6`，决定 DNS 是否返回 AAAA 记录。 |
| `full` | `false` | 输出完整 Mihomo 配置，适合纯内核启动。 |
| `keepalive` | `false` | 启用 TCP keep-alive。移动设备无明确需求时不建议开启。 |
| `fakeip` | `true` | DNS 增强模式使用 `fake-ip`；显式传 `false` 时使用 `redir-host`。 |
| `quic` | 黑名单 `true`，白名单 `false` | 是否允许 UDP 443/QUIC 流量按规则分流。 |
| `regex` | `false` | 国家/地区代理组使用 `include-all` + `filter`，由 Mihomo 运行时筛选节点。 |
| `tun` | `false` | 启用 TUN 模式，自动配置路由、DNS 劫持和接口探测。 |
| `lan` | `false` | 启用局域网透明代理辅助配置；与 `tun=true` 搭配时会启用 `auto-redirect`。 |
| `dnslisten` / `dns_listen` | `0.0.0.0:53` | `lan=true` 时写入 `dns.listen`；可指定为局域网地址，例如 `192.168.50.42:53`，避免 `0.0.0.0:53` 与系统 DNS 服务端口冲突。 |
| `inboundlan` / `inbound_lan` | `true` | 写入 `allow-lan`，控制 HTTP/SOCKS 等入站是否允许局域网访问；透明代理场景默认保持开启。 |
| `inboundbind` / `inbound_bind` | 自动 | 写入 `bind-address`；默认复用 `dnslisten` 的监听地址，若 `dnslisten` 为 `0.0.0.0`、`::` 或 `*` 则回退到 `127.0.0.1`，避免 HTTP/SOCKS 代理暴露到公网网卡。 |
| `inboundauth` / `inbound_auth` | 空 | 写入 HTTP/SOCKS 入站认证，格式为 `用户名:密码`；多个账号用英文逗号分隔，特殊字符请先 URL Encode。 |
| `threshold` | `0` | 国家/地区节点数小于该值时不显示对应地区组。 |
| `panelbind` / `panel_bind` | `127.0.0.1` | MetaXD 面板控制监听地址，仅在 `full=true` 时生效。 |
| `panelport` | `9999` | MetaXD 面板控制端口，仅在 `full=true` 时生效。 |
| `panelsecret` | 空 | MetaXD 面板访问密码，仅在 `full=true` 时生效；特殊字符请先 URL Encode。 |

旧的 `webrtc` 参数已弃用并停用。

导入后可在 Mihomo WebUI/GUI 为「AI服务」选择出口。白名单模式还提供「国内应用」等可切换的业务策略组。

## 默认黑名单

规则按以下顺序匹配。

1. 内网、连接检测、浙大和国内 AI 直连。DeepSeek、通义、国内版 Kimi 等按国内 AI 域名集分流。
2. 海外 AI 进入「AI服务」。覆盖 OpenAI/ChatGPT/Codex、Claude、Gemini、Copilot、Cursor、Perplexity 等常用服务，并补充 Apple Intelligence、ChatGPT 登录和 ChatGPT Voice 的 UDP 3478。Copilot 的 `api.github.com` 和 ChatGPT 使用的部分验证主机与普通服务共享，整台主机按 AI 优先处理。[海外 AI 域名集](https://github.com/v2fly/domain-list-community/blob/master/data/category-ai-!cn) · [ChatGPT 网络要求](https://help.openai.com/en/articles/9247338-network-recommendations-for-chatgpt-errors-on-web-and-apps) · [GitHub Copilot 端点](https://docs.github.com/en/copilot/reference/copilot-allowlist-reference)
3. 其余已知国内域名直连。海外 AI 先于国内通用域名集和受限域名集匹配。
4. `GEOSITE,gfw` 以及 Telegram 域名和 IP 进入通用代理组。CDN、下载和流媒体按具体域名匹配。
5. 剩余流量经 `MATCH,DIRECT` 使用系统路由。IPv6 可用时可直接使用原生 IPv6。

黑名单按目标分类，每次连接的速度或可达性由实际网络决定。代理出口不支持 UDP 时，已命中代理规则的 UDP 会被拒绝，客户端可按协议能力回落到 TCP。

海外 AI 的补充端点集中在 `ruleset/AIAdditional.list`。客户端通过 `AIAdditional` 规则集从仓库的 `main` 分支下载，每 24 小时尝试刷新。更新该文件即可更新规则内容。

## 策略组

默认黑名单提供「AI服务」「选择代理」及其节点选择组。白名单模式还提供下表中的业务策略组。

| 策略组 | 默认候选 | 用途 |
| :--- | :--- | :--- |
| `选择代理` | 自动选择、地区节点、低倍率节点、手动选择、`DIRECT` | 通用代理入口；未启用 `fallback=true` 时还包含全局「故障转移」组。 |
| `手动选择` | 全部节点 | 手动选择任意节点。 |
| `自动选择` | 默认代理候选 | `url-test` 自动测速。 |
| `故障转移` | 默认代理候选 | `fallback=false` 时生成的全局可用性兜底组；启用 `fallback=true` 后由各地区节点组分别承担。 |
| `低倍率节点` | 低倍率匹配节点 | 匹配 `0.x`、低倍率、省流、实验性等节点；仅有匹配节点或 `regex=true` 时生成。 |
| `前置代理` | 非落地节点 | `landing=true` 时生成，作为链式代理前置出口。 |
| `落地节点` | 落地节点 | `landing=true` 时生成，匹配家宽、商宽、星链、落地等节点。 |
| `广告拦截` | `REJECT`、`REJECT-DROP`、`DIRECT` | 广告规则。 |
| `隐私防护` | `REJECT`、`REJECT-DROP`、`DIRECT` | 隐私风险规则，例如 HTTPDNS、输入法回传等。 |
| `AI服务` | 通用代理候选 | OpenAI、Gemini、Claude、Copilot、Apple Intelligence 等。 |
| `海外流媒体` | 通用代理候选 | Netflix、YouTube、Disney+、Spotify、TikTok、Twitch 等。 |
| `香港媒体` / `台湾媒体` / `日本媒体` / `韩国媒体` | 对应地区优先，缺失时回退到邻近地区或通用候选 | 地区流媒体服务。 |
| `国内应用` | `DIRECT` 优先 | 国内应用、国内 CDN、Apple CN、Microsoft CN、Google Play CN 等可切换直连业务。 |
| `社交通讯` | 通用代理候选 | Telegram、X/Twitter、Facebook、Instagram、Discord、Reddit、Line 等。 |
| `开发服务` | 通用代理候选 | GitHub、GitLab、Docker、npm、PyPI、JetBrains、Vercel、Cloudflare 等。 |
| `平台与生产力` | 通用代理候选 | Apple、Microsoft、Google、OneDrive、Google Drive、Dropbox、Notion、Slack、Teams 等。 |
| `下载与静态资源` | 通用代理候选 | CDN、对象存储、软件下载、Steam 下载修正、PikPak 等。 |
| `游戏服务` | 通用代理候选 | Steam、Xbox、PlayStation、Nintendo、Epic、Blizzard、Riot、HoYoverse 等。 |
| `金融加密` | 通用代理候选 | 加密货币、交易所、PayPal、Stripe 等。 |
| `ZJU` | `DIRECT` 优先 | ZJU 域名、校园服务和 IP 认证学术资源。 |

私网、LAN、路由器、本地发现和连接检测使用 Mihomo 内置 `DIRECT`。校内域名、校内 IP 和学术资源统一使用 `ZJU.list`，黑名单模式走 `DIRECT`，白名单模式走「ZJU」策略组。

### 白名单的国内 IP 兜底

白名单模式先匹配各业务分类，再匹配 `GEOSITE,cn`、`GEOSITE,gfw` 和可触发 DNS 解析的 `GEOIP,cn`。国内 IP 兜底命中「国内应用」，剩余流量进入「选择代理」。

## 链式代理

启用链式代理：

```text
https://cdn.jsdelivr.net/gh/Alex-WU-Gen-9-png/override-rules/convert.min.js#landing=true
```

开启后会生成「前置代理」和「落地节点」两个策略组。「落地节点」会匹配节点名中包含「家宽」「家庭宽带」「商宽」「商业宽带」「星链」「Starlink」「落地」等关键词的节点；地区节点组会自动排除这些落地节点。

需要链式代理的节点应在订阅中配置 `dialer-proxy: "前置代理"`：

```yaml
proxies:
  - name: "香港 HGC NAT 商宽落地"
    type: ss
    server: example.com
    port: 6666
    cipher: aes-256-gcm
    password: goodpassword
    dialer-proxy: "前置代理"
```

## IPv6、TUN 与 LAN

IPv6 和 DNS AAAA 查询默认开启，TUN 自动探测出口接口。脚本保留订阅节点自带的出站设置，旧的 `ipv6interface` 参数已停用。节点使用 IPv6 字面量地址时，其 `/128` 仍会加入 TUN 路由排除列表。

`full=true` 会保留 `allow-lan: true`，以免影响路由器透明代理入站；但 HTTP/SOCKS 的 `bind-address` 默认不再使用 `*`。如果传入 `dnslisten=192.168.50.42:53`，脚本会默认把 `bind-address` 推导为 `192.168.50.42`；如果 `dnslisten` 仍是 `0.0.0.0:53` 这类泛监听地址，则回退为 `127.0.0.1`。

`lan=true` 会写入 `dns.listen`，默认值是 `0.0.0.0:53`。如果运行环境已有 `systemd-resolved`、dnsmasq、AdGuard Home 或其他 DNS 服务占用 53 端口，可以用 `dnslisten=192.168.50.42:53` 指定具体局域网地址，避免监听所有 IPv4 地址导致端口冲突，同时也让 HTTP/SOCKS 入站默认绑定到同一个内网地址。

如果使用 Clash Verge 系客户端，建议把本机专属的入站认证和监听地址放在本地覆写中：

```yaml
allow-lan: true
bind-address: 192.168.50.42
authentication:
  - "proxy:your-password"
external-controller: 127.0.0.1:9999
secret: your-panel-secret
```

当同时启用 `tun=true` 时，会额外写入 `auto-redirect: true`，并保留 `10.0.0.0/8` 进入 TUN 分流以兼容 ZJU 等内网访问。不会再排除整个 `fd00::/8`，以确保 `fd88:413:626:821::/64` fake-v6 地址能够进入 TUN；仅保留 Tailscale 使用的 `fd7a:115c:a1e0::/48` 例外。

## DNS 策略

黑名单、白名单和 Clash Verge 预设均启用 DNS 保护。TUN 接管 TCP/UDP 53 并启用严格路由。进入普通分流规则的 53、853 流量和已知的 DoH/HTTPDNS 域名会被拒绝。公网查询通过「选择代理」组以 UDP 发送到 `1.1.1.1:53` 和 `8.8.8.8:53`。Clash Verge 预设使用「Default Proxy」。公网解析依赖该策略组选定的出口支持 UDP。 [Mihomo DNS 文档](https://wiki.metacubex.one/en/config/dns/)

黑白名单和 Clash Verge 预设都把校内域名、国内 AI、`geosite:cn` 和 `WeChat` 规则集里的域名交给校内 DNS `10.10.0.21`、`10.10.2.21`。海外 AI 先于通用国内分类匹配，命中后走代理上的公网 DNS。两个清单重叠时，GFW 域名沿用黑名单的国内域名优先顺序。两个浙大校内域名与 `geosite:cn` 加入普通配置的 `fake-ip-filter`，返回真实地址。

普通配置的启动解析和代理节点域名也会发送到校内 DNS，Clash Verge 预设使用阿里 DoH 执行这两类查询。校内 DNS 能看到分配给它的查询，客户端到校内解析器之间使用明文 UDP。校内 DNS 在校外不可达时，命中校内策略的查询可能超时。

不再将整个 `rule-set:ZJU` 绑定到校内 DNS 或加入 FakeIP 过滤。该规则集包含校外学术资源；它们继续按 ZJU 路由规则分流，DNS 则按其他匹配策略或默认上游处理，若同时属于 `geosite:cn` 仍使用校内 DNS。DNS 范围与 ZJU 出站策略组独立。

`ipv6` 和 `dnsipv6` 分别控制内核 IPv6 和 DNS AAAA 查询。需要保留 IPv6 出站并关闭 AAAA 查询时可使用 `#dnsipv6=false`。

## WebRTC 与 STUN/TURN

两种分流模式在业务规则之前识别常见 STUN/TURN 域名及端口，包括 ChatGPT Voice 使用的 UDP 3478，并将它们交给「AI服务」。Clash Verge 的历史白名单预设使用原有「OpenAI」组。选定出口不支持 UDP 时，请求会被拒绝。手动将 AI 策略组切到 `DIRECT` 会让相关 WebRTC 流量直连。自建中继或任意端口的通话流量取决于规则能否识别目标。[WebRTC IP 地址处理规范](https://www.rfc-editor.org/rfc/rfc8828.html)

## GeoX 资源

本项目依赖 Loyalsoldier 的 GeoIP/GeoSite 数据。部分 Mihomo 客户端会覆盖默认资源链接，如需保持一致，可以在客户端外部资源设置中使用：

| 项目 | 链接 |
| :--- | :--- |
| GeoIP 数据库 | `https://cdn.jsdelivr.net/gh/Loyalsoldier/v2ray-rules-dat@release/geoip.dat` |
| GeoSite 数据库 | `https://cdn.jsdelivr.net/gh/Loyalsoldier/v2ray-rules-dat@release/geosite.dat` |
| MMDB 数据库 | `https://cdn.jsdelivr.net/gh/Loyalsoldier/geoip@release/Country.mmdb` |
| ASN 数据库 | `https://cdn.jsdelivr.net/gh/Loyalsoldier/geoip@release/GeoLite2-ASN.mmdb` |

## 静态 YAML 覆写

静态 YAML 适用于不支持执行 JS 覆写脚本的客户端。正式发布时会生成 `yamls/` 目录和 `manifest.json`。

获取 manifest：

```text
https://cdn.jsdelivr.net/gh/Alex-WU-Gen-9-png/override-rules/manifest.json
```

YAML 文件命名规则：

```text
config_lb-{0|1}_cs-{0|1}_fb-{0|1}_landing-{0|1}_ipv6-{0|1}_dnsipv6-{0|1}_full-{0|1}_keepalive-{0|1}_fakeip-{0|1}_quic-{0|1}_webrtc-{0|1}_tun-{0|1}_lan-{0|1}.yaml
```

示例：

```text
https://cdn.jsdelivr.net/gh/Alex-WU-Gen-9-png/override-rules/yamls/config_lb-0_cs-1_fb-0_landing-0_ipv6-1_dnsipv6-1_full-1_keepalive-0_fakeip-1_quic-1_webrtc-0_tun-0_lan-0.yaml
```

固定版本：

```text
https://cdn.jsdelivr.net/gh/Alex-WU-Gen-9-png/override-rules@vX.Y.Z/yamls/config_lb-0_cs-1_fb-0_landing-0_ipv6-1_dnsipv6-1_full-1_keepalive-0_fakeip-1_quic-1_webrtc-0_tun-0_lan-0.yaml
```

新增 `dnsipv6` 布尔组合，文件名增加 `_dnsipv6-{0|1}`；旧文件名不再生成，需要更新静态 YAML 引用。

生成器会固定传入 `regex=true`，因此静态 YAML 始终使用正则筛选模式，不受 JS 链接里的 `regex` 参数影响。CI 使用虚拟节点生成静态 YAML，无法像 JS 动态脚本那样根据真实订阅节点生成专属策略组。

静态 YAML 文件名只组合布尔参数；`dnslisten` 这类运行环境相关的字符串参数仅支持 JS 动态覆写。

静态文件名保留 `webrtc-0` 与 `webrtc-1` 以兼容旧链接，两者生成相同的 WebRTC 策略。

## 发布规则

- `main` 分支只维护源码、脚本和文档，不提交 `convert.js`、`convert.min.js` 或 `yamls/` 生成产物。
- 推送到 `main` 且改动命中 `src/**`、`scripts/**` 或 preview workflow 时，会自动构建并强推 `preview` 分支。
- 正式发布由维护者执行 `npm version patch`、`npm version minor` 或 `npm version major`。
- `.npmrc` 会让 `npm version` 创建 `src-vX.Y.Z` 源码标签。
- Release workflow 监听 `src-v*` 标签，构建产物，强推 `dist` 分支，并将 `vX.Y.Z` 产物标签指向 `dist` 上的构建提交。
- GitHub Release 使用 `vX.Y.Z` 标签创建，附带 `convert.js`、`convert.min.js` 和 `yamls.tar.gz`。

## 开发

安装依赖：

```bash
npm install
```

常用命令：

```bash
npm run typecheck
npm run lint
npm run build
npm run generate
npm run artifacts
```

修改核心逻辑时请优先编辑 `src/` 和 `scripts/yaml_generator/` 下的 TypeScript 源码。不要直接修改生成产物。

国内 IP 兜底的内核回归使用本机 Mihomo 可执行文件：

```bash
MIHOMO_BIN=/absolute/path/to/mihomo npm run test:routing
```

测试使用完整规则顺序、本地 DNS/HTTP 和自造 Geo 数据，验证 HTTP 嗅探后的国内 IP 兜底、国外兜底、显式业务分类以及 SIGHUP 重载；不启用 TUN，不改系统代理或路由，也不访问公网测试目标。未指定 `MIHOMO_BIN` 时会明确标为跳过，不代表内核回归通过。

## 自定义与贡献

- 自定义 Fork：阅读 [docs/HOW_TO_CUSTOMISE.md](docs/HOW_TO_CUSTOMISE.md)。
- 贡献代码：阅读 [docs/HOW_TO_CONTRIBUTE.md](docs/HOW_TO_CONTRIBUTE.md)。
- AI Agent：阅读 [AGENTS.md](AGENTS.md)。
