import { PROXY_GROUPS } from "./constants";
import type { DnsConfig, SnifferConfig } from "./types";

// 显式指定出站，避免内核的 DNS 请求命中客户端的 53/DoH 拦截规则。
export const CAMPUS_DNS_SERVERS = ["udp://10.10.0.21#DIRECT", "udp://10.10.2.21#DIRECT"] as const;
const PUBLIC_DNS_SERVERS = ["udp://1.1.1.1", "udp://8.8.8.8"];
// 学术资源仍按 ZJU 分流，但只有校内域名强制使用校内 DNS 和真实地址。
const ZJU_CAMPUS_DOMAINS = ["+.zju.edu.cn", "+.zju6.edu.cn"];

export function publicDnsServers(outbound: string): string[] {
    return PUBLIC_DNS_SERVERS.map((server) => `${server}#${outbound}`);
}

export function buildNameserverPolicy(
    outbound: string,
    campusAliases: string[] = []
): NonNullable<DnsConfig["nameserver-policy"]> {
    const campusDns = [...CAMPUS_DNS_SERVERS];
    return {
        ...Object.fromEntries(
            [...ZJU_CAMPUS_DOMAINS, ...campusAliases].map((domain) => [domain, campusDns])
        ),
        "geosite:category-ai-cn": campusDns,
        "geosite:category-ai-!cn": publicDnsServers(outbound),
        "geosite:cn": campusDns,
        "rule-set:WeChat": campusDns,
    };
}

const LOCAL_DOMAIN_FAKE_IP_FILTER = [
    "+.lan",
    "+.local",
    "+.localdomain",
    "+.home",
    "+.home.arpa",
    "+.internal",
];

const NTP_FAKE_IP_FILTER = [
    "+.ntp.org",
    "+.ntp.org.cn",
    "ntp.aliyun.com",
    "ntp1.aliyun.com",
    "ntp2.aliyun.com",
    "ntp3.aliyun.com",
    "ntp4.aliyun.com",
    "ntp5.aliyun.com",
    "ntp6.aliyun.com",
    "ntp7.aliyun.com",
    "ntp.tencent.com",
    "ntp.ubuntu.com",
    "ntp.msn.cn",
    "ntp.msn.com",
    "ntp.ntsc.ac.cn",
    "ntp.zju.edu.cn",
    "time.apple.com",
    "time.cloudflare.com",
    "time.google.com",
    "time.microsoft.com",
    "time.nist.gov",
    "time.windows.com",
    "time1.cloud.tencent.com",
    "time2.cloud.tencent.com",
    "time3.cloud.tencent.com",
    "time4.cloud.tencent.com",
    "time5.cloud.tencent.com",
];

/**
 * 基础 fake-ip 过滤域名列表。
 * 这些域名返回真实 DNS 结果，出站仍由路由规则决定。
 */
const BASE_FAKE_IP_FILTER = [
    "geosite:cn",
    "geosite:private",
    "geosite:connectivity-check",
    ...ZJU_CAMPUS_DOMAINS,
    ...LOCAL_DOMAIN_FAKE_IP_FILTER,
    ...NTP_FAKE_IP_FILTER,
    "Mijia Cloud",
    "dlg.io.mi.com",
    "localhost.ptlogin2.qq.com",
    "+.icloud.com",
    "+.push.apple.com",
];

/**
 * 嗅探器配置。
 */
export const snifferConfig: SnifferConfig = {
    sniff: {
        TLS: {
            ports: [443, 8443],
        },
        HTTP: {
            ports: [80, "8080-8880"],
            "override-destination": true,
        },
        QUIC: {
            ports: [443, 8443],
        },
    },
    "override-destination": false,
    enable: true,
    "force-dns-mapping": true,
    "skip-domain": ["Mijia Cloud", "dlg.io.mi.com", "+.push.apple.com"],
};

/**
 * 构建 DNS 配置的输入参数类型。
 */
interface BuildDnsConfigInput {
    mode: "redir-host" | "fake-ip";
    dnsIPv6Enabled: boolean;
    lanEnabled: boolean;
    dnsListen: string;
    fakeIpFilter?: string[];
}

/**
 * 构建 Clash DNS 配置对象。
 * @param {BuildDnsConfigInput} params - 构建参数
 * @param {('redir-host'|'fake-ip')} params.mode - DNS 增强模式
 * @param {string[]=} params.fakeIpFilter - fake-ip 过滤域名列表（可选）
 * @returns {DnsConfig} DNS 配置对象
 */
function buildDnsConfig({
    mode,
    dnsIPv6Enabled,
    lanEnabled,
    dnsListen,
    fakeIpFilter,
}: BuildDnsConfigInput): DnsConfig {
    const config: DnsConfig = {
        enable: true,
        ...(lanEnabled ? { listen: dnsListen } : {}),
        ipv6: dnsIPv6Enabled,
        // Mihomo docs explicitly discourage combining prefer-h3 with respect-rules.
        "prefer-h3": false,
        "respect-rules": true,
        "enhanced-mode": mode,
        "proxy-server-nameserver": [...CAMPUS_DNS_SERVERS],
        "default-nameserver": [...CAMPUS_DNS_SERVERS],
        nameserver: publicDnsServers(PROXY_GROUPS.SELECT),
        "nameserver-policy": buildNameserverPolicy(PROXY_GROUPS.SELECT),
    };

    if (fakeIpFilter) {
        config["fake-ip-range"] = "198.18.0.1/16";
        config["fake-ip-range6"] = "fd88:413:626:821::/64";
        config["fake-ip-filter"] = fakeIpFilter;
    }

    return config;
}

/**
 * 构建 DNS 配置的输入参数类型（外部接口）。
 */
export interface BuildDnsInput {
    fakeIPEnabled: boolean;
    dnsIPv6Enabled: boolean;
    lanEnabled: boolean;
    dnsListen: string;
}

/**
 * 根据 fakeIP 和 IPv6 开关生成最终 DNS 配置。
 * @param {BuildDnsInput} params - 构建参数
 * @param {boolean} params.fakeIPEnabled - 是否启用 fake-ip 模式
 * @returns {DnsConfig} DNS 配置对象
 */
export function buildDns({
    fakeIPEnabled,
    dnsIPv6Enabled,
    lanEnabled,
    dnsListen,
}: BuildDnsInput): DnsConfig {
    if (fakeIPEnabled) {
        return buildDnsConfig({
            mode: "fake-ip",
            dnsIPv6Enabled,
            lanEnabled,
            dnsListen,
            fakeIpFilter: BASE_FAKE_IP_FILTER,
        });
    }
    return buildDnsConfig({ mode: "redir-host", dnsIPv6Enabled, lanEnabled, dnsListen });
}
