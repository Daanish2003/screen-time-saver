/** First-run rules (SPEC-v4 section 4): modules appear only when they matter. */

/** The game layer (player strip, urge link, daily logs) appears after the first log earns XP. */
export function showGameLayer(xp: number): boolean {
  return xp > 0;
}

/** Blocking is set up once the Blocklist has an app; until then one "Set up blocking" card stands in. */
export function needsBlockingSetup(blocklistLength: number): boolean {
  return blocklistLength === 0;
}

/** The first Block is when Android permissions start to matter, so that is when to ask for them. */
export function shouldAskPermissions(
  wasEmpty: boolean,
  nowBlocked: boolean,
  granted: { usage: boolean; overlay: boolean },
): boolean {
  return wasEmpty && nowBlocked && !(granted.usage && granted.overlay);
}
