import type { ProxyNode } from "./types";

export function getIPv6TunExclusions(proxies: ProxyNode[] = []): string[] {
    const addresses = new Set<string>();
    for (const { server } of proxies) {
        if (typeof server !== "string") continue;

        const address = server
            .trim()
            .replace(/^\[(.*)\]$/, "$1")
            .split("%")[0];
        if (address.includes(":") && /^[\dA-Fa-f:.]+$/.test(address)) {
            addresses.add(`${address}/128`);
        }
    }
    return [...addresses];
}
