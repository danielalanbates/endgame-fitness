# Keyboard handling

Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org

Code: `Web/local-app/keys.mjs`. Tests: `Web/local-app/tests/keys.test.mjs` and `imports.test.mjs`.

| Key | Where | Does |
| --- | --- | --- |
| Enter | Search box | Never picks. Runs the search if there is a Search button (`data-enter`), otherwise the list is already filtered |
| Down, Up | Search box and results | Moves through results |
| Enter | A highlighted result | Picks it |
| Esc | Search box, then panel | Clears the search, then closes the panel |
| Enter | A form box | Presses that form's button (`ENTER_ACTIONS`, keyed by the box's name) |
| Enter | A workout number box | Next box |
| Tab | An open panel | Stays in the panel |
| / and ? | Anywhere not typing | Search, and the shortcut list |

## When you add a screen

| You add | Do this |
| --- | --- |
| A search box that filters a list | `data-results="<id of the list>"`; add `data-enter="<action>"` if a button runs it |
| A box with a Save button | Add its name and the button's action to `ENTER_ACTIONS` |
| A control that redraws the screen | Give it a `name` or `data-*` mark so focus can be put back |

Redraws are held while Tab, Enter or a tap is moving off a box that saves as you leave it (`holdPaint`).

Typed text (8.3.0): a box that is only read when its button is pressed (no `data-change`, `data-input` or `data-ob`) keeps what is typed in it across a redraw that no tap or change started (`typedFields`, `restoreTyped`; `acting` in `app.mjs`). A redraw inside an action clears it as before, so "add and clear" forms still work. If a new action should keep such a box filled, save its value yourself. Tests: `tests/typed-text.test.mjs`.
Not checked: a real iPhone or Android phone, a screen reader.
