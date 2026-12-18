# Input: gamepad, keys and their labels

The game reads the W3C standard gamepad by its buttons' indices and the keyboard by `KeyboardEvent.code` (`src/input/input.ts`); every label of a key it shows (the controls sheet, the Pilot's Handbook, the HUD, the flight school's keycaps, the pause menu, the radio's tooltip) must name the very key the game listens to, on US QWERTY, German QWERTZ, French AZERTY and Spanish QWERTY, in Chromium, Firefox and Safari. Binding table (see `README.md`); the code table is `src/truths/input.truths.ts`.

How the labels stay true (`src/input/keys.ts`): a key chosen for its place (W A S D, Q, E, R F, Z …) is bound by its code and marked in every label (`<span data-key="KeyW">W</span>`, `keySpan`), and the mark is filled with what the Host's keyboard prints there: from the browser's layout map where it has one (Chromium's `getLayoutMap()`, read again when the window gets the focus back and on `layoutchange`), else from the keys the Host presses (`KeyboardEvent.key` against its code, in every browser) and what the four layouts still in question print alike; until that settles it, the key is named by its place beside a key all four print alike ("key above S"). A key chosen for what it prints (M for music, `,` and `.` for the DJ's songs) is bound by `KeyboardEvent.key`, so its label holds on every layout; where a layout prints `,` or `.` only on keys the game binds by their place (US Dvorak, French BÉPO), that song moves to the place of the US `,` or `.` (codes `Comma`, `Period`), named as the layout prints it there (`DJ_KEYS`, `KeyLayout.djPlace`; KB-14).

Sources:

