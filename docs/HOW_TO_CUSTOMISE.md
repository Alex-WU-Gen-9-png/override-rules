# 如何自定义专属覆写规则

本项目的设计初衷是提供一套高度灵活且开箱即用的 Mihomo/Substore 覆写规则。如果默认的代理组、分流规则或参数设定不满足你的需求，你可以轻松 Fork 本仓库并进行定制。

## Fork 并准备开发环境

首先，将本仓库 Fork 到你的 GitHub 账号下，然后克隆到本地：

```bash
git clone https://github.com/你的用户名/override-rules.git
cd override-rules
npm install
```

我们使用 TypeScript 进行源码管理，所有的核心逻辑都在 `src/` 目录中。**请务必不要直接修改根目录下的 `.js` 和 `.yaml` 产物文件**。

## 自定义默认的脚本参数

通过 URL 传递参数（如 `#fakeip=true`）可以控制脚本行为。可在 `src/args.ts` 中的 `FEATURE_FLAG_DEFAULTS` 调整项目默认值。

```typescript
// src/args.ts
const FEATURE_FLAG_DEFAULTS = {
    routingType: "blacklist", // 也可通过 type=whitelist 恢复完整分类分流
    loadBalance: false,
    countrySelect: true,
    landing: false,
    ipv6Enabled: true,
    dnsIPv6Enabled: true,
    fullConfig: false,
    keepAliveEnabled: false,
    fakeIPEnabled: true,
    quicEnabled: false, // 白名单默认值。黑名单默认允许 QUIC。
    webRTCEnabled: false,
    regexFilter: false,
    tunEnabled: false,
    lanEnabled: false,
    dnsListen: "0.0.0.0:53",
    inboundLanEnabled: true,
    inboundBindAddress: "127.0.0.1",
    inboundAuth: [],
    panelBindAddress: "127.0.0.1",
    countryThreshold: 0,
    panelPort: 9999,
    panelSecret: "",
} as const;
```

## 调整代理组

如果你需要调整生成的代理组（Proxy Groups），或需要添加新的国家/地区节点分组，请编辑 `src/constants.ts` 和 `src/proxy_groups.ts`。

默认黑名单把代理业务分给「AI服务」和通用代理组。白名单还提供「海外流媒体」「国内应用」「开发服务」等策略组。硬直连使用 Mihomo 内置 `DIRECT`。

**添加新的代理组名称：**

```typescript
// src/constants.ts
export const PROXY_GROUPS = {
    // ... 已有代理组 ...
    MY_CUSTOM_GROUP: "自定义代理组",
} as const;
```

**定义新的代理组：**

```ts
// src/proxy_groups.ts
const groups = [
    // ... 已有代理组 ...
    {
        name: PROXY_GROUPS.MY_CUSTOM_GROUP,
        icon: `图标链接`,
        type: "select",
        proxies: proxyGroupProxies, // 也可以自行定义候选项
    },
    // ... 已有代理组 ...
];
```

## 调整国家/地区匹配规则

脚本会根据`countriesMeta`自动生成实际存在的代理组，因此只需修改国家/地区元数据即可。

在 `src/constants.ts` 的 `countriesMeta` 中，你可以修改节点的正则匹配 `pattern` 以及代理组显示的 `icon`。`weight` 用于控制代理组在列表中的排序（越小越靠前）。

```typescript
// src/constants.ts
export const countriesMeta: Record<string, CountryMeta> = {
    // ...
    印度尼西亚: {
        pattern: "印尼|ID|Indonesia|🇮🇩",
        icon: "图标链接",
        weight: 0, // 示例：放在最前面
    },
};
```

## 自定义分流规则 (`rule-providers`和`rules`)

默认黑名单在 `src/rules.ts` 中维护。海外 AI 补充端点写入 `ruleset/AIAdditional.list`，每行一条 Mihomo classical 规则。客户端通过 `AIAdditional` provider 从 `main` 分支下载这份文件。首次发布改用 HTTP provider 的配置前，先确认规则文件可下载。其他需要代理的域名可在通用受限规则和 `MATCH,DIRECT` 之间加入精确的 `DOMAIN` 或 `DOMAIN-SUFFIX` 匹配，并用 `routeBlockedTraffic` 保留 UDP 处理。

