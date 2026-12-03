export interface ScriptArgs {
    type?: string;
    profile?: string;
    loadbalance?: string;
    countryselect?: string;
    fallback?: string;
    landing?: string;
    ipv6?: string;
    dnsipv6?: string;
    /** @deprecated Use dnsipv6. */
    dns_ipv6?: string;
    full?: string;
    keepalive?: string;
    fakeip?: string;
    quic?: string;
    /** @deprecated STUN/TURN always follows the AI policy now. */
    webrtc?: string;
    regex?: string;
    threshold?: string;
    tun?: string;
    lan?: string;
    dnslisten?: string;
    /** @deprecated Use dnslisten. */
    dns_listen?: string;
    inboundlan?: string;
    /** @deprecated Use inboundlan. */
    inbound_lan?: string;
    bind?: string;
    /** @deprecated Use bind. */
    inboundbind?: string;
    /** @deprecated Use bind. */
    inbound_bind?: string;
    inboundauth?: string;
    /** @deprecated Use inboundauth. */
    inbound_auth?: string;
    /** @deprecated Use bind. */
    panelbind?: string;
    /** @deprecated Use bind. */
    panel_bind?: string;
    panelport?: string;
    panelsecret?: string;
}

export type RoutingType = "blacklist" | "whitelist" | "full";

export interface FeatureFlags {
    routingType: RoutingType;
    loadBalance: boolean;
    countrySelect: boolean;
    fallbackEnabled: boolean;
    landing: boolean;
    ipv6Enabled: boolean;
    dnsIPv6Enabled: boolean;
    fullConfig: boolean;
    keepAliveEnabled: boolean;
    fakeIPEnabled: boolean;
    quicEnabled: boolean;
    regexFilter: boolean;
    countryThreshold: number;
    tunEnabled: boolean;
    lanEnabled: boolean;
    dnsListen: string;
    inboundLanEnabled: boolean;
    inboundBindAddress: string;
    inboundAuth: string[];
    panelBindAddress: string;
    panelPort: number;
    panelSecret: string;
}

export interface ProxyNode {
    name: string;
    type?: string;
    server?: string;
    port?: number;
    "ip-version"?: "dual" | "ipv4" | "ipv6" | "ipv4-prefer" | "ipv6-prefer";
    "interface-name"?: string;
    [key: string]: unknown;
}

export type ProxyGroupType = "select" | "url-test" | "load-balance" | "fallback";

export type LoadBalanceStrategy = "sticky-sessions" | "consistent-hashing" | "round-robin";

export interface BaseProxyGroup {
    name: string;
    icon?: string;
    proxies?: string[];
    "include-all"?: boolean;
    filter?: string;
    "exclude-filter"?: string;
}

export interface SelectProxyGroup extends BaseProxyGroup {
    type: "select";
}

export interface UrlTestProxyGroup extends BaseProxyGroup {
    type: "url-test";
    url: string;
    interval: number;
    tolerance: number;
}

export interface LoadBalanceProxyGroup extends BaseProxyGroup {
    type: "load-balance";
    url: string;
    interval: number;
    tolerance: number;
    strategy: LoadBalanceStrategy;
}

export interface FallbackProxyGroup extends BaseProxyGroup {
    type: "fallback";
    url: string;
    interval: number;
    tolerance: number;
}

export type ProxyGroup =
    | SelectProxyGroup
    | UrlTestProxyGroup
    | LoadBalanceProxyGroup
    | FallbackProxyGroup;

export interface SnifferProtocolConfig {
    ports: Array<number | string>;
    "override-destination"?: boolean;
}

export interface SnifferConfig {
    sniff: {
        TLS?: SnifferProtocolConfig;
        HTTP?: SnifferProtocolConfig;
        QUIC?: SnifferProtocolConfig;
    };
    "override-destination": boolean;
    enable: boolean;
    "force-dns-mapping": boolean;
    "skip-domain": string[];
}

