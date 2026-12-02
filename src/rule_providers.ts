import { ruleCatalog } from "./rule_catalog";
import type { DnsConfig, RuleProvider } from "./types";

export const ruleProviders: Record<string, RuleProvider> = Object.fromEntries(
    ruleCatalog
        .filter(({ stage }) => stage !== "blacklist")
        .map(({ name, provider }) => [name, provider])
);

export function getReferencedRuleProviders(
    rules: string[],
    dns: DnsConfig
): Record<string, RuleProvider> {
    const usedNames = new Set(
        Object.keys(dns["nameserver-policy"] ?? {})
            .filter((key) => key.startsWith("rule-set:"))
            .map((key) => key.slice("rule-set:".length))
    );
    for (const rule of rules) {
        for (const [, name] of rule.matchAll(/(?:^|\()RULE-SET,([^,)]+)/g)) {
            usedNames.add(name);
        }
    }
    return Object.fromEntries(
        ruleCatalog
            .filter(({ name }) => usedNames.has(name))
            .map(({ name, provider }) => [name, provider])
    );
}
