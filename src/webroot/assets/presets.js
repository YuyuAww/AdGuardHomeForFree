// Built-in filter subscription presets for the module WebUI.
// Every URL below answered HTTP 200 when this list was written; a dead link
// would only show up later as a failed download inside AdGuardHome itself.
window.AGH_PRESETS = {
    block: [
        {
            name: "AWAvenue 秋风广告规则",
            url: "https://raw.githubusercontent.com/TG-Twilight/AWAvenue-Ads-Rule/main/AWAvenue-Ads-Rule.txt",
            note: { zh: "轻量、省电、误杀少，模块默认规则", en: "Lightweight and battery friendly, the module default" }
        },
        {
            name: "AdGuard DNS filter",
            url: "https://adguardteam.github.io/AdGuardSDNSFilter/Filters/filter.txt",
            note: { zh: "官方 DNS 过滤，覆盖面均衡", en: "Official AdGuard DNS filter, balanced coverage" }
        },
        {
            name: "HaGeZi Multi LIGHT",
            url: "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/light.txt",
            note: { zh: "基础防护，误杀率低", en: "Basic protection with few false positives" }
        },
        {
            name: "HaGeZi Multi PRO",
            url: "https://raw.githubusercontent.com/hagezi/dns-blocklists/main/adblock/pro.txt",
            note: { zh: "更强的广告与追踪拦截", en: "Stronger ad and tracker blocking" }
        },
        {
            name: "oisd small",
            url: "https://small.oisd.nl/",
            note: { zh: "社区维护，体积适中", en: "Community maintained, medium size" }
        },
        {
            name: "oisd big",
            url: "https://big.oisd.nl/",
            note: { zh: "拦截更激进，规则体积大", en: "Aggressive blocking, large list" }
        },
        {
            name: "1Hosts Lite",
            url: "https://badmojr.github.io/1Hosts/Lite/adblock.txt",
            note: { zh: "移动端友好", en: "Mobile friendly" }
        },
        {
            name: "anti-AD",
            url: "https://anti-ad.net/easylist.txt",
            note: { zh: "针对国内广告与追踪", en: "Targets Chinese ads and trackers" }
        },
        {
            name: "EasyList China",
            url: "https://easylist-downloads.adblockplus.org/easylistchina.txt",
            note: { zh: "中文站点广告规则", en: "Chinese site ad rules" }
        },
        {
            name: "EasyPrivacy",
            url: "https://easylist.to/easylist/easyprivacy.txt",
            note: { zh: "专注隐私与追踪脚本", en: "Privacy and tracking scripts" }
        },
        {
            name: "AdAway 默认规则",
            url: "https://adaway.org/hosts.txt",
            note: { zh: "经典 hosts 规则", en: "Classic hosts list" }
        },
        {
            name: "NoCoin",
            url: "https://raw.githubusercontent.com/hoshsadiq/adblock-nocoin-list/master/nocoin.txt",
            note: { zh: "拦截网页挖矿脚本", en: "Blocks crypto mining scripts" }
        }
    ],
    allow: [
        {
            name: "AdGuard DNS exclusions",
            url: "https://raw.githubusercontent.com/AdguardTeam/AdGuardSDNSFilter/master/Filters/exclusions.txt",
            note: { zh: "官方排除项，减少误杀", en: "Official exclusions that reduce false positives" }
        },
        {
            name: "AdGuard Base allowlist",
            url: "https://raw.githubusercontent.com/AdguardTeam/AdguardFilters/master/BaseFilter/sections/allowlist.txt",
            note: { zh: "官方白名单片段", en: "Official allowlist section" }
        }
    ]
};
