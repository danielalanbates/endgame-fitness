# Exercise demos

Every exercise's "?" (How To) sheet opens with a short animated demo of the movement. The demos are drawn in code for Endgame Fitness: no photos, video clips, stock art or icon packs. Added in 7.62.0.

## How it works

| Part | Where | What it does |
| --- | --- | --- |
| Rig | `Web/local-app/exercise-demos.mjs` (`BONES`, `ik`, `solvePose`) | A side-view figure with fixed bone lengths. You give the hip, torso angle, hands and feet; two-joint IK places elbows and knees. |
| Demos | `DEMOS` in the same file | 76 movements, each 1 to 4 keyframes plus props (bench, bar, plate, dumbbell, kettlebell, cable, box, wall, bike, rower and so on). |
| Name matching | `demoIdFor(name)` and `DEMO_RULES` | Warm-up and ramp-up sets use the main lift's demo, then the exercise guide key, then ordered regex rules. Single-move Tabata/EMOM/AMRAP blocks use the move's demo; multi-move circuits get none. Cardio uses the machine named in brackets. |
| Drawing | `demoSvg(id)` and `demoBlock(name)` | An inline SVG animated with SMIL (`<animate>`, spline easing, endless loop). Colours come only from theme tokens (`--text`, `--muted`, `--accent`, `--line`, `--panel-2`), so Dark, Light and Match device all work. The worked body part is drawn in the accent colour. |
| Reduced motion | `demoBlock(name, { reduced: true })` | When the device asks for reduced motion, the sheet shows the start and finish frames side by side with no animation. |
| Shown in | `views-train.mjs` `howTo` sheet | Used from the workout screen and from Workouts (programming) "?" buttons. |

Angles: `0` is straight up and `90` points right (the figure faces right). The viewBox is `0 -8 120 104` and the floor is at `y = 92`.

## Adding a demo

1. Add an entry to `DEMOS`: `label`, `focus` (`legs`, `arms`, `torso`), optional `props`, `floor: false` for hanging moves, `dur` (seconds) and `frames`.
2. Each frame sets `hip`, `t` (torso angle), `hand`/`hand2`, `foot`/`foot2` and, when needed, `elbow`/`knee` bend hints (`"front"`, `"back"`, `"up"`, `"down"` or a vector), `toe`, `hd` (head tilt) and `arch`. Unset near/far limbs mirror each other. Use `front: true` for a front view (flies, raises).
3. Add a regex to `DEMO_RULES` (order matters: put specific names before general ones) and a few names to the table test in `tests/exercise-demos.test.mjs`.
4. Run `node --test Web/local-app/tests/exercise-demos.test.mjs`. It fails if a hand or foot can't be reached (IK miss), a bone changes length, a joint leaves the frame, the head dips under the floor, the SVG uses a hard-coded colour, emoji or image — or a blended joint strays from its IK truth along the loop. A joint that travels far between keyframes (a sliding heel, a rising hip) needs a mid keyframe, and an out-and-back loop through it, or the blend buckles; mark the extreme with `finish` so reduced-motion stills show start and finish.
5. Look at it. Open the How To sheet in the app, or render frames to PNG in a scratch folder outside the repo (a converter such as cairosvg works; swap the `var(--…)` colours for hex first).
6. Run `node scripts/demo-coverage.mjs --write` to refresh the table below.

## Coverage

<!-- coverage:start -->
| Measure | Covered |
| --- | --- |
| Drawn demos | 76 |
| Programmed sets (weighted by how often they appear) | 99.5% of 73016 |
| Distinct programmed names | 167 of 169 |
| Exercise library (876 names) | 428 of 876 (48.9%) |

Most-programmed moves without a demo (draw these next):

- AMRAP 8: Pushups 8, Bodyweight Squats 12, Mountain Climbers 20 (208)
- AMRAP 8: Mountain Climbers 20, Bodyweight Walking Lunge 10, Superman 10 (160)
<!-- coverage:end -->

## Known approximations and next steps

- Side plank, 90/90 hip switch and back extension are drawn in side view and read as approximations.
- Flies, pull-aparts, rear-delt flyes and lateral raises use a front view.
- Library names are matched by regex, so a few of the 428 library matches may show a near relative of the exact move. Program names (what players actually do) are checked by the test table.
- Next: draw the moves the coverage script lists, then the library groups with no demo yet (stretches for single muscles, Olympic lifts, strongman, kettlebell flows). Moves with gear the rig has no prop for yet (battle ropes, rings, a partner) need a new prop type in `propShape`.
