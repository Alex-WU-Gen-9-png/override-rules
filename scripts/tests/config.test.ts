import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { buildSync } from "esbuild";
import { buildFeatureFlags } from "../../src/args";
import type { ClashConfig } from "../../src/types";

const code = buildSync({
    entryPoints: ["src/main.ts"],
    bundle: true,
    write: false,
    platform: "neutral",
    format: "iife",
}).outputFiles[0].text;

function generate(args: Record<string, string>, input: ClashConfig = { proxies: [] }): ClashConfig {
    const sandbox = {
        $arguments: args,
        main: undefined as ((config: ClashConfig) => ClashConfig) | undefined,
    };
    vm.createContext(sandbox);
    vm.runInContext(code, sandbox);
    assert.ok(sandbox.main);
    return JSON.parse(JSON.stringify(sandbox.main(input))) as ClashConfig;
}

test("IPv6 outbound and DNS switches are independent in both DNS modes", () => {
    for (const fakeip of ["true", "false"]) {
        for (const ipv6 of ["true", "false"]) {
            for (const dnsipv6 of ["true", "false"]) {
                const config = generate({ full: "true", ipv6, dnsipv6, fakeip });
                assert.equal(config.ipv6, ipv6 === "true");
                assert.equal(config.dns?.ipv6, dnsipv6 === "true");
            }
        }
    }
    assert.equal(generate({}).ipv6, true);
    assert.equal(generate({}).dns?.ipv6, true);
    assert.equal(buildFeatureFlags({ dns_ipv6: "true" }).dnsIPv6Enabled, true);
    assert.equal(buildFeatureFlags({ dnsipv6: "false", dns_ipv6: "true" }).dnsIPv6Enabled, false);
});

test("TUN keeps the Tailscale prefix while preserving IPv6 node settings", () => {
    const proxies = [
        { name: "IPv6 DDNS", server: "edge-v6.example.com", type: "socks5" },
        { name: "US literal", server: "[2001:db8::1]", type: "socks5" },
        {
            name: "JP explicit",
            server: "example.com",
            type: "socks5",
            "ip-version": "ipv4" as const,
        },
    ];
    for (const profile of ["", "clash-verge"]) {
        const config = generate({ profile, tun: "true", ipv6interface: "unused0" }, { proxies });
        assert.deepEqual(config.proxies, proxies);
        assert.ok(config.tun?.["auto-detect-interface"]);
        assert.deepEqual(
            config.tun?.["route-exclude-address"],
            profile
                ? undefined
                : [
                      "10.0.0.0/8",
                      "172.16.0.0/12",
                      "100.64.0.0/10",
                      "192.168.0.0/16",
                      "fd7a:115c:a1e0::/48",
                  ]
        );
        assert.equal(config.ipv6, true);
        assert.equal(config.dns?.ipv6, true);
    }
    assert.deepEqual(generate({ tun: "true", lan: "true" }).tun?.["route-exclude-address"], [
        "172.16.0.0/12",
        "100.64.0.0/10",
        "192.168.0.0/16",
        "fd7a:115c:a1e0::/48",
    ]);
});

test("campus DNS policy is independent of the default fake-IP filter", () => {
    const config = generate({});
    const dns = config.dns;
    assert.ok(dns);
    for (const domain of ["+.zju.edu.cn", "+.zju6.edu.cn"]) {
        assert.deepEqual(dns["nameserver-policy"]?.[domain], [
            "udp://10.10.0.21#DIRECT",
            "udp://10.10.2.21#DIRECT",
        ]);
    }
    assert.equal(dns["nameserver-policy"]?.["rule-set:ZJU"], undefined);
    assert.deepEqual(dns["fake-ip-filter"], [
        "geosite:private",
        "geosite:connectivity-check",
        "+.lan",
        "+.local",
        "+.localdomain",
        "+.home",
        "+.home.arpa",
        "+.internal",
        "Mijia Cloud",
        "dlg.io.mi.com",
        "localhost.ptlogin2.qq.com",
        "+.icloud.com",
    ]);
});