若需要添加新的 Rule Provider（例如引入其他 GitHub 仓库或第三方链接的规则集），请优先在 `src/rule_catalog.ts` 中配置。`src/rule_providers.ts` 会从 catalog 自动生成 provider 表，`src/rules.ts` 会按阶段把 catalog 中的项目组装成 `RULE-SET` 规则。

```typescript
// src/rule_catalog.ts
catalogItem(
    "exampleProvider",
    {
        type: "http",
        behavior: "domain",
        format: "text",
        interval: 86400,
        url: "https://example.com/custom_rules.txt",
        path: "./ruleset/MyCustomProvider.txt",
    },
    PROXY_GROUPS.MY_CUSTOM_GROUP,
    "developer"
);
```

如果你只想直接维护 provider 对象，也可以使用 catalog helper 保持格式一致：

```typescript
httpProvider({
    behavior: "domain",
    format: "text",
    url: "https://example.com/custom_rules.txt",
    path: "./ruleset/MyCustomProvider.txt",
});
```

如果不想进入 catalog 的阶段组装，也可以在 `src/rules.ts` 中直接将流量分配至对应的代理组：

```typescript
// src/rules.ts
import { PROXY_GROUPS } from "./constants";

const baseRules = [
    // ... 其他规则 ...
    `RULE-SET,exampleProvider,${PROXY_GROUPS.MY_CUSTOM_GROUP}`,
    // 如果没有在 constants 中添加新代理组，也可以直接用 PROXY_GROUPS.SELECT 等
];
```

需要硬直连或硬拒绝时，请从 `src/constants.ts` 引入 `BUILTIN_DIRECT`、`BUILTIN_REJECT` 或 `BUILTIN_REJECT_DROP`，而不是新增一个可见的「直连」代理组。

### 使用 GeoSite 数据库

参考[v2fly/domain-list-community](https://github.com/v2fly/domain-list-community)仓库以获取你所需要的域名集合名称，并直接修改`src/rules.ts`即可。

```ts
const baseRules = [
    // ... 其他规则 ...
    `GEOSITE,CATEGORY-PORN,${PROXY_GROUPS.MY_CUSTOM_GROUP}`,    // 示例：添加成人内容集合，GeoSite 规则大小写不敏感。
    // 如果没有在 constants 中添加新代理组，也可以直接用现有的 PROXY_GROUPS.SELECT 等
];
```

## 5. 构建并使用你的定制脚本

在修改完成后，你可以先在本地运行构建命令来验证你的更改是否正确：

```bash
# 格式化并检查代码
npm run format
npm run lint:fix

# 本地验证构建产物（可选）
npm run artifacts
```

**重要**：本项目已经配置了 GitHub Actions 来自动处理构建和发布，所有的产物（包括 `.js` 脚本和 `.yaml` 配置文件）会被自动构建并部署到 `dist` 分支。因此，**请勿直接将本地生成的产物推送到主分支**。

请按照以下步骤发布并使用你的定制版本：

1. **启用 GitHub Actions**：由于你使用的是 Fork 后的仓库，请前往你仓库的 **Actions** 标签页，点击 "I understand my workflows, go ahead and enable them" 以启用自动化工作流。
2. **提交代码**：将你修改后的源码（如 `src/` 下的内容）提交并推送到你的 GitHub 仓库。
3. **触发发布**：通过创建并推送 Tag 来触发自动构建和发布。推荐使用以下命令自动增加版本号并推送 Tag：
   ```bash
   npm version patch
   ```
   > **注意**：由于 `package.json` 中配置了相关的生命周期钩子，上述命令会自动运行代码测试、更新版本号、生成更新日志（CHANGELOG），并将带有标签的提交推送至远程仓库以触发 CI 工作流。
4. **等待自动构建**：回到 GitHub 仓库的 Actions 页面，等待名为 "Release Artifacts" 的工作流执行完毕。该工作流会自动将编译压缩后的最终产物推送到 `dist` 分支。
5. **获取并使用定制脚本**：构建成功后，你可以通过 jsDelivr 引用指向 `dist` 分支的覆写脚本。例如，在 Substore 中配置如下链接（注意将“你的用户名”替换为实际的 GitHub 用户名）。

```text
https://cdn.jsdelivr.net/gh/你的用户名/override-rules@dist/convert.min.js
```

若不能接受 JSDelivr 的缓存和更新延迟，则直接使用 Github Raw 链接：

```text
https://raw.githubusercontent.com/你的用户名/override-rules/refs/heads/dist/convert.min.js
```
