# TeddyVerse live release recovery checkpoint

Verified Dec 25, 2026. This directory pins the existing production release, not a new release. The editable historical Teddy integration is preserved in the parent commit; it is NOT asserted to be the source of the current live bundle.

The captured HTML, JS, CSS, PWA manifest and root scripts are the exact text returned by the immutable release URL. The available deployment package/config are captured separately. The source listing returned build.mjs but Vercel truncated its content, so it is not included. The live release's 51 cards (including tc-47 through tc-56) and version-2 app icon were verified; the responsive card assets live under /teddy-vault-perf-v2/480/ and /teddy-vault-perf-v2/768/. Older asset paths remain routed through the underlying immutable Vercel releases listed in release-manifest.json. The APIs use the existing Rosie service; no API credentials were copied.

## Recovery procedure
1. Obtain the exact full build.mjs and the underlying editable source/archive, plus approved Dropbox art/audio/video asset packs.
2. Reconcile the older editable source against this live checkpoint; do not overwrite manual art, pose, or layout adjustments.
3. Validate all 51 cards, icons, responsive images, navigation, Haiku and Secret Santa against the live release, then build to a separate Teddy preview.
4. Only switch the Teddy production alias after preview verification. Rosie main is not a Teddy deployment source.

This checkpoint is deliberately not described as a fully independent, buildable source tree.
