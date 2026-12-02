import type { TunConfig } from "./types";

export const TUN_DNS_HIJACK = ["any:53", "tcp://any:53"];

interface BuildTunConfigInput {
    tunEnabled: boolean;
    lanEnabled: boolean;
    routeExcludeAddress?: string[];
}

const DEFAULT_ROUTE_EXCLUDE_ADDRESS = [
    "10.0.0.0/8",
    "172.16.0.0/12",
    "100.64.0.0/10",
    "192.168.0.0/16",
    "fd7a:115c:a1e0::/48",
];

const LAN_ROUTE_EXCLUDE_ADDRESS = DEFAULT_ROUTE_EXCLUDE_ADDRESS.filter(
    (address) => address !== "10.0.0.0/8"
);

function uniqueValues(values: string[]): string[] {
    return Array.from(new Set(values));
}

export function buildTunConfig({
    tunEnabled,
    lanEnabled,
    routeExcludeAddress = [],
}: BuildTunConfigInput): TunConfig {
    const baseRouteExcludeAddress = lanEnabled
        ? LAN_ROUTE_EXCLUDE_ADDRESS
        : DEFAULT_ROUTE_EXCLUDE_ADDRESS;

    return {
        enable: tunEnabled,
        stack: "system",
        device: "Mihomo_Tun",
        "route-exclude-address": uniqueValues([...baseRouteExcludeAddress, ...routeExcludeAddress]),
        "dns-hijack": TUN_DNS_HIJACK,
        mtu: 1500,
        "auto-route": true,
        ...(tunEnabled && lanEnabled ? { "auto-redirect": true } : {}),
        "auto-detect-interface": true,
        "strict-route": true,
    };
}