test("domestic DNS uses campus upstreams and overseas AI wins over broad CN matches", () => {
    const campus = ["udp://10.10.0.21#DIRECT", "udp://10.10.2.21#DIRECT"];
    for (const type of ["blacklist", "whitelist", "full"]) {
        for (const profile of ["", "clash-verge"]) {
            const config = generate({ type, profile });
            const policy = config.dns?.["nameserver-policy"];
            assert.ok(policy);
            for (const selector of [
                "+.zju.edu.cn",
                "+.zju6.edu.cn",
                "rule-set:WeChat",
                "geosite:category-ai-cn",
                "geosite:cn",
            ]) {
                assert.deepEqual(policy[selector], campus);
            }
            assert.deepEqual(policy["geosite:category-ai-!cn"], config.dns?.nameserver);
            assert.deepEqual(
                Object.keys(policy).filter((key) => key.startsWith("geosite:")),
                ["geosite:category-ai-cn", "geosite:category-ai-!cn", "geosite:cn"]
            );
            assert.equal(policy["rule-set:Tencent"], undefined);
            assert.equal(policy["+.wechatos.net"], undefined);
            assert.equal(
                config["rule-providers"]?.Tencent?.type,
                type === "full" && profile ? undefined : "http"
            );
            assert.equal(config["rule-providers"]?.WeChat?.type, "http");
            assert.deepEqual(
                config.rules?.filter((rule) => rule.startsWith("RULE-SET,WeChat,")),
                type === "full" && profile ? [] : ["RULE-SET,WeChat,国内应用"]
            );
        }
    }
});

test("DNS and WebRTC guards run before business routing for all modes and profiles", () => {
    for (const type of ["blacklist", "whitelist", "full"]) {
        for (const profile of ["", "clash-verge"]) {
            const config = generate({ type, profile });
            const rules = config.rules ?? [];
            assert.deepEqual(rules.slice(0, 4), [
                "DST-PORT,53,REJECT",
                "DST-PORT,853,REJECT",
                "GEOSITE,category-doh,REJECT",
                "GEOSITE,category-httpdns-cn,REJECT",
            ]);
            const aiTarget = profile && type === "full" ? "OpenAI" : "AI服务";
            const dnsTarget = profile ? "Default Proxy" : "选择代理";
            for (const matcher of [
                "GEOSITE,category-stun",
                "DST-PORT,3478-3481/5349-5350/19302-19309",
            ]) {
                const index = rules.indexOf(`${matcher},${aiTarget}`);
                assert.ok(index >= 4 && index < 10);
                assert.equal(rules[index + 1], `${matcher},REJECT`);
            }
            assert.ok(
                !rules.some((rule) => rule.includes("(DST-PORT,443)") && rule.includes("IP-CIDR"))
            );
            assert.equal(config["rule-providers"]?.ChatGPTVoice, undefined);
            assert.deepEqual(config.tun?.["dns-hijack"], ["any:53", "tcp://any:53"]);
            assert.equal(config.tun?.["strict-route"], true);
            assert.deepEqual(config.dns?.nameserver, [
                `udp://1.1.1.1#${dnsTarget}`,
                `udp://8.8.8.8#${dnsTarget}`,
            ]);
            const bootstrap = profile
                ? ["https://223.5.5.5/dns-query#DIRECT"]
                : ["udp://10.10.0.21#DIRECT", "udp://10.10.2.21#DIRECT"];
            assert.deepEqual(config.dns?.["default-nameserver"], bootstrap);
            assert.deepEqual(config.dns?.["proxy-server-nameserver"], bootstrap);
            assert.deepEqual(generate({ type, profile, webrtc: "true" }), config);
        }
    }
});

test("deprecated underscore aliases still generate the same configuration", () => {
    const legacy = {
        full: "true",
        lan: "true",
        dns_ipv6: "false",
        dns_listen: "192.0.2.42:53",
        inbound_lan: "false",
        inbound_bind: "127.0.0.2",
        inbound_auth: "fixture:fixture",
        panel_bind: "127.0.0.3",
    };
    assert.deepEqual(
        generate(legacy),
        generate({
            full: "true",
            lan: "true",
            dnsipv6: "false",
            dnslisten: "192.0.2.42:53",
            inboundlan: "false",
            inboundbind: "127.0.0.2",
            inboundauth: "fixture:fixture",
            panelbind: "127.0.0.3",
        })
    );
});

