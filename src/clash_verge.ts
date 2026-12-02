import { getIPv6TunExclusions } from "./ipv6_nodes";
import { CLASH_VERGE_RULES } from "./clash_verge_rules";
import { BUILTIN_DIRECT, BUILTIN_REJECT, GEOX_URL, PROXY_GROUPS } from "./constants";
import { snifferConfig } from "./dns";
import { buildRules } from "./rules";
import { getBlacklistRuleProviders } from "./rule_providers";
import type { ClashConfig, DnsConfig, FeatureFlags, ProxyGroup, ProxyNode } from "./types";

const PROXY_TEST_URL = "http://www.gstatic.com/generate_204";
const DEFAULT_PROXY = "Default Proxy";

const GROUP_NAMES = [
    DEFAULT_PROXY,
    "Auto",
    "Express",
    "Google",
    "OpenAI",
    "Claude",
    "SpaceX",
    "Download",
    "US",
    "TW",
    "JP",
    "US Fixed IP",
    "TW Fixed IP",
    "JP Fixed IP",
    "SenseCore Cluster",
];

function unique(values: string[]): string[] {
    return [...new Set(values)];
}

function selectGroup(name: string, proxies: string[]): ProxyGroup {
    return {
        name,
        type: "select",
        proxies: unique(proxies.length > 0 ? proxies : [BUILTIN_DIRECT]),
    };
}

function urlTestGroup(
    name: string,
    proxies: string[],
    interval: number,
    tolerance = 100
): ProxyGroup {
    return {
        name,
        type: "url-test",
        url: PROXY_TEST_URL,
        interval,
        tolerance,
        proxies: unique(proxies.length > 0 ? proxies : [BUILTIN_DIRECT]),
    };
}

function fallbackGroup(name: string, proxies: string[], interval: number): ProxyGroup {
    return {
        name,
        type: "fallback",
        url: PROXY_TEST_URL,
        interval,
        tolerance: 100,
        proxies: unique(proxies.length > 0 ? proxies : [BUILTIN_DIRECT]),
    };
}

function buildGroups(proxies: ProxyNode[], blacklist: boolean): ProxyGroup[] {
    const nodeNames = proxies.map((proxy) => proxy.name).filter(Boolean);
    const nodeSet = new Set(nodeNames);
    const matchingNodes = (pattern: RegExp): string[] =>
        nodeNames.filter((name) => pattern.test(name));
    const captainNodes = matchingNodes(/^(?:新加坡|台湾)-Captain-独享$/i).concat(
        matchingNodes(/^台湾-captain专享$/i)
    );
    const usFixedNodes = matchingNodes(/^US-Fixed-\d+$/);
    const twFixedNodes = matchingNodes(/^TW-Fixed-\d+$/);
    const jpFixedNodes = matchingNodes(/^JP-Fixed-\d+$/);
    const usXNodes = matchingNodes(/^US-X1-\d+$/);
    const twXNodes = matchingNodes(/^TW-X1-\d+$/);
    const jpXNodes = matchingNodes(/^JP-X5-\d+$/);
    const tlsNodes = matchingNodes(/^TLS-T1-\d+$/);

    const autoNodes = matchingNodes(/^Fast-B[12]-\d+$/).concat(
        tlsNodes,
        usFixedNodes,
        twFixedNodes,
        jpFixedNodes
    );
    const expressNodes = matchingNodes(/^Balancer-B1-\d+$/).concat(usXNodes);
    const senseNodes = matchingNodes(/2SLAI/i);

    const groups: ProxyGroup[] = [
        urlTestGroup(
            "Auto",
            blacklist && autoNodes.length === 0
                ? nodeNames.length > 0
                    ? nodeNames
                    : [BUILTIN_REJECT]
                : autoNodes,
            180
        ),
        urlTestGroup("Express", expressNodes, 300),
        urlTestGroup("US", usXNodes, 300),
        urlTestGroup("TW", twXNodes, 300),
        urlTestGroup("JP", jpXNodes, 300),
        fallbackGroup("US Fixed IP", usFixedNodes, 120),
        fallbackGroup("TW Fixed IP", twFixedNodes, 120),
        fallbackGroup("JP Fixed IP", jpFixedNodes, 120),
    ].filter((group) => !blacklist || group.proxies?.[0] !== BUILTIN_DIRECT);
    const availableNames = new Set(blacklist ? groups.map(({ name }) => name) : GROUP_NAMES);
    const usable = (values: string[]): string[] =>
        unique(values).filter(
            (value) => value === BUILTIN_DIRECT || nodeSet.has(value) || availableNames.has(value)
        );

    groups.push(
        selectGroup(
            DEFAULT_PROXY,
            usable([
                "Auto",
                "Express",
                "US",
                "TW",
                "JP",
                "US Fixed IP",
                "TW Fixed IP",
                "JP Fixed IP",
                ...tlsNodes,
                ...usFixedNodes,
                ...twFixedNodes,
                ...jpFixedNodes,
                ...usXNodes,
                ...twXNodes,
                ...jpXNodes,
                ...captainNodes,
            ])
        )
    );
    if (blacklist) {
        groups.push(
            selectGroup(PROXY_GROUPS.AI_SERVICE, [
                ...usable(["US Fixed IP", "TW Fixed IP", "JP Fixed IP"]),
                DEFAULT_PROXY,
                ...usable(["US", "TW", "JP", ...captainNodes]),
            ])
        );
        return groups;
    }

    groups.push(
        selectGroup(
            "Google",
            usable([
                "US Fixed IP",
                "TW Fixed IP",
                "JP Fixed IP",
                "US",
                "TW",
                "JP",
                "Auto",
                ...usFixedNodes,
                ...twFixedNodes,
                ...jpFixedNodes,
                ...captainNodes,
            ])
        ),
        selectGroup(
            "OpenAI",
            usable([
                "US Fixed IP",
                "TW Fixed IP",
                "JP Fixed IP",
                "US",
                "TW",
                "JP",
                "Auto",
                ...usFixedNodes,
                ...twFixedNodes,
                ...jpFixedNodes,
                ...captainNodes,
            ])
        ),
        selectGroup(
            "Claude",
            usable([
                "US Fixed IP",
                "TW Fixed IP",
                "JP Fixed IP",
                "US",
                "TW",
                "JP",
                "Auto",
                ...usFixedNodes,
                ...twFixedNodes,
                ...jpFixedNodes,
                ...captainNodes,
            ])
        ),
        selectGroup(
            "SpaceX",
            usable([
                DEFAULT_PROXY,
                "US Fixed IP",
                "TW Fixed IP",
                "JP Fixed IP",
                "US",
                "TW",
                "JP",
                "Auto",
                ...usFixedNodes,
                ...twFixedNodes,
                ...jpFixedNodes,
                ...captainNodes,
            ])
        ),
        selectGroup("Download", usable([...usXNodes, BUILTIN_DIRECT, ...captainNodes])),
        selectGroup("SenseCore Cluster", senseNodes)
    );

    return groups;
}

