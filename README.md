# Animal Friends

Eleven gentle touch games for a 3-year-old, built around meeting new animals (and some dinosaurs),
plus a picture book of the animals found. Nothing to read, no scores, timers, ads, purchases, links
or settings. Every finished round earns a star and, usually, a new animal for the album; new animals
arrive in a fixed, gentle order (familiar pets and farm animals first). Dinosaurs only come from the
eggs, and appear in the other games once they have hatched.

Every animal, food and icon is an original flat drawing made in code (`js/art.js`), in the style
of `docs/art-direction.md`: rounded shapes, big heads, two dark oval eyes, small closed smiles,
no teeth and no round flat snouts. Dinosaurs are friendly; the pteranodon is a flying reptile, never
called a dinosaur.

The home screen has two pages of six big picture tiles, with big arrow buttons and page dots.

| Game | What he does |
| --- | --- |
| Find the animals | Taps bushes, eggs, gifts and clouds; an animal pops out, says hello and goes into the album. While he looks, a hiding place sometimes rustles and an ear peeks out; about one round in ten, a butterfly flutters out of one and its animal sneaks in from the side. |
| Matching pairs | Flips cards to find two the same; every flip says the animal's name. Starts with 2 pairs, then 3, never more than 4. |
| Shadow match | Puts each animal on its shadow, by dragging **or** by tapping the animal and then the shadow. No animal sits right beside its own shadow. |
| Animal puzzle | Builds a big picture from 2 pieces (later 4), by dragging or tap-then-tap. |
| Pop the bubbles | Pops big, slow bubbles with animals inside. Every other round is a listening round: "Pop the bubble with the duck!", with the duck also shown big at the top (so it works with the sound down). Any other bubble is still fine to pop. |
| My animals (album) | A field guide of the animals he has found, four a page (six on tall phones). After them, at most two soft patches of grass with footprints hint that more friends are out there; there is no grid of grey silhouettes and no counting. Tapping an animal opens a big page that says its name, sound and feature and shows what it eats. Dinosaurs and the pteranodon live on their own Dino Valley pages (green tint, a little volcano). |
| Tickle the animal | A toy with no goal. Belly: giggle and wobble. Head: boop, or a sneeze every third tap. Feet: a hop. Lots of quick taps: it rolls right over. Little hearts pop off where he touches; the head, belly and feet are worked out from each drawing. A big arrow brings another animal from the album (the first familiar animals while the album holds fewer than two). It blinks, stretches and looks around when left alone. |
| Hatch the egg | Five taps crack a big speckled egg (a crack and a peep each time); a baby tumbles out, says its name in chunks and then whole, and joins the album. Fixed order: Triceratops, Brachiosaurus, Stegosaurus, Ankylosaurus, Pteranodon, Velociraptor, Spinosaurus, then T-rex. After that, eggs re-hatch known ones. |
| Whose footprints? | Taps the glowing footprint to follow a trail of 4 or 5 prints (as many as fit the screen) to a bush (or a fern in Dino Valley); the last reveals who made them. Big animals leave big prints. Now and then big prints turn out to be a tiny animal's, as a joke. |
| Peekaboo windows | Animals peek out of four big windows, one at a time, for 4 seconds each. Tapping one makes it pop out and say hello. Missing one or tapping an empty window is fine: it comes back. Five catches end the round. |
| Feed the animal | A hungry animal and two big foods. Tapping (or dragging) the right food gives a happy munch; the other gets a funny face and "No thank you, I like leaves!" The funny food is always one it truly does not eat; dinosaurs and the pteranodon choose between leaves and meat. |
| Colour the animal | A big line drawing and six big paints. Tapping a part fills it; scribbling across parts fills each one; a tap on an outline or just outside fills the nearest part. No wrong colours, nothing has to be finished. When every part has a colour the animal wiggles and says hello, and the next arrow pulses. The eraser clears the picture; his latest colouring of each animal is kept. |

It is a plain static web app: HTML, CSS and JavaScript modules. No build step, no dependencies.
It works offline once loaded, and can be added to the phone's home screen.

## Run it on your computer

```sh
cd children_games
python3 -m http.server 8080
```

Then open <http://localhost:8080>. (Opening `index.html` straight from disk will not work,
because browsers block JavaScript modules on `file://` pages.)

## Play it on a phone on the same Wi-Fi

1. Start the server as above, but let other devices reach it:
   `python3 -m http.server 8080 --bind 0.0.0.0`
2. Find the computer's local IP address. On a Mac: `ipconfig getifaddr en0` (for example `192.168.1.23`).
3. On the phone, open `http://192.168.1.23:8080`. Always use the same address and port: the album is saved
   per address, so a different one starts an empty album.
4. Add it to the home screen: in Safari use **Share > Add to Home Screen**; in Chrome on Android use **menu > Add to Home screen**. It then opens full screen like an app.

Things to know:

- Offline mode (the service worker) only works over `https://` or `localhost`. Over a plain
  `http://192.168...` address the games still work, but they need the computer to be running.
  For true offline use, put the folder on any static host with HTTPS (GitHub Pages, Netlify, and so on).
- Sound starts after the first tap (phones require that). There is no sound switch: use the phone's
  volume buttons. No sound on an iPhone? Check the silent switch, and press volume up while a game is talking.