test("bind supplies listener hosts while explicit DNS addresses take precedence", () => {
    const args = {
        full: "true",
        lan: "true",
        dnslisten: "192.0.2.42:53",
        panelport: "40404",
    };
    const legacy = { inboundbind: "127.0.0.2", panelbind: "127.0.0.3" };
    const defaultConfig = generate(args);
    assert.equal(defaultConfig["bind-address"], "192.0.2.42");
    assert.equal(defaultConfig["external-controller"], "127.0.0.1:40404");
    const legacyConfig = generate({ ...args, ...legacy });
    assert.equal(legacyConfig["bind-address"], "127.0.0.2");
    assert.equal(legacyConfig["external-controller"], "127.0.0.3:40404");

    for (const [bind, expectedHost] of [
        ["192.0.2.5", "192.0.2.5"],
        ["2001:db8::5", "[2001:db8::5]"],
        ["[2001:db8::5]", "[2001:db8::5]"],
    ]) {
        const config = generate({ ...args, ...legacy, bind });
        assert.equal(config["bind-address"], expectedHost);
        assert.equal(config["external-controller"], `${expectedHost}:40404`);
        assert.equal(config.dns?.listen, args.dnslisten);
        assert.equal(generate({ lan: "true", bind }).dns?.listen, `${expectedHost}:53`);
    }
    assert.equal(generate({ bind: "192.0.2.5" })["external-controller"], undefined);
    assert.equal(generate({ bind: "192.0.2.5" }).dns?.listen, undefined);
    assert.equal(generate({ lan: "true" }).dns?.listen, "0.0.0.0:53");
    assert.equal(
        generate({ lan: "true", bind: "192.0.2.5", dns_listen: "192.0.2.9:5353" }).dns?.listen,
        "192.0.2.9:5353"
    );
});

test("generated routing uses a single ZJU provider for campus domains and addresses", () => {
    for (const [args, target] of [
        [{}, "ZJU"],
        [{ profile: "clash-verge" }, "ZJU"],
        [{ type: "full" }, "ZJU"],
        [{ type: "whitelist" }, "ZJU"],
    ] as const) {
        const config = generate(args);
        assert.deepEqual(
            config.rules?.filter((rule) => rule.startsWith("RULE-SET,ZJU")),
            [`RULE-SET,ZJU,${target}`]
        );
        assert.equal(config["rule-providers"]?.ZJU?.type, "http");
        assert.equal(config["rule-providers"]?.ZJUInternal, undefined);
    }
});

test("the full template retains its original classifications and resolving CN fallback", () => {
    const rules = generate({ type: "full" }).rules ?? [];
    assert.deepEqual(rules.slice(-4), [
        "GEOSITE,cn,国内应用",
        "GEOSITE,gfw,选择代理",
        "GEOIP,cn,国内应用",
        "MATCH,选择代理",
    ]);
    for (const rule of [
        "RULE-SET,StaticResources,下载与静态资源",
        "RULE-SET,Steam,游戏服务",
        "RULE-SET,ADBlock,广告拦截",
    ]) {
        assert.ok(rules.slice(0, -4).includes(rule));
    }
});

test("type=full loads the complete template independently of full output", () => {
    assert.equal(buildFeatureFlags({ type: "full" }).routingType, "full");
    const config = generate({ type: "full" });
    assert.ok(config["proxy-groups"]?.some(({ name }) => name === "下载与静态资源"));
    assert.equal(config["rule-providers"]?.StaticResources?.type, "http");
    assert.ok(config.rules?.includes("RULE-SET,StaticResources,下载与静态资源"));
    assert.equal(config.rules?.at(-1), "MATCH,选择代理");
    assert.equal(config["mixed-port"], undefined);
    assert.equal(generate({ type: "full", full: "true" })["mixed-port"], 7890);

    const clashVerge = generate({ profile: "clash-verge", type: "full" });
    assert.ok(clashVerge.rules?.includes("DOMAIN-SUFFIX,jsdelivr.net,Default Proxy"));
    assert.equal(clashVerge.rules?.at(-1), "MATCH,Default Proxy");
});

