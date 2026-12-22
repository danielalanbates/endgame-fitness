# Rehab plans: rules, sources, limits

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org

Code: `rehab.mjs` (rules, no screens), `views-rehab.mjs` (screens), `startRehab` / `scoreRehab` / `refreshRehab` in `program-model.mjs`. Tests: `tests/rehab*.test.mjs`.

## What it is

Someone picks a sore joint, answers four questions, and gets a four-stage exercise plan plus a program that trains everything else. It is general education written by software. It does not diagnose, and **no clinician has reviewed the plans, the stage rules or the lists of resting lifts.** Get that review before calling this anything more than general exercise.

## Rules in the code

| Rule | Value |
| --- | --- |
| Joints with a plan | Shoulder, elbow, wrist, neck, low back, hip, knee, ankle |
| Never a plan | Head, chest, abdomen. The program works around them |
| Danger signs (no moves, "see a clinician first") | Can't bear weight; pop, deformity or fast swelling after a fall; lasting numbness or weakness; fever, night pain or weight loss; surgery or fracture in 6 months; told not to load it. Low back adds groin numbness or bladder or bowel trouble. Severe pain that began in the last 2 weeks counts as one |
| Stages | 1 Calm, 2 Rebuild, 3 Strengthen, 4 Return |
| Where it starts | Moderate, severe or under 2 weeks: Calm. Mild: Rebuild. Quiet: Strengthen |
| Pain during moves | Up to 3 of 10 carries on, 4 holds the stage, 5 or more steps back |
| Moving on | At least 3 sessions, a minimum number of days and two quiet reports in a row |
| The rest of the program | Stage 1 leaves out every lift that loads the joint. Stages 2 and 3 bring back joint-friendly versions. Stage 4 brings all of them back, lighter |

## Sources

Found through PubMed. "Abstract" means only the abstract was read. These support exercise as the treatment and pain-guided loading. They do **not** support the exact sets, reps, day counts or thresholds above: those are judgment.

| Area | Source | Read | What it supports |
| --- | --- | --- | --- |
| Low back | JOSPT guideline 2021, [10.2519/jospt.2021.0304](https://doi.org/10.2519/jospt.2021.0304) | Recommendations searched in the full text, not read whole | Trunk strengthening, endurance and activation, aerobic and general exercise for lasting back pain; activation exercise can be used early |
| Neck | JOSPT guideline 2017, [10.2519/jospt.2017.0302](https://doi.org/10.2519/jospt.2017.0302) | Abstract | Exercise-based care for neck pain |
| Ankle sprain | JOSPT guideline 2021, [10.2519/jospt.2021.0302](https://doi.org/10.2519/jospt.2021.0302) | Abstract | Exercise-based care after a sprain |
| Outer elbow | JOSPT guideline 2022, [10.2519/jospt.2022.0302](https://doi.org/10.2519/jospt.2022.0302) | Abstract | Exercise-based care for tennis elbow |
| Front of knee | Guideline appraisal 2020, [10.1016/j.jphys.2020.02.008](https://doi.org/10.1016/j.jphys.2020.02.008) | Citation only (no abstract) | Points to the patellofemoral pain guideline |
| Rotator cuff | JOSPT guideline 2025, [10.2519/jospt.2025.13182](https://doi.org/10.2519/jospt.2025.13182) | Abstract | Exercise-based care for rotator cuff tendinopathy |
| Loading with some pain | Silbernagel 2007, [10.1177/0363546506298279](https://doi.org/10.1177/0363546506298279) | Abstract | Achilles: continued loading guided by a pain scale did no harm against rest (38 people) |
| Hip | Mellor 2018, [10.1136/bmj.k1662](https://doi.org/10.1136/bmj.k1662) | Abstract | Education plus 8 weeks of exercise beat an injection and waiting (204 people, ages 35 to 70, led by physiotherapists) |
| Wrist | None found or read | | Judgment only |

## Liability wording

`waiver.mjs` holds the short text and `terms.html` the full terms: built with AI, not a coach, doctor, physical therapist or nutritionist; train at your own risk. Accepting is recorded as `settings.terms = { v, at }`; change `TERMS_VERSION` and everyone is asked again. A lawyer has not reviewed it. A waiver does not stop every claim, and a self-rehab feature may fall under medical-device or physical-therapy rules in some places.

## Next

- A physical therapist's review of `PLANS`, `RESTS` and the danger signs.
- Read the guidelines in full and replace judgment with their doses where they give them.
- Demonstration figures for the rehab moves.
- Side-specific plans (left or right). Today a plan is for the joint, both sides.