const CLASH_VERGE_DNS: Omit<DnsConfig, "ipv6"> = {
    enable: true,
    "prefer-h3": false,
    "enhanced-mode": "fake-ip",
    "fake-ip-range": "198.18.0.1/16",
    "fake-ip-range6": "fd88:413:626:821::/64",
    listen: "0.0.0.0:23453",
    "default-nameserver": ["119.29.29.29", "114.114.114.114", "223.5.5.5"],
    nameserver: [
        "119.29.29.29",
        "114.114.114.114",
        "223.5.5.5",
        "https://223.5.5.5/dns-query",
        "https://dns.alidns.com/dns-query",
        "https://doh.pub/dns-query",
    ],
    "fake-ip-filter": [
        "*.lan",
        "*.local",
        "+.miwifi.com",
        "+.docker.io",
        "+.market.xiaomi.com",
        "+.push.apple.com",
        "+.zju.edu.cn",
        "+.zju.edu",
        "+.yunazju.fun",
    ],
    "nameserver-policy": {
        "+.zju.edu.cn": "system",
        "+.zju.edu": "system",
        "+.yunazju.fun": "system",
    },
};

export function buildClashVergeConfig(
    config: ClashConfig,
    {
        routingType,
        quicEnabled,
        ipv6Enabled,
        dnsIPv6Enabled,
    }: Pick<FeatureFlags, "routingType" | "quicEnabled" | "ipv6Enabled" | "dnsIPv6Enabled">
): ClashConfig {
    const blacklist = routingType === "blacklist";
    const dns = { ...CLASH_VERGE_DNS, ipv6: dnsIPv6Enabled };
    const rules = blacklist
        ? buildRules({
              routingType,
              quicEnabled,
              webRTCEnabled: false,
              blacklistProxyTarget: DEFAULT_PROXY,
          })
        : [...CLASH_VERGE_RULES];

    return {
        ...config,
        mode: "rule",
        ipv6: ipv6Enabled,
        "allow-lan": false,
        "log-level": "warning",
        "unified-delay": true,
        profile: { ...(config.profile ?? {}), "store-selected": true, "store-fake-ip": true },
        dns,
        tun: {
            enable: true,
            stack: "gvisor",
            device: "Mihomo_Tun",
            "route-exclude-address": getIPv6TunExclusions(config.proxies),
            "dns-hijack": ["any:53"],
            mtu: 1420,
            "auto-route": true,
            "strict-route": false,
            "auto-detect-interface": true,
        },
        "proxy-groups": buildGroups(config.proxies ?? [], blacklist),
        ...(blacklist && {
            "rule-providers": getBlacklistRuleProviders(rules, dns),
            sniffer: snifferConfig,
            "geodata-mode": true,
            "geox-url": GEOX_URL,
        }),
        rules,
    };
}