test("blacklist and whitelist share nine business groups and differ only in MATCH", () => {
    const expectedGroups = [
        "AI服务",
        "国内应用",
        "ZJU",
        "开发服务",
        "下载与静态资源",
        "社交通讯",
        "海外流媒体",
        "游戏服务",
        "金融加密",
    ];
    const fullOnlyGroups = [
        "平台与生产力",
        "广告拦截",
        "隐私防护",
        "香港媒体",
        "台湾媒体",
        "日本媒体",
        "韩国媒体",
    ];
    const full = generate({ type: "full" });
    const fullGroups = full["proxy-groups"]?.map(({ name }) => name);
    for (const name of [...expectedGroups, ...fullOnlyGroups]) {
        assert.ok(fullGroups?.includes(name), name);
    }
    assert.equal(full["rule-providers"]?.AIAdditional, undefined);

    const standard = generate({});
    for (const profile of ["", "clash-verge"]) {
        const blacklist = generate({ profile, type: "blacklist" });
        const whitelist = generate({ profile, type: "whitelist" });
        const rules = blacklist.rules ?? [];
        assert.deepEqual(rules, standard.rules);
        assert.equal(rules.at(-1), "MATCH,DIRECT");
        assert.deepEqual(whitelist, {
            ...blacklist,
            rules: [...rules.slice(0, -1), "MATCH,选择代理"],
        });

        const groups = new Map(blacklist["proxy-groups"]?.map((group) => [group.name, group]));
        for (const name of [...expectedGroups, "选择代理"]) assert.ok(groups.has(name), name);
        for (const name of fullOnlyGroups) assert.ok(!groups.has(name), name);
        assert.equal(groups.get("国内应用")?.proxies?.[0], "DIRECT");
        assert.equal(groups.get("ZJU")?.proxies?.[0], "DIRECT");
        for (const rule of rules) {
            const target = rule
                .replace(/,no-resolve$/, "")
                .split(",")
                .at(-1);
            assert.ok(
                target && (["DIRECT", "REJECT"].includes(target) || groups.has(target)),
                rule
            );
        }

        const positions = [
            "GEOSITE,category-ai-cn,国内应用",
            "GEOSITE,category-ai-!cn,AI服务",
            "RULE-SET,AIAdditional,AI服务",
            "RULE-SET,GitHub,开发服务",
            "RULE-SET,StaticResources,下载与静态资源",
        ].map((rule) => rules.indexOf(rule));
        assert.ok(positions.every((position, index) => position > (positions[index - 1] ?? -1)));
        assert.equal(rules[positions[2] + 1], "RULE-SET,AIAdditional,REJECT");
        assert.deepEqual(rules.slice(-5), [
            "GEOSITE,cn,国内应用",
            "GEOSITE,gfw,选择代理",
            "GEOSITE,gfw,REJECT",
            "GEOIP,cn,国内应用",
            "MATCH,DIRECT",
        ]);
        assert.deepEqual(blacklist["rule-providers"]?.AIAdditional, {
            type: "http",
            behavior: "classical",
            format: "text",
            interval: 86400,
            path: "./ruleset/AIAdditional.list",
            url: "https://cdn.jsdelivr.net/gh/Alex-WU-Gen-9-png/override-rules@main/ruleset/AIAdditional.list",
        });
        const providers = new Set(
            rules.flatMap((rule) =>
                [...rule.matchAll(/(?:^|\()RULE-SET,([^,)]+)/g)].map(([, name]) => name)
            )
        );
        for (const key of Object.keys(blacklist.dns?.["nameserver-policy"] ?? {})) {
            if (key.startsWith("rule-set:")) providers.add(key.slice("rule-set:".length));
        }
        assert.deepEqual(
            Object.keys(blacklist["rule-providers"] ?? {}).sort(),
            [...providers].sort()
        );
        const rejectQuic = "AND,((DST-PORT,443),(NETWORK,UDP)),REJECT";
        assert.ok(!blacklist.rules?.includes(rejectQuic));
        assert.ok(
            generate({ profile, type: "blacklist", quic: "false" }).rules?.includes(rejectQuic)
        );
        assert.ok(
            generate({ profile, type: "whitelist", quic: "false" }).rules?.includes(rejectQuic)
        );
    }
});

test("automatic groups keep public UDP DNS on proxy nodes even without matching region names", () => {
    const input = { proxies: [{ name: "Node", type: "socks5", server: "example.com" }] };
    const group = (config: ClashConfig, name: string) =>
        config["proxy-groups"]?.find((item) => item.name === name);
    for (const name of ["自动选择", "故障转移"]) {
        for (const type of ["blacklist", "whitelist"]) {
            assert.deepEqual(group(generate({ type }, input), name)?.proxies, ["手动选择"]);
            const regexGroup = group(generate({ type, regex: "true" }, input), name);
            assert.equal(regexGroup?.["include-all"], true);
            assert.deepEqual(regexGroup?.proxies, ["REJECT"]);
            assert.deepEqual(group(generate({ type }), name)?.proxies, ["REJECT"]);
        }
    }
    assert.deepEqual(group(generate({ profile: "clash-verge" }, input), "Auto")?.proxies, ["Node"]);
    assert.deepEqual(group(generate({ profile: "clash-verge" }), "Auto")?.proxies, ["REJECT"]);
});
