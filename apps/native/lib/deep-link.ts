// The test link screen-time-saver://blocker?block=...&mode=... can set the Blocklist and mode.
// It exists only for debug builds (scripts/measure-block-latency.sh); release builds ignore it so no
// other app can change the Blocklist or mode via a link.
export type DeepLinkParams = { block?: string; mode?: string };
export type AcceptedDeepLink = { block?: string; mode?: "NORMAL" | "FOCUS" | "BEAST" };

export function acceptDeepLinkParams(params: DeepLinkParams, isDev: boolean): AcceptedDeepLink {
  if (!isDev) return {};
  const out: AcceptedDeepLink = {};
  if (params.block !== undefined) out.block = params.block;
  if (params.mode === "NORMAL" || params.mode === "FOCUS" || params.mode === "BEAST") {
    out.mode = params.mode;
  }
  return out;
}
