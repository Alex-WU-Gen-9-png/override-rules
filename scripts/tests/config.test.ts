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

test("IPv6 follows the system route and keeps explicit subscription node settings", () => {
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
        const config = generate({ profile, ipv6interface: "unused0" }, { proxies });
        assert.deepEqual(config.proxies, proxies);
        assert.ok(config.tun?.["auto-detect-interface"]);
        assert.ok(config.tun?.["route-exclude-address"]?.includes("2001:db8::1/128"));
        assert.equal(config.ipv6, true);
        assert.equal(config.dns?.ipv6, true);
    }
});

test("campus DNS and real-address exceptions exclude the broad academic ruleset", () => {
    const config = generate({});
    const dns = config.dns;
    assert.ok(dns);
    for (const domain of ["+.zju.edu.cn", "+.zju6.edu.cn"]) {
        assert.deepEqual(dns["nameserver-policy"]?.[domain], [
            "udp://10.10.0.21#DIRECT",
            "udp://10.10.2.21#DIRECT",
        ]);
        assert.ok(dns["fake-ip-filter"]?.includes(domain));
    }
    assert.equal(dns["nameserver-policy"]?.["rule-set:ZJU"], undefined);
    assert.ok(!dns["fake-ip-filter"]?.includes("rule-set:ZJU"));
});

test("domestic DNS uses campus upstreams and overseas AI wins over broad CN matches", () => {
    const campus = ["udp://10.10.0.21#DIRECT", "udp://10.10.2.21#DIRECT"];
    for (const type of ["blacklist", "whitelist"]) {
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
                type === "whitelist" && !profile ? "http" : undefined
            );
            assert.equal(config["rule-providers"]?.WeChat?.type, "http");
            assert.deepEqual(
                config.rules?.filter((rule) => rule.startsWith("RULE-SET,WeChat,")),
                type === "whitelist" && !profile ? ["RULE-SET,WeChat,国内应用"] : []
            );
        }
    }
});

test("DNS and WebRTC guards run before business routing for all modes and profiles", () => {
    for (const type of ["blacklist", "whitelist"]) {
        for (const profile of ["", "clash-verge"]) {
            const config = generate({ type, profile });
            const rules = config.rules ?? [];
            assert.deepEqual(rules.slice(0, 4), [
                "DST-PORT,53,REJECT",
                "DST-PORT,853,REJECT",
                "GEOSITE,category-doh,REJECT",
                "GEOSITE,category-httpdns-cn,REJECT",
            ]);
            const aiTarget = profile && type === "whitelist" ? "OpenAI" : "AI服务";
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

test("bind sets both listener hosts and takes precedence over deprecated parameters", () => {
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
    }
    assert.equal(generate({ bind: "192.0.2.5" })["external-controller"], undefined);
});

test("generated routing uses a single ZJU provider for campus domains and addresses", () => {
    for (const [args, target] of [
        [{}, "DIRECT"],
        [{ profile: "clash-verge" }, "DIRECT"],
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

test("whitelist retains business classifications and resolving CN fallback", () => {
    const rules = generate({ type: "whitelist" }).rules ?? [];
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

test("both default profiles apply the same blacklist and load only referenced providers", () => {
    const standard = generate({});
    const clashVerge = generate({ profile: "clash-verge" });
    const rules = standard.rules ?? [];
    assert.deepEqual(
        clashVerge.rules?.map((rule) => rule.replace(/,Default Proxy(?=,|$)/, ",选择代理")),
        rules
    );
    assert.deepEqual(rules.slice(-8), [
        "GEOSITE,cn,DIRECT",
        "GEOSITE,gfw,选择代理",
        "GEOSITE,gfw,REJECT",
        "GEOSITE,telegram,选择代理",
        "GEOSITE,telegram,REJECT",
        "GEOIP,telegram,选择代理,no-resolve",
        "GEOIP,telegram,REJECT,no-resolve",
        "MATCH,DIRECT",
    ]);
    const overseasAI = rules.indexOf("GEOSITE,category-ai-!cn,AI服务");
    assert.ok(overseasAI > rules.indexOf("GEOSITE,category-ai-cn,DIRECT"));
    assert.ok(overseasAI < rules.length - 8);
    const additionalAI = rules.indexOf("RULE-SET,AIAdditional,AI服务");
    assert.ok(additionalAI > overseasAI && additionalAI < rules.indexOf("GEOSITE,cn,DIRECT"));
    assert.equal(rules[additionalAI + 1], "RULE-SET,AIAdditional,REJECT");
    for (const config of [standard, clashVerge]) {
        const groups = config["proxy-groups"]?.map(({ name }) => name);
        assert.ok(groups?.includes("AI服务"));
        assert.ok(!groups?.includes("下载与静态资源"));
        assert.deepEqual(config["rule-providers"]?.AIAdditional, {
            type: "http",
            behavior: "classical",
            format: "text",
            interval: 86400,
            path: "./ruleset/AIAdditional.list",
            url: "https://cdn.jsdelivr.net/gh/Alex-WU-Gen-9-png/override-rules@main/ruleset/AIAdditional.list",
        });
        for (const provider of Object.keys(config["rule-providers"] ?? {})) {
            assert.ok(
                config.rules?.some(
                    (rule) =>
                        rule.startsWith(`RULE-SET,${provider},`) ||
                        rule.includes(`(RULE-SET,${provider})`)
                ) || config.dns?.["nameserver-policy"]?.[`rule-set:${provider}`]
            );
        }
        assert.ok(!config.rules?.includes("AND,((DST-PORT,443),(NETWORK,UDP)),REJECT"));
    }
    assert.ok(
        generate({ quic: "false" }).rules?.includes("AND,((DST-PORT,443),(NETWORK,UDP)),REJECT")
    );
    assert.equal(generate({ type: "whitelist" })["rule-providers"]?.AIAdditional, undefined);
    assert.equal(
        generate({ profile: "clash-verge", type: "whitelist" }).rules?.at(-1),
        "MATCH,Default Proxy"
    );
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
