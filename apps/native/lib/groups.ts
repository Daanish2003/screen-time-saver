export interface GroupPreset {
  name: string;
  /** Well-known Android package names; only installed ones are used. */
  packages: string[];
  /** Site domains (SPEC-v5); always added, they need no install. */
  sites: string[];
}

export const GROUP_PRESETS: GroupPreset[] = [
  {
    name: "Social",
    packages: [
      "com.instagram.android",
      "com.facebook.katana",
      "com.twitter.android",
      "com.reddit.frontpage",
      "com.snapchat.android",
      "com.zhiliaoapp.musically",
      "com.linkedin.android",
      "com.pinterest",
    ],
    sites: [
      "instagram.com",
      "facebook.com",
      "x.com",
      "twitter.com",
      "reddit.com",
      "tiktok.com",
      "snapchat.com",
      "linkedin.com",
      "pinterest.com",
    ],
  },
  {
    name: "Video",
    packages: [
      "com.google.android.youtube",
      "com.netflix.mediaclient",
      "tv.twitch.android.app",
      "com.amazon.avod.thirdpartyclient",
      "com.google.android.apps.youtube.music",
    ],
    sites: ["youtube.com", "netflix.com", "twitch.tv"],
  },
  {
    name: "News",
    packages: ["com.google.android.apps.magazines", "com.nytimes.android", "flipboard.app"],
    sites: [
      "nytimes.com",
      "bbc.com",
      "cnn.com",
      "theguardian.com",
      "foxnews.com",
      "news.google.com",
    ],
  },
  {
    name: "Games",
    packages: ["com.supercell.clashofclans", "com.king.candycrushsaga", "com.roblox.client"],
    sites: ["roblox.com", "poki.com"],
  },
  {
    name: "Adult",
    packages: [],
    sites: ["pornhub.com", "xvideos.com", "xnxx.com", "xhamster.com", "redtube.com", "youporn.com"],
  },
];

export function presetMembers(preset: GroupPreset, installed: string[]): string[] {
  const have = new Set(installed);
  return preset.packages.filter((p) => have.has(p));
}

export interface Block {
  pkg: string;
  groupId: string | null;
}
export interface Group {
  id: string;
  name: string;
}
/** A Site (SPEC-v5) and the Group it sits in, if any. */
export interface SiteBlock {
  domain: string;
  groupId: string | null;
}
export interface BlocklistState {
  blocklist: Block[];
  groups: Group[];
  sites?: SiteBlock[];
}

/** Everything in a Group, apps first then Sites: a package or a Site domain, the unified rule key. */
export function groupMembers(state: BlocklistState, groupId: string): string[] {
  return [
    ...state.blocklist.filter((b) => b.groupId === groupId).map((b) => b.pkg),
    ...(state.sites ?? []).filter((s) => s.groupId === groupId).map((s) => s.domain),
  ];
}

/**
 * Creates a Group and puts [members] (apps) and [siteDomains] in it, blocking any not yet blocked.
 * A Block or Site has at most one Group.
 */
export function applyPreset(
  state: BlocklistState,
  group: Group,
  members: string[],
  siteDomains: string[] = [],
): BlocklistState {
  if (members.length === 0 && siteDomains.length === 0) return state;
  const inGroup = new Set(members);
  const blocklist = state.blocklist.map((b) =>
    inGroup.has(b.pkg) ? { ...b, groupId: group.id } : b,
  );
  const have = new Set(blocklist.map((b) => b.pkg));
  for (const pkg of members) if (!have.has(pkg)) blocklist.push({ pkg, groupId: group.id });
  const inSites = new Set(siteDomains);
  const sites = (state.sites ?? []).map((s) =>
    inSites.has(s.domain) ? { ...s, groupId: group.id } : s,
  );
  const haveSites = new Set(sites.map((s) => s.domain));
  for (const domain of siteDomains) {
    if (!haveSites.has(domain)) sites.push({ domain, groupId: group.id });
    haveSites.add(domain);
  }
  return {
    blocklist,
    groups: [...state.groups, group],
    ...(state.sites || sites.length ? { sites } : {}),
  };
}
