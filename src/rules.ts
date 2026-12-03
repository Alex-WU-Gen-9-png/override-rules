import { BUILTIN_DIRECT, BUILTIN_REJECT, PROXY_GROUPS } from "./constants";
import { ruleCatalog, type RuleStage } from "./rule_catalog";
import type { RoutingType } from "./types";

const WEBRTC_MATCHERS = [
    "GEOSITE,category-stun",
    String.raw`DOMAIN-REGEX,(?:^|\.)(?:stuns?|turns?)(?:[0-9]+|-[a-z0-9-]+)?(?:\.|$)`,
    "DST-PORT,3478-3481/5349-5350/19302-19309",
];

const DNS_PROTECTION_RULES = [
    `DST-PORT,53,${BUILTIN_REJECT}`,
    `DST-PORT,853,${BUILTIN_REJECT}`,
    `GEOSITE,category-doh,${BUILTIN_REJECT}`,
    `GEOSITE,category-httpdns-cn,${BUILTIN_REJECT}`,
];

const NTP_UDP_DIRECT_RULE = `AND,((DST-PORT,123),(NETWORK,UDP)),${BUILTIN_DIRECT}`;
const AGENTFN_DIRECT_RULE = `DOMAIN-SUFFIX,agentfn.io-vii.com,${BUILTIN_DIRECT}`;

const STEAM_P2P_UDP_PORTS = [
    4379, 4380, 27014, 27015, 27016, 27017, 27018, 27019, 27020, 27021, 27022, 27023, 27024, 27025,
    27026, 27027, 27028, 27029, 27030,
];

const STEAM_P2P_UDP_RULES = STEAM_P2P_UDP_PORTS.map(
    (port) => `AND,((DST-PORT,${port}),(NETWORK,UDP)),${PROXY_GROUPS.GAME}`
);

function buildRuleSetRules(stage: RuleStage, rejectUnsupportedUdp = false): string[] {
    return ruleCatalog
        .filter((item) => item.stage === stage)
        .flatMap(({ name, target }) =>
            rejectUnsupportedUdp
                ? routeBlockedTraffic(`RULE-SET,${name}`, target)
                : [`RULE-SET,${name},${target}`]
        );
}

const LOCAL_DIRECT_RULES = [
    `GEOSITE,private,${BUILTIN_DIRECT}`,
    `GEOSITE,connectivity-check,${BUILTIN_DIRECT}`,
    AGENTFN_DIRECT_RULE,
    `GEOIP,private,${BUILTIN_DIRECT},no-resolve`,
];

const DOMESTIC_PLATFORM_RULES = [
    `GEOSITE,google-play@cn,${PROXY_GROUPS.DOMESTIC_SERVICES}`,
    `GEOSITE,microsoft@cn,${PROXY_GROUPS.DOMESTIC_SERVICES}`,
];

const OVERSEAS_AI_MATCHER = "GEOSITE,category-ai-!cn";

const OVERSEAS_MEDIA_RULES = [
    `GEOSITE,youtube,${PROXY_GROUPS.OVERSEAS_MEDIA}`,
    `GEOSITE,netflix,${PROXY_GROUPS.OVERSEAS_MEDIA}`,
    `GEOIP,netflix,${PROXY_GROUPS.OVERSEAS_MEDIA},no-resolve`,
    `GEOSITE,spotify,${PROXY_GROUPS.OVERSEAS_MEDIA}`,
];

const TW_MEDIA_RULES = [`GEOSITE,bahamut,${PROXY_GROUPS.TW_MEDIA}`];

const DOMESTIC_SERVICE_RULES = [`GEOSITE,bilibili,${PROXY_GROUPS.DOMESTIC_SERVICES}`];

const SOCIAL_MATCHERS = [
    ["GEOSITE,telegram", false],
    ["GEOIP,telegram", true],
    ["GEOSITE,twitter", false],
] as const;

const DEVELOPER_RULES = [`GEOSITE,github,${PROXY_GROUPS.DEVELOPER}`];

const PRODUCTIVITY_RULES = [
    `GEOSITE,apple,${PROXY_GROUPS.PRODUCTIVITY}`,
    `GEOSITE,microsoft,${PROXY_GROUPS.PRODUCTIVITY}`,
    `GEOSITE,google,${PROXY_GROUPS.PRODUCTIVITY}`,
];

const DOWNLOAD_RULES = [`GEOSITE,pikpak,${PROXY_GROUPS.DOWNLOAD_STATIC}`];

const GAME_RULES = [`GEOSITE,xbox,${PROXY_GROUPS.GAME}`];

