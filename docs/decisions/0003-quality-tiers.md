# 0003 — Use four fixed quality tiers with downgrade-only auto adjustment

- **Status:** Accepted
- **Date:** 2026-12-13

## Context

The scene draws a room, furniture, an HDRI environment, PBR maps and
postprocessing passes. On a weak GPU this load can drop below a usable frame
rate. A single "high" setting is either too slow for weak hardware or too plain
for strong hardware.

A free-form settings panel with many sliders gives the user many ways to make
the scene slow, and it is hard to test. A hidden automatic scaler that changes
settings in both directions causes visible flicker and takes control away from
the user.

## Decision

Use four named tiers in `QUALITY_TIERS` in `js/app.js`: `ultra`, `high`,
`medium`, `low`. Each tier sets concrete values for pixel ratio cap, shadow map
size, SSAO sample count, GTAO, bloom and SMAA. The default is `high`.

The adaptive monitor may step the tier **down** one level after a sustained poor
frame rate, and it reports the change once with a toast. It never steps up on
its own.

Modules that own resources receive the tier through `setQuality(tier)`:
`environment.js`, `pbr.js`, `glb.js` and `city-agents.js`. The `low` tier
disables the HDRI and the GLB models and reports `disabled-low` as their status.

## Consequences

- Every tier is a real change in renderer cost, not a label.
- A quality change is testable: one function, four known configurations.
- The user keeps the final choice. Auto adjustment stops after one downgrade
  step at a time and does not fight the user.
- A new expensive pass must be added to `QUALITY_TIERS` and to `setPostFX`, or
  the low tiers pay for it.
- Shadow map size changes must dispose the old shadow map render target.