- Add it to the home screen first and only play from the icon: on iPhone, a Safari tab and the
  home-screen app keep separate albums, and Safari clears a tab's data after 7 days without a visit.
- Leaving a game needs a one-second press-and-hold on the house button, so little hands do not exit
  by accident.
- To keep little fingers inside the app, turn on **Guided Access** (iPhone: Settings > Accessibility >
  Guided Access, then triple-click the side button in the app) or **screen pinning** (Android:
  Settings > Security > App pinning).

## What it keeps

Only on the phone, in the browser's storage for this site: the animals found, a few round counters
and his latest colouring of each animal. Anything read back is checked, so data from an older version
can never break a game. Nothing is collected or sent anywhere; the app
only ever loads its own files. To clear it, clear this site's data in the browser settings.

## Adding real pictures

All animals are listed in `js/animals.js` (id, group, name, sound word, colour, what it eats,
footprint shape and size) and drawn in `js/art.js`. To use a real illustration instead, save it as:

```
assets/animals/<id>.png
```

for example `assets/animals/lion.png` or `assets/animals/triceratops.png`, and add its id to the list
in `assets/animals/index.json` (for example `["lion", "triceratops"]`; it starts as `[]`). No code
change is needed: the app reads that one list at start and uses the picture instead of the drawing
for the ids in it. Then bump `CACHE` in `sw.js` so phones pick the new pictures up. Tips:

- Square PNG with a transparent background, about 512x512, the animal filling most of the square.
- The transparent background matters: the shadow game makes silhouettes from the picture's shape.
- The colouring game always uses the line drawings from `js/art.js`.

## Voice

Every spoken line has a key in `assets/audio/phrases.json` (`{ "key": "Text to speak" }`).
Recorded clips live in `assets/audio/voice/<key>.mp3` (for example `assets/audio/voice/lion.mp3`).
Only if a line has no recorded clip at all does the phone's own built-in voice read it (only a voice
that runs on the device, never an online voice); a recorded line is never swapped for the robot voice
(if sound is not ready yet, that line is skipped). Games wait for each line to finish before moving
on, up to a cap, so nothing is cut off. Voice plays clearly above the quieter sound effects. The service
worker caches every clip listed in the manifest for offline use.

After changing any text in `phrases.json`, regenerate its clip with `tools/make_voice.py` and bump
`CACHE` in `sw.js`. `node --test` reports any phrase whose clip still says the old text.

## Tests

```sh
node --test
```

The tests cover the pure game logic (shuffling, the fixed order of new animals with none skipped,
dinosaurs only after hatching, pair sizes, puzzle pieces, snap distances, layout, tickle zones for
every drawing, egg order and cycling, footprint trails and their spacing, peek scheduling, food
choices, listening rounds, bubble lanes, look-alike shadows, colouring for all 32 drawings), the
phrase manifest against the code in both directions, one clip per phrase with matching text, the
voice timing budget, praise reachability, the service worker's file list, saved-data robustness, the
drag state machine and stylesheet animation conflicts. They need no dependencies.

## Files

```
index.html, manifest.webmanifest, sw.js   app shell (with a no-words recovery), install info, offline cache
css/style.css                             all styles (design tokens at the top)
js/app.js                                 home screen, routing, screen transitions, browser guards
js/animals.js                             the animal and food data
js/art.js, js/shapes.js                   the drawings, and the geometry for colouring (tested)
js/logic.js                               pure, tested helpers
js/audio.js                               voice lines (timed on the recordings) and sound effects
js/picture.js                             draws an animal (PNG if listed, else the drawing)
js/drag.js, js/ui.js, js/reward.js        drag helper, shared UI, end-of-round reward
js/storage.js                             saved progress
js/games/*.js                             one module per game, plus the album
assets/animals/                           real pictures, listed in index.json
assets/audio/phrases.json, voice/         spoken lines and recorded clips
icons/                                    app icon
screenshots/                              every screen, portrait (360x640) and landscape (640x360)
tests/                                    node tests
```

## Before handing the phone over: a real-phone check

Only a person with the phone can confirm these.

1. iPhone, silent switch on: is there sound? The first tile tap should speak in the recorded voice.
2. Volume buttons change the volume while a game talks; the voice is clearly louder than the effects;
   the footsteps in "Whose footprints?" can be heard.
3. Mid-game, take a call or open the app switcher for 10 s and come back: sound returns on the next
   tap, still in the recorded voice.
4. Lock the phone or switch apps during Peekaboo: no sound carries on.
5. Safari tab, portrait and landscape: nothing hidden under the address bar, toolbar or notch; rotate
   twice and the layout recovers.
6. Add to Home Screen: the icon looks right, opens full screen, starts on the home page.
7. Once on https: open it, wait a minute, turn on airplane mode, close and reopen from the icon, and
   play three games with voice.
8. Long-press, pinch, double-tap and pull down in a game: no zoom, menu, selection or refresh.
9. Hold the house button for a second and lift the finger: it stays on the home screen.
10. Drag in Shadow match and Puzzle with a second finger or palm resting on the screen.
11. Play 15 minutes across all games on the oldest phone he will use: no reload, stutter or heat.