// 仅在显式分类之后解析未分类域名，补上嗅探/FakeIP 场景中缺失的国内目标 IP。
// CN 域名兜底也位于业务分类之后；GFW 优先于可解析的 CN IP 兜底。
const CN_DOMAIN_RULE = `GEOSITE,cn,${PROXY_GROUPS.DOMESTIC_SERVICES}`;
const CN_IP_RULE = `GEOIP,cn,${PROXY_GROUPS.DOMESTIC_SERVICES}`;
const GFW_MATCHER = "GEOSITE,gfw";

function routeBlockedTraffic(matcher: string, target: string, noResolve = false): string[] {
    const suffix = noResolve ? ",no-resolve" : "";
    // Mihomo 会跳过不支持 UDP 的出站，拒绝规则防止流量绕过指定策略。
    return [`${matcher},${target}${suffix}`, `${matcher},${BUILTIN_REJECT}${suffix}`];
}

export function buildPrivacyRules(aiTarget: string = PROXY_GROUPS.AI_SERVICE): string[] {
    return [
        ...DNS_PROTECTION_RULES,
        ...WEBRTC_MATCHERS.flatMap((matcher) => routeBlockedTraffic(matcher, aiTarget)),
    ];
}

function buildClassifiedRules(fullTemplate: boolean): string[] {
    const overseasAi = PROXY_GROUPS.AI_SERVICE;
    const social = PROXY_GROUPS.SOCIAL;
    return [
        ...LOCAL_DIRECT_RULES,
        ...buildRuleSetRules("hardDirect"),
        ...(fullTemplate
            ? [
                  ...buildRuleSetRules("guard"),
                  ...buildRuleSetRules("ai"),
                  `${OVERSEAS_AI_MATCHER},${overseasAi}`,
              ]
            : [
                  `GEOSITE,category-ai-cn,${PROXY_GROUPS.DOMESTIC_SERVICES}`,
                  ...routeBlockedTraffic(OVERSEAS_AI_MATCHER, overseasAi),
                  ...buildRuleSetRules("sharedAI", true),
                  ...buildRuleSetRules("ai", true),
                  ...STEAM_P2P_UDP_RULES,
              ]),
        ...buildRuleSetRules("overseasMedia"),
        ...OVERSEAS_MEDIA_RULES,
        ...(fullTemplate
            ? [
                  ...buildRuleSetRules("hkMedia"),
                  ...buildRuleSetRules("twMedia"),
                  ...TW_MEDIA_RULES,
                  ...buildRuleSetRules("jpMedia"),
                  ...buildRuleSetRules("krMedia"),
              ]
            : []),
        ...DOMESTIC_PLATFORM_RULES,
        ...buildRuleSetRules("domestic"),
        ...DOMESTIC_SERVICE_RULES,
        ...buildRuleSetRules("social", !fullTemplate),
        ...SOCIAL_MATCHERS.flatMap(([matcher, noResolve]) =>
            fullTemplate
                ? [`${matcher},${social}${noResolve ? ",no-resolve" : ""}`]
                : routeBlockedTraffic(matcher, social, noResolve)
        ),
        ...buildRuleSetRules("developer"),
        ...DEVELOPER_RULES,
        ...(fullTemplate ? [...buildRuleSetRules("productivity"), ...PRODUCTIVITY_RULES] : []),
        ...buildRuleSetRules("download"),
        ...DOWNLOAD_RULES,
        ...buildRuleSetRules("game"),
        ...GAME_RULES,
        ...buildRuleSetRules("finance"),
        CN_DOMAIN_RULE,
        ...(fullTemplate
            ? [`${GFW_MATCHER},${PROXY_GROUPS.SELECT}`]
            : routeBlockedTraffic(GFW_MATCHER, PROXY_GROUPS.SELECT)),
        CN_IP_RULE,
    ];
}

/**
 * 构建最终的规则列表。
 *
 * @param {Object} params - 构建参数
 * @param {RoutingType} params.routingType - 黑白名单共用业务分类，full 使用完整模板
 * @param {boolean} params.quicEnabled - 是否启用 QUIC（如未启用会插入 UDP:443 拦截规则）
 * @returns {string[]} 规则字符串数组
 */
export function buildRules({
    routingType,
    quicEnabled,
}: {
    routingType: RoutingType;
    quicEnabled: boolean;
}): string[] {
    const ruleList: string[] = [...buildPrivacyRules(), NTP_UDP_DIRECT_RULE];
    if (!quicEnabled) {
        ruleList.push(`AND,((DST-PORT,443),(NETWORK,UDP)),${BUILTIN_REJECT}`);
    }
    const fullTemplate = routingType === "full";
    const fallback = routingType === "blacklist" ? BUILTIN_DIRECT : PROXY_GROUPS.SELECT;
    return [
        ...ruleList,
        ...(fullTemplate ? STEAM_P2P_UDP_RULES : []),
        ...buildClassifiedRules(fullTemplate),
        `MATCH,${fallback}`,
    ];
}