export interface TunConfig {
    enable: boolean;
    stack: "gvisor" | "system" | "mixed";
    device: string;
    "route-exclude-address"?: string[];
    "dns-hijack": string[];
    mtu: number;
    "auto-route"?: boolean;
    "auto-redirect"?: boolean;
    "auto-detect-interface"?: boolean;
    "strict-route"?: boolean;
}

export interface DnsConfig {
    enable: boolean;
    listen?: string;
    ipv6: boolean;
    "prefer-h3": boolean;
    "respect-rules"?: boolean;
    "enhanced-mode": "redir-host" | "fake-ip";
    "default-nameserver": string[];
    nameserver: string[];
    fallback?: string[];
    "proxy-server-nameserver"?: string[];
    "nameserver-policy"?: Record<string, string | string[]>;
    "fake-ip-filter"?: string[];
    "fake-ip-range"?: string;
    "fake-ip-range6"?: string;
}

export type RuleProviderType = "http" | "file";
export type RuleProviderBehavior = "domain" | "classical" | "ipcidr";
export type RuleProviderFormat = "mrs" | "text" | "yaml";

export interface RuleProvider {
    type: RuleProviderType;
    behavior: RuleProviderBehavior;
    format: RuleProviderFormat;
    interval: number;
    url: string;
    path: string;
}

export interface GeoxUrl {
    geoip?: string;
    geosite?: string;
    mmdb?: string;
    asn?: string;
}

export interface ClashProfile {
    "store-selected"?: boolean;
    "store-fake-ip"?: boolean;
}

export interface ClashConfig {
    proxies?: ProxyNode[];
    "proxy-groups"?: ProxyGroup[];
    rules?: string[];
    "rule-providers"?: Record<string, RuleProvider>;
    dns?: DnsConfig;
    sniffer?: SnifferConfig;
    tun?: TunConfig;
    "geodata-mode"?: boolean;
    "geox-url"?: GeoxUrl;
    "mixed-port"?: number;
    "redir-port"?: number;
    "tproxy-port"?: number;
    "allow-lan"?: boolean;
    "bind-address"?: string;
    authentication?: string[];
    ipv6?: boolean;
    mode?: "rule" | "global" | "direct";
    "unified-delay"?: boolean;
    "tcp-concurrent"?: boolean;
    "find-process-mode"?: "off" | "strict" | "always";
    "log-level"?: "info" | "warning" | "error" | "debug" | "silent";
    "geodata-loader"?: "standard" | "memconservative";
    "external-controller"?: string;
    "external-ui"?: string;
    "external-ui-name"?: string;
    "external-ui-url"?: string;
    secret?: string;
    "disable-keep-alive"?: boolean;
    profile?: ClashProfile;
}

export interface CountryMeta {
    weight?: number;
    pattern: string;
    icon: string;
}

export interface CountryInfoItem {
    country: string;
    nodes: string[];
}

export interface CaseInsensitiveNodeMatcher {
    source: string;
    regex: RegExp;
    pattern: string;
}

export interface BaseLists {
    defaultSelector: string[];
    defaultFallback: string[];
    frontProxySelector: string[];
}

export interface BuildBaseListsInput {
    landing: boolean;
    lowCostNodes: string[];
    countryGroupNames: string[];
    nonLandingNodes: string[];
    regexFilter: boolean;
    fallbackEnabled: boolean;
}

export interface BuildCountryProxyGroupsInput {
    countries: string[];
    landing: boolean;
    loadBalance: boolean;
    countrySelect: boolean;
    fallbackEnabled: boolean;
    regexFilter: boolean;
    countryInfo: CountryInfoItem[];
}

export interface BuildProxyGroupsInput {
    routingType: RoutingType;
    landing: boolean;
    regexFilter: boolean;
    fallbackEnabled: boolean;
    countryProxyGroups: ProxyGroup[];
    lowCostNodes: string[];
    landingNodes: string[];
    defaultSelector: string[];
    defaultFallback: string[];
    frontProxySelector: string[];
}