- W3C Gamepad, Editor's Draft, section Remapping, the Standard Gamepad table, and the `mapping` attribute (https://w3c.github.io/gamepad/).
- W3C UI Events KeyboardEvent code Values (https://www.w3.org/TR/uievents-code/): section 1, the writing system keys, the functional keys, the arrow pad, the numpad.
- WICG Keyboard Map, Draft Community Group Report 17 June 2022 (https://wicg.github.io/keyboard-map/): §2.3.1 `getLayoutMap()`, §3.1 the `layoutchange` event, §4.1 the `keyboard-map` policy.
- The layouts as Microsoft ships them: KBDFR (https://kbdlayout.info/kbdfr/ and its scancodes), KBDGR (https://kbdlayout.info/kbdgr/), KBDSP (https://kbdlayout.info/kbdsp/).

The rows' ids GP-17 to GP-20, KB-01 to KB-13, KM-01 to KM-06 and TC-01 stand for the mapping's GP-AX0 to GP-AX3, GP-MAP with GP-XR, GP-PRESS, GP-LBL, KB-CODE, KB-W, KB-A, KB-Z, KB-Q, KB-M, KB-COMMA-PERIOD, KB-M-TITLE, KB-SAME, KB-FUNC, KB-NUMENTER, KB-META, KB-SPACE-LABEL, KM-USE, KM-CHANGE, KM-SHEET, KM-HANDBOOK (with the handbook's text), KM-HUD, KM-REGEX and TOUCH.

A label variant "Firefox, Safari" is the Host without a layout map who has flown with the places of W A S D (the drive and the thrusters); "no layout map, nothing pressed" any layout before a key is pressed.

| ID | Variant | Requirement | Source | Expected | Code |
|---|---|---|---|---|---|
| GP-00 | button 0 | button 0 is the "Bottom button in right cluster" | Gamepad, Standard Gamepad table: "0 Bottom button in right cluster" | `confirm, fire` | `PAD.a`, `PAD_ACTIONS`, `Input.read` |
| GP-01 | button 1 | button 1 is the "Right button in right cluster" | "1 Right button in right cluster" | `back, brake` | `PAD.b`, `Input.braking` |
| GP-02 | button 2 | button 2 is the "Left button in right cluster" | "2 Left button in right cluster" | `thrusters backwards` | `PAD.x`, `Input.read` |
| GP-03 | button 3 | button 3 is the "Top button in right cluster" | "3 Top button in right cluster" | `flip` | `PAD.y`, `Input.flipping` |
| GP-04 | button 4 | button 4 is the "Top left front button" | "4 Top left front button" | `dodge` | `PAD.lb`, `Input.poll` |
| GP-05 | button 5 | button 5 is the "Top right front button" | "5 Top right front button" | `overdrive` | `PAD.rb`, `PAD_ACTIONS` |
| GP-06 | button 6 | button 6 is the "Bottom left front button" | "6 Bottom left front button" | `fire` | `PAD.lt`, `Input.read` |
| GP-07 | button 7 | button 7 is the "Bottom right front button" | "7 Bottom right front button" | `drive` | `PAD.rt`, `Input.read` |
| GP-08 | button 8 | button 8 is the "Left button in center cluster" | "8 Left button in center cluster" | `camera` | `PAD.view`, `PAD_ACTIONS` |
| GP-09 | button 9 | button 9 is the "Right button in center cluster" (Menu); it pauses, and the sheet and the handbook say so | "9 Right button in center cluster" | `pause` | `PAD.menu`, `PAD_ACTIONS` |
| GP-09 | sheet | as above | as above | `Menu: Pause` | `SHEET.gamepad` |
| GP-09 | handbook | as above | as above | `Menu: Pause` | `handbook.html` #controls, gamepad list |
| GP-10 | button 10 | button 10 is the "Left stick pressed button" | "10 Left stick pressed button" | `fine aim` | `PAD.leftStick`, `Input.read` |
| GP-11 | button 11 | button 11 is the "Right stick pressed button" | "11 Right stick pressed button" | `autopilot` | `PAD.rightStick`, `PAD_ACTIONS` |
| GP-12 | button 12 | button 12 is the "Top button in left cluster" | "12 Top button in left cluster" | `torpedo` | `PAD.up`, `PAD_ACTIONS` |
| GP-13 | button 13 | button 13 is the "Bottom button in left cluster" | "13 Bottom button in left cluster" | `hook, radio` | `PAD.down`, `Input.hooking`; `Menu.act` (src/view/menu.ts) takes the radio only off the flight |
| GP-14 | button 14 | button 14 is the "Left button in left cluster" | "14 Left button in left cluster" | `charge, self-destruct, songBack` | `PAD.left`, `Input.selfDestructing`, `Input.charging` |
| GP-15 | button 15 | button 15 is the "Right button in left cluster" | "15 Right button in left cluster" | `decoy, songNext` | `PAD.right`, `PAD_ACTIONS` |
| GP-16 | button 16 | button 16 is the "Center button in center cluster" | "16 Center button in center cluster" | `nothing` | unbound (`PAD`) |
| GP-17 | axis 0 right | the axes: 0 and 2 negative left, positive right; 1 and 3 negative up, positive down | Standard Gamepad axes: "0 Horizontal axis for left stick (negative left/positive right)", "1 Vertical axis for left stick (negative up/positive down)", 2 and 3 the right stick alike | `turn right` | `Input.read` |
| GP-17 | axis 1 down (pulled back) | as above | as above | `nose up` | `Input.read` |
| GP-17 | axis 2 right | as above | as above | `thrusters right` | `Input.read` |
| GP-17 | axis 3 down | as above | as above | `thrusters down` | `Input.read` |
| GP-18 | standard | a pad the browser maps reports "standard", one it does not "" (raw), an XR controller "xr-standard"; the handbook says only the standard layout works | Gamepad: `enum GamepadMappingType { "", "standard", "xr-standard" }`; "Devices that are not recognized should still be exposed in their raw form." | `used` | `Input.readPads` |
| GP-18 | raw ("") | as above | as above | `ignored` | `Input.readPads` |
| GP-18 | xr-standard | as above | as above | `ignored` | `Input.readPads` |
| GP-18 | handbook | as above | as above | `only the standard layout works, in en de es fr` | `handbook.html` #controls, under the gamepad list |
| GP-19 | LT at 0.4 | an analog button reports its value 0..1; a press counts above half its travel | Gamepad, "map and normalize buttons": pressed "if the value is above the button press threshold" | `no fire` | `Input.read` (`button(pad, PAD.lt) > 0.5`) |
| GP-19 | LT at 0.6 | as above | as above | `fire` | `Input.read` |
| GP-20 | Nintendo, PlayStation pads | the face buttons named A B X Y by their place are the letters printed there | UNBELEGT: the W3C table names places, not letters; which letters Nintendo and PlayStation pads print is in no source read | external: no source read names the letters Nintendo and PlayStation pads print; the handbook names the buttons by place (A the lowest, B the right, X the left, Y the top), which the W3C table backs | `CONTROLS.gamepad`, `SHEET.gamepad`, `handbook.html` |
| KB-01 | fr AZERTY: the place of W, printing z | every key is bound by KeyboardEvent.code, which names a place | UI Events code §1: code values "are based only on the key's physical location on the keyboard and do not vary based on the user's current locale" | `drive` | `Input.onKey`, `Input.read` |
| KB-02 | en-US QWERTY, Chromium | the main drive (the place of W) is labelled as printed: W, on AZERTY Z | UI Events code "KeyW": "w on a US keyboard. Labelled z on an AZERTY (e.g., French) keyboard."; KBDGR, KBDSP: W | `sheet W · flight school W · handbook W` | `KeyLayout.name`, `nameKeys`, `sheetRows`, `controlLabels`, `labelKeys` |
| KB-02 | en-US QWERTY, Firefox, Safari | as above | as above | `sheet W · flight school W · handbook W` | `KeyLayout.observe` |
| KB-02 | de QWERTZ, Chromium | as above | as above | `sheet W · flight school W · handbook W` | `KeyLayout.learn` |
| KB-02 | de QWERTZ, Firefox, Safari | as above | as above | `sheet W · flight school W · handbook W` | `KeyLayout.observe` |
| KB-02 | es QWERTY, Chromium | as above | as above | `sheet W · flight school W · handbook W` | `KeyLayout.learn` |
| KB-02 | es QWERTY, Firefox, Safari | as above | as above | `sheet W · flight school W · handbook W` | `KeyLayout.observe` |
| KB-02 | fr AZERTY, Chromium | as above | as above | `sheet Z · flight school Z · handbook Z` | `KeyLayout.learn` |
| KB-02 | fr AZERTY, Firefox, Safari | as above | as above | `sheet Z · flight school Z · handbook Z` | `KeyLayout.observe` |
| KB-02 | no layout map, nothing pressed | as above | as above | `sheet key above S · flight school key above S · handbook key above S` | `KeyLayout.name` (`PLACES`) |
| KB-03 | en-US QWERTY, Chromium | the thrusters left (the place of A) are labelled as printed: A, on AZERTY Q | UI Events code "KeyA": "a on a US keyboard. Labelled q on an AZERTY (e.g., French) keyboard." | `sheet A / D · flight school A, D · handbook A / D` | as KB-02 |
| KB-03 | en-US QWERTY, Firefox, Safari | as above | as above | `sheet A / D · flight school A, D · handbook A / D` | as KB-02 |
| KB-03 | de QWERTZ, Chromium | as above | as above | `sheet A / D · flight school A, D · handbook A / D` | as KB-02 |
| KB-03 | de QWERTZ, Firefox, Safari | as above | as above | `sheet A / D · flight school A, D · handbook A / D` | as KB-02 |
| KB-03 | es QWERTY, Chromium | as above | as above | `sheet A / D · flight school A, D · handbook A / D` | as KB-02 |
| KB-03 | es QWERTY, Firefox, Safari | as above | as above | `sheet A / D · flight school A, D · handbook A / D` | as KB-02 |
| KB-03 | fr AZERTY, Chromium | as above | as above | `sheet Q / D · flight school Q, D · handbook Q / D` | as KB-02 |
| KB-03 | fr AZERTY, Firefox, Safari | as above | as above | `sheet Q / D · flight school Q, D · handbook Q / D` | as KB-02 |
| KB-03 | no layout map, nothing pressed | as above | as above | `sheet key left of S / D · flight school key left of S, D · handbook key left of S / D` | as KB-02 |
| KB-04 | en-US QWERTY, Chromium | the decoy (the place of Z) is labelled as printed: Z, on QWERTZ Y, on AZERTY W | UI Events code "KeyZ": "z on a US keyboard. Labelled w on an AZERTY (e.g., French) keyboard, and y on a QWERTZ (e.g., German) keyboard." | `sheet Z · flight school Z · handbook Z` | as KB-02 |
| KB-04 | en-US QWERTY, Firefox, Safari | as above (W A S D leave QWERTY and QWERTZ in question, which print Z and Y here) | as above | `sheet key left of X · flight school key left of X · handbook key left of X` | as KB-02 |
| KB-04 | de QWERTZ, Chromium | as above | as above | `sheet Y · flight school Y · handbook Y` | as KB-02 |
| KB-04 | de QWERTZ, Firefox, Safari | as above | as above | `sheet key left of X · flight school key left of X · handbook key left of X` | as KB-02 |
| KB-04 | es QWERTY, Chromium | as above | as above | `sheet Z · flight school Z · handbook Z` | as KB-02 |
| KB-04 | es QWERTY, Firefox, Safari | as above | as above | `sheet key left of X · flight school key left of X · handbook key left of X` | as KB-02 |
| KB-04 | fr AZERTY, Chromium | as above | as above | `sheet W · flight school W · handbook W` | as KB-02 |
| KB-04 | fr AZERTY, Firefox, Safari | as above (W printing Z leaves AZERTY alone) | as above | `sheet W · flight school W · handbook W` | as KB-02 |
| KB-04 | no layout map, nothing pressed | as above | as above | `sheet key left of X · flight school key left of X · handbook key left of X` | as KB-02 |
| KB-05 | en-US QWERTY, Chromium | quitting from the pause (the place of Q) is labelled as printed: Q, on AZERTY A | UI Events code "KeyQ": "q on a US keyboard. Labelled a on an AZERTY (e.g., French) keyboard." | `sheet Q · pause menu Quit round Q · handbook Q` | as KB-02; `index.html` #quit |
| KB-05 | en-US QWERTY, Firefox, Safari | as above | as above | `sheet Q · pause menu Quit round Q · handbook Q` | as above |
| KB-05 | de QWERTZ, Chromium | as above | as above | `sheet Q · pause menu Quit round Q · handbook Q` | as above |
| KB-05 | de QWERTZ, Firefox, Safari | as above | as above | `sheet Q · pause menu Quit round Q · handbook Q` | as above |
| KB-05 | es QWERTY, Chromium | as above | as above | `sheet Q · pause menu Quit round Q · handbook Q` | as above |
| KB-05 | es QWERTY, Firefox, Safari | as above | as above | `sheet Q · pause menu Quit round Q · handbook Q` | as above |
| KB-05 | fr AZERTY, Chromium | as above | as above | `sheet A · pause menu Quit round A · handbook A` | as above |
| KB-05 | fr AZERTY, Firefox, Safari | as above | as above | `sheet A · pause menu Quit round A · handbook A` | as above |
| KB-05 | no layout map, nothing pressed | as above | as above | `sheet key right of Tab · pause menu Quit round key right of Tab · handbook key right of Tab` | as above |
| KB-06 | en-US QWERTY | the radio (M, for music) is the key that prints M, on every layout, and its labels say M | kbdlayout.info KBDFR scancodes: "27 M" (US ; place), "32 OEM_COMMA" (US M place); UI Events code "KeyM": "m on a US keyboard." | `the key printing M: radio · sheet M · handbook M` | `CHAR_ACTIONS`, `Input.onKey` |
| KB-06 | de QWERTZ | as above | as above | `the key printing M: radio · sheet M · handbook M` | as above |
| KB-06 | es QWERTY | as above | as above | `the key printing M: radio · sheet M · handbook M` | as above |
| KB-06 | fr AZERTY | as above | as above | `the key printing M: radio · sheet M · handbook M` | as above |
| KB-07 | en-US QWERTY | the DJ's songs are the keys that print , and . on each of the four layouts (on AZERTY the . with Shift; on a layout that prints them only on keys bound by place, see KB-14), and their labels say , / . | UI Events code "Comma": ",< on a US keyboard.", "Period": ".> on a US keyboard."; KBDFR bottom row "? , \| . ; \| / :"; KBDGR, KBDSP "; , \| : ." | `, songBack · . songNext · sheet , / . · handbook , / .` | `CHAR_ACTIONS`, `Input.onKey` |
| KB-07 | de QWERTZ | as above | as above | `, songBack · . songNext · sheet , / . · handbook , / .` | as above |
| KB-07 | es QWERTY | as above | as above | `, songBack · . songNext · sheet , / . · handbook , / .` | as above |
| KB-07 | fr AZERTY | as above | as above | `, songBack · . songNext · sheet , / . · handbook , / .` | as above |
| KB-08 | en-US QWERTY | the radio button's tooltip names the radio's key, which prints M on every layout | as KB-06; `index.html` #radio title "Radio on / off (M)" | `tooltip M · the key printing M: radio` | `index.html` #radio, `CHAR_ACTIONS` |
| KB-08 | de QWERTZ | as above | as above | `tooltip M · the key printing M: radio` | as above |
| KB-08 | es QWERTY | as above | as above | `tooltip M · the key printing M: radio` | as above |
| KB-08 | fr AZERTY | as above | as above | `tooltip M · the key printing M: radio` | as above |
| KB-09 | en-US QWERTY, Chromium | S D R F X T E G V B K C P print their own letters at their places on all four layouts | KBDFR rows "A a \| Z z \| E e \| R r \| T t …", "Q q \| S s \| D d \| F f \| G g …", "W w \| X x \| C c \| V v \| B b"; KBDGR and KBDSP the same for these letters | `S D R F X T E G V B K C P` | `KeyLayout.name` |
| KB-09 | de QWERTZ, Chromium | as above | as above | `S D R F X T E G V B K C P` | as above |
| KB-09 | es QWERTY, Chromium | as above | as above | `S D R F X T E G V B K C P` | as above |
| KB-09 | fr AZERTY, Chromium | as above | as above | `S D R F X T E G V B K C P` | as above |
| KB-10 | all | the functional keys, alike on every layout: Escape, F1, Tab, Space, Enter, Shift, the arrows | UI Events code, functional keys ("Escape" Esc, "Tab", "Space", "Enter", "ShiftLeft"/"ShiftRight") and the arrow pad | `Escape pause · F1 help · Tab standings · Space fire · Enter confirm · Shift fine aim · ArrowRight turn right` | `KEY_ACTIONS`, `Input.read`, `Input.standings` |
| KB-11 | all | the numeric keypad's Enter has a code of its own; the game's Enter (start, resume, launch) takes it too | UI Events code, numpad: "NumpadEnter" | `confirm` | `KEY_ACTIONS`, `isEnter` |
| KB-12 | all | MetaLeft and MetaRight are the OS key (Command); macOS sends no keyup for a key let go while it is held | UI Events code "MetaLeft": "The Windows, ⌘, Command or other OS symbol key." | `W let go, Shift held` | `Input.onKey`, `MODIFIERS` |
| KB-13 | en | one key, one name in each language: the flight school's keycap and the sheet name Space alike | UNBELEGT: no external rule; the game's own consistency | `flight school Space, Click · sheet Space / Click` | `CONTROLS.keyboard.fire`, the catalogs |
| KB-13 | de | as above | as above | `flight school Leertaste, Klick · sheet Leertaste / Klick` | as above |
| KB-13 | es | as above | as above | `flight school Espacio, Clic · sheet Espacio / Clic` | as above |
| KB-13 | fr | as above | as above | `flight school Espace, Clic · sheet Espace / Clic` | as above |
| KB-14 | US Dvorak, Chromium | on a layout that prints , and . on keys the game binds by their place, the DJ's songs move to the places of the US , and ., and their labels name those keys as the layout prints them; the keys printing , and . keep what their places do | kbdlayout.info KBDDV (US Dvorak: the place of W prints ",", of E ".", of US , "w", of US . "v") and French BÉPO (bepo.fr: the place of G prints ",", of V ".", of US , "g", of US . "h"); UI Events code "Comma", "Period" | `its , nothing · its . overdrive · Comma songBack · Period songNext · sheet W / V` | `DJ_KEYS`, `KeyLayout.djPlace`, `Input.onKey` |
| KB-14 | fr BÉPO, Chromium | as above | as above | `its , torpedo · its . nothing · Comma songBack · Period songNext · sheet G / H` | as above |
| KM-01 | fr AZERTY, Chromium | getLayoutMap() tells what the layout prints at each code (Chromium only, refused where the keyboard-map policy forbids it); without it the keys pressed tell, and the layouts they leave in question; until then a key is named by its place | Keyboard Map §2.3.1 (MDN box: "Firefox None Safari None Chrome 69+"), §4.1 ("The default allowlist for this feature is "self"."); UI Events KeyboardEvent.key | `KeyW Z · KeyA Q · KeyZ W · KeyQ A` | `KeyLayout.learn`, `watchKeyboardLayout` |
| KM-01 | fr AZERTY, Firefox, Safari: the place of W pressed, printing z | as above | as above | `KeyW Z · KeyA Q · KeyZ W · KeyQ A` | `KeyLayout.observe`, `LAYOUTS` |
| KM-01 | de QWERTZ, Firefox, Safari: the place of Z pressed, printing y | as above | as above | `KeyW W · KeyA A · KeyZ Y · KeyQ Q` | `KeyLayout.observe`, `LAYOUTS` |
| KM-01 | map refused, nothing pressed | as above | as above | `KeyW key above S · KeyA key left of S · KeyZ key left of X · KeyQ key right of Tab` | `KeyLayout.name` (`PLACES`) |
| KM-02 | Chromium: US, then the AZERTY map read again | the labels follow a change of the layout: the map read again (the window's focus, layoutchange), a key pressed that prints otherwise than learned | Keyboard Map §3.1: "When the user agent detects that the current keyboard layout has changed, then it MUST fire a layoutchange event" | `KeyW W then Z · redrawn` | `watchKeyboardLayout`, `KeyLayout.version`; `Hud.setKeys`, `School.status` redraw by it |
| KM-02 | Firefox, Safari: the place of W printed w, then z | as above | as above | `KeyW W then Z · KeyA A then Q` | `KeyLayout.observe` |
| KM-03 | fr AZERTY, Chromium | the controls sheet names every key as printed on the Host's keyboard | UI Events code §1 (a code names a place) with the layouts of KB-02 to KB-05 | `Mouse / Arrows \| Z \| Space / Click \| S \| X (hold) \| Q / D \| R / F \| Q D R F twice \| Shift \| T \| E \| G \| W \| V / Right click \| B (hold) \| K (hold) \| C \| M \| , / . \| Esc / P \| Tab (hold) \| F1` | `sheetRows`, `fillSheet` |
| KM-03 | de QWERTZ, Chromium | as above | as above | `Mouse / Arrows \| W \| Space / Click \| S \| X (hold) \| A / D \| R / F \| A D R F twice \| Shift \| T \| E \| G \| Y \| V / Right click \| B (hold) \| K (hold) \| C \| M \| , / . \| Esc / P \| Tab (hold) \| F1` | as above |
| KM-04 | fr AZERTY, Chromium, its list | the Pilot's Handbook names every key as printed on the Host's keyboard, in its lists and its text, in every language | as KM-03 | `Mouse / Arrows \| Z \| Space / Click \| S \| X (hold) \| Q / D \| R / F \| Q D R F twice \| Shift \| T \| E \| G \| W \| B (hold) \| K (hold) \| V / Right click \| C \| M \| , / . \| Esc / P \| Tab (hold) \| F1` | `handbook.html` #controls, `labelKeys` in `src/handbook-page.ts` |
| KM-04 | de QWERTZ, Chromium, its list | as above | as above | `Mouse / Arrows \| W \| Space / Click \| S \| X (hold) \| A / D \| R / F \| A D R F twice \| Shift \| T \| E \| G \| Y \| B (hold) \| K (hold) \| V / Right click \| C \| M \| , / . \| Esc / P \| Tab (hold) \| F1` | as above |
| KM-04 | fr AZERTY, Chromium, its text | as above (the autopilot's, the flip's and the brake's paragraphs) | as above | `T X Z S Z` | `handbook.html` #autopilot, #flip |
| KM-04 | every language | as above | as above | `de es fr keep every key's mark` | `src/i18n/de.ts`, `es.ts`, `fr.ts` |
| KM-05 | fr AZERTY, Chromium | the HUD's keys and the flight school's keycaps name every key as printed on the Host's keyboard | as KM-03 | `drive Z · slide Q, D · dodge Q Q, D D · decoy W · autopilot T · overdrive E · hook V, Right click · torpedo G` | `controlLabels`, `Hud.setKeys`, `Hud.setSchool`, `School.status` |
| KM-05 | fr AZERTY, Firefox, Safari | as above | as above | `drive Z · slide Q, D · dodge Q Q, D D · decoy W · autopilot T · overdrive E · hook V, Right click · torpedo G` | as above |
| KM-06 | en-US QWERTY, Chromium | a label names every bound key as printed, punctuation too: , and . follow what the key prints, so their label holds on every layout | KBDFR: the places of , and . print ; and : on AZERTY | `sheet , / . · the keys printing , and .: songBack, songNext` | `CHAR_ACTIONS`, `SHEET.keyboard` |
| KM-06 | de QWERTZ, Chromium | as above | as above | `sheet , / . · the keys printing , and .: songBack, songNext` | as above |
| KM-06 | es QWERTY, Chromium | as above | as above | `sheet , / . · the keys printing , and .: songBack, songNext` | as above |
| KM-06 | fr AZERTY, Chromium | as above | as above | `sheet , / . · the keys printing , and .: songBack, songNext` | as above |
| TC-01 | all | the touch controls: what each button and stick does, as the sheet and the handbook name them | UNBELEGT: no external standard governs the game's touch buttons (nipplejs is a dependency, not a specification) | external: no source binds the touch controls; their rows are the game's own choice, kept alike in the sheet (src/input/sheet.ts) and the handbook by hand | `src/input/touch.ts`, `SHEET.touch` |

Not decided by any row: what a pad with mapping `""` would mean button by button (the game leaves such a pad alone, GP-18), and the printed caps of the functional keys (German `Umschalt`, Apple's `Return`), which name the same keys.
