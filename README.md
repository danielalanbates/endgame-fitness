# Endgame Fitness

All rights reserved. Copyright (c) 2026 Bates LLC / Daniel Bates.

Website: https://endgamefitness.app/ · BatesAI Portal: https://batesai.org/endgamefitness · Studio: https://batesai.org · Support: help@batesai.org

Source: https://github.com/danielalanbates/endgame-fitness

Endgame Fitness blurs the line between a social RPG and an adaptive strength, conditioning, rehab, and nutrition platform. Your answers build a custom training program and week-by-week mesocycle around your ranked priorities, schedule availability, session time limits, owned equipment, and injury rehab needs — paired with flexible nutrition meal structures and the **Arena** social-game layer.

## Overview

| Area | Capabilities |
| :--- | :--- |
| **Live Web App (`8.31.0`)** | Available at [endgamefitness.app](https://endgamefitness.app/) and [batesai.org/endgamefitness](https://batesai.org/endgamefitness). Offline-capable PWA with custom Forge vector graphics and pixel-art dragon illustrations. |
| **Custom Programming & Mesocycles** | Goal-driven or custom priority programming via Focus Tiers, 1–7 Rank Ordering, or exact 0–100% sliders (muscle, strength, longevity, mobility & range of motion, fat loss, conditioning, sport). Defaults to optimal training (including 2+ sessions/day) while adapting strictly to your available days, rolling schedules, daily time caps, and exact owned weights. |
| **Self-Guided Injury Rehab** | Eight-joint, four-stage progressive self-rehab protocols integrated directly into onboarding and active programs. Routes training around sore joints while tracking soreness scores and stage readiness. |
| **Nutrition & Universal Meal Planning** | Goal-aligned nutrition blocks synchronized with training mesocycles, 12,881 USDA foods, allergen/dietary rule filtering, non-restrictive high-BMI support, and balanced everyday meal structures available to every user regardless of questionnaire completeness. |
| **Arena Social Game Layer** | Unified **Arena** hub uniting Friends, Live Feed & Kudos, bodyweight-normalized Leaderboards, private Shadow Rivals, Online Groups, Season Tracks, Daily/Weekly/10-Rank Lifetime Quests, and wearable Achievement Titles & Emblem Badges. |
| **Accounts & Privacy** | Optional BatesAI Google/Apple sign-in with bidirectional cloud sync across devices, first-name/alias-only social visibility, and full JSON/CSV data export or account deletion at any time. |
| **Safety & AI Disclosure** | Upfront Terms of Use and Liability Waiver ([`Web/local-app/terms.html`](Web/local-app/terms.html), [`Legal/TERMS_OF_SERVICE.md`](Legal/TERMS_OF_SERVICE.md)) with an explicit AI escape clause clarifying that all workouts, rehab progressions, coaching notes, and meal plans are AI/software-generated and do not represent a human coach, doctor, physical therapist, or nutritionist. |

> **Remote AI & Contributor Handoff:** See [`HANDOFF_MUSE.md`](HANDOFF_MUSE.md) and [`Docs/AI_CONTINUITY.md`](Docs/AI_CONTINUITY.md) for architecture invariants, verification commands, and continuation pathways.

## Repository Structure

| Path | Purpose |
| :--- | :--- |
| `Web/local-app/` | Dependency-free browser PWA, adaptive program & mesocycle engine, rehab engine, nutrition & meal-structure engine, Forge SVG icon set, and unit/e2e test suites |
| `Server/` | Cloudflare Pages Functions API, additive `ef_*` D1 migrations, moderation tools, local dev server, and server test suite |
| `functions/` | Cloudflare Pages API entry point (`functions/api/endgame/[[path]].js`) |
| `App/Sources/EndgameFitness/` | Native macOS SwiftUI companion target |
| `Legal/` | Canonical Terms of Service and Legal Disclaimer & Waiver of Liability |
| `Docs/` | Engineering architecture, exercise & nutrition science references, design system, and AI continuity documentation |
| `scripts/` | Zero-dependency static web builder, cloud releasepackager, live deployment verifier, and 3,000-program invariant sweep |

## Local Development & Verification

Requires Node 22.13+ (zero external npm packages required; no GitHub Actions compute is used).

```sh
npm test               # Run all web + server unit and integration tests
npm run sweep          # Sweep 3,000 randomized athlete profiles against generator invariants
npm run dev            # Start local dev server with seeded players at http://127.0.0.1:4318/dev
npm run build:web      # Build static web bundle into build/web
npm run check:live     # Verify live deployment SHA and D1 schema health on endgamefitness.app
```

## License

All rights reserved. Copyright (c) 2026 Bates LLC / Daniel Bates.

Licensed under the **PolyForm Noncommercial License 1.0.0** with a **10% gross revenue commercial rider** for any commercial downstream use. See [`LICENSE`](LICENSE) or contact [help@batesai.org](mailto:help@batesai.org) / [batesai.org](https://batesai.org).
