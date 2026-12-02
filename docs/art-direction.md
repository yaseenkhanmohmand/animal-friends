# Art Direction: Animal Discovery Games

Hard rule: no pigs anywhere (no pig, boar or piglet), and no pig-like features on any animal (round flat snouts).

## 1. Cheap or scammy vs premium

**Things that look cheap or scammy:**
- Fully saturated rainbow colours (#FF0000, #00FF00), and more than one bright accent on the same screen.
- Comic-style or bubble fonts, outlined text, WordArt-style gradient text, more than two type sizes on a screen.
- Thick black drop shadows, glossy bevels, lens flares and sparkle overlays.
- Coins, gems, timers, padlocks, "FREE!" badges, red notification dots. Anything that looks like a shop or an ad makes parents suspicious straight away.
- Crowded screens with ten or more targets, borders around everything, busy patterned backgrounds.
- Mixed icon styles, such as emoji next to clip-art next to 3D renders.
- Constant bouncing, shaking or flashing, and loud looping music.
- An app icon with a busy scene, text in the icon, or a stock cartoon face.

**Things that look premium:**
- Warm off-white background, with one accent colour per screen used for meaning.
- One rounded sans-serif typeface, used at large sizes with plenty of space.
- Soft shadows in a single direction, matte surfaces, flat colour shapes.
- At most 4 to 6 large targets, each at least 88px.
- Calm motion: about 200 to 350ms ease-out, with one small celebration when the child succeeds.
- An icon that is one character on a flat colour field.
- No visible "parent zone" clutter. Settings go behind a long-press.

## 2. Visual identity

**Name ideas** (all original, but the parent should check app stores, domains and trademarks before using one):
- **Little Hoofprints**
- **Burrow & Bloom**
- **Pawdle Meadow**

**Palette** (contrast checked against WCAG; text is #2A2B3D):

| Role | Hex | Contrast with text |
|---|---|---|
| Background (cream) | #FFF7EC | 13.1:1 |
| Surface (cards) | #FFFFFF | 13.9:1 |
| Accent: coral | #F2866B | 5.6:1 |
| Accent: sun | #F7C55A | 8.7:1 |
| Accent: leaf | #7CC49A | 6.8:1 |
| Accent: sky | #78B8E6 | 6.5:1 |
| Accent: lilac | #B79CE0 | 5.9:1 |
| Text | #2A2B3D | — |
| Muted text | #5E6075 | 5.8:1 on background |

- Labels on accent buttons are always dark text (#2A2B3D). White text fails on every accent (2.0 to 2.5:1).
- If a white label is ever needed, use a deep variant instead: coral #B9472F (5.2:1) or leaf #2F7A55 (5.2:1).

**Typeface:**
- Bundle **Nunito** as a variable font (woff2, about 60 KB with a Latin subset), using weights 700 and 800. Licence: SIL Open Font License 1.1, which allows bundling and needs the OFL.txt file shipped alongside it.
- Fallback stack: `ui-rounded, "SF Pro Rounded", "Nunito", system-ui, sans-serif`.

**Shape, shadow and spacing rules:**
- Corner radius: 24px for cards, 999px (pill) for buttons, 16px for small chips.
- Shadow: `0 6px 0 rgba(42,43,61,.08), 0 10px 24px rgba(42,43,61,.08)`.
- Pressed state: move the element down 4px and remove the first shadow layer.
- Spacing: an 8px grid, 24px gutters, and at least 16px between tap targets.

## 3. Illustration style guide

- **Shape language:** chunky, rounded geometric shapes. Head is about 45% of body height (baby-like proportions). Short, stubby limbs.
- **Lines:** no outlines. Shapes are defined by flat colour, plus one darker tone of the same hue for the belly, ears and cheeks.
- **Texture:** a subtle paper or gouache grain, applied the same way every time. No gradients, no 3D look, no fur strands.
- **Eyes:** two solid dark ovals (#2A2B3D) with one small white highlight at the top left. Always a small smile. No eyelashes, and no teeth showing.
- **Pose:** standing or sitting, three-quarter view facing left, the whole body visible, friendly and still.
- **Palette limit:** each animal uses no more than 4 colours, taken from the app palette plus natural tones. Pink is only allowed for cheeks and noses.
- **Lighting:** flat, coming from the top left. One soft shadow ellipse under the feet, which can be removed later.
- **Background and canvas:** transparent PNG, 1024×1024, with the animal centred and 10% padding on every side. The longest side of the animal should be about 820px, with the feet resting at the same baseline (around y=900). Save as `assets/animals/<id>.png`.
- **Avoid:** text, scenery, props, realism, scary expressions, open mouths with teeth, and anything pig-like. That includes round snouts on bears and hippos, so prompt for a small oval nose instead.

### Dinosaurs

Use the same master paragraph and the same proportions as the animals: head about 45% of body height, stubby limbs, no outlines.

**Keeping them cute:**
- Closed-mouth smile and the standard oval eyes with one highlight.
- No teeth, claws or spikes showing as sharp points. Round off every spike, plate and horn.
- No red or dark-green "danger" colours. Use the app accents in soft versions.
- No roaring or lunging poses.

**Keeping them distinguishable.** Each dinosaur gets one big feature that is exaggerated so it shows clearly in silhouette, plus its own main colour:

| Dinosaur | Signature feature | Main colour |
|---|---|---|
| T-rex | Big head, tiny arms, thick tail | Leaf green |
| Triceratops | Wide round frill, three blunt horns | Sky blue |
| Stegosaurus | Row of large rounded back plates, tail with 4 blunt tips | Sun yellow body, coral plates |
| Brachiosaurus | Very tall neck. Fit it on the canvas by keeping the body small, not by shrinking the whole animal | Lilac |
| Velociraptor | Slim, leaning forward, feather crest and a fluffy tail. Make the claw a soft nub | Coral |
| Ankylosaurus | Low wide body, bumpy back, round tail club | Warm brown-orange |
| Spinosaurus | Tall rounded sail on the back, long snout. Keep the snout narrow and crocodile-like, never round | Teal-blue |
| Pteranodon | Wings spread, long head crest, standing or perched | Sky-lilac |

**Silhouette test.** Fill each approved dinosaur solid black (`brightness(0)`) and view them side by side at 120px:
- If two can be confused, exaggerate the signature feature and generate again.
- T-rex and Velociraptor are the most likely pair to clash. Keep the T-rex upright and heavy, and the Velociraptor slim, leaning forward and fluffy.

**Canvas.** Use the same baseline and 10% padding as the animals. Brachiosaurus and Pteranodon may use the full height, but must stay inside the padding.

**Generation.** Generate the dinosaurs as their own 2×2 sheets, and attach the approved lion as the style reference so they still match the animal set.

### Keeping separate generations consistent

I recommend all three of these together:
1. Reuse the master style paragraph (section 4) word for word every time.
2. Run every generation in one ongoing ChatGPT conversation, and attach the first approved animal as a reference image for each new one ("match this exact style").
3. Generate in sheets of 4 on a 2×2 grid of equal cells, then cut them apart. This gives the strongest consistency.

Approve the lion first and treat it as the "style anchor" for everything after it. If ChatGPT won't give a real transparent background, ask for a flat #FF00FF background and remove that colour afterwards.

## 4. Prompts

**Master style paragraph** (paste this word for word every time):

> Children's picture-book character illustration, flat vector shapes with subtle gouache paper grain, no outlines, chunky rounded geometric forms, big head and small body, short stubby limbs, solid dark oval eyes with one tiny white highlight top-left, small gentle smile, rosy cheeks, maximum four flat colours plus one darker shade for belly and ears, soft flat light from top-left, three-quarter view facing left, full body, standing calmly, centred on a 1024×1024 transparent background with 10% empty padding on all sides, one faint soft shadow ellipse under the feet, no text, no scenery, no props, no gradients, no 3D, matching the reference image exactly in style.

**Per-animal line pattern:**

`[Master paragraph] Subject: a [animal], [2–3 defining features], colours: [colours].`

### Animal examples

- **Lion:** `[Master paragraph] Subject: a lion cub, golden mane as one scalloped round shape, small tufted tail. Colours: sun yellow #F7C55A, warm orange mane, cream muzzle.`
- **Elephant:** `[Master paragraph] Subject: a baby elephant, large round ears, short curled trunk, small tusk-free face. Colours: sky blue-grey, lighter inner ears.`
- **Penguin:** `[Master paragraph] Subject: a penguin chick, egg-shaped body, tiny flippers, small orange beak and feet. Colours: navy #2A2B3D, white belly, orange.`
- **Frog:** `[Master paragraph] Subject: a frog, sitting, wide round body, big eyes on top of the head. Colours: leaf green #7CC49A, pale green belly.`
- **Owl:** `[Master paragraph] Subject: an owlet, round body, feather tufts on the head, belly marked with simple scallop shapes, tiny wings. Colours: lilac #B79CE0, cream belly, sun-yellow beak.`

### Dinosaur examples

- **T-rex:** `[Master paragraph] Subject: a friendly baby T-rex, big round head, tiny stubby arms, thick tail resting on the ground, mouth closed in a small smile, no teeth visible. Colours: leaf green #7CC49A, pale green belly, darker green back spots.`
- **Triceratops:** `[Master paragraph] Subject: a friendly baby Triceratops, wide round neck frill with scalloped edge, three short blunt rounded horns, sturdy four legs. Colours: sky blue #78B8E6, lighter blue frill inside, cream horns.`
- **Stegosaurus:** `[Master paragraph] Subject: a friendly baby Stegosaurus, a row of five large rounded leaf-shaped back plates, small head, tail ending in four soft rounded tips, four short legs. Colours: sun yellow #F7C55A body, coral #F2866B plates, cream belly.`

### Scenery pieces

Use the same master paragraph, but replace "character … full body" with "object":
- **Bush:** a rounded bush made of three overlapping circles, in leaf green.
- **Egg:** a speckled cream egg standing upright.
- **Gift box:** a coral box with a sun-yellow ribbon bow, lid slightly lifted.
- **Cloud:** a soft white cloud made of three bumps.
- **Bubble:** a translucent sky-blue circle with one white crescent highlight.

### App icon

> [Master paragraph style] App icon, 1024×1024, solid coral #F2866B background filling the whole square, no padding, the lion's head only, centred and filling 60% of the square, facing forward, no text, no border.

Export it with a square background; iOS rounds the corners itself.

## 5. Silhouettes

Don't generate silhouettes as separate images. Make them in code from the same PNG:
- CSS: `filter: brightness(0) opacity(.35)`. On a coloured background, use a mask instead: `mask-image: url(png); background: #2A2B3D33`.

Because the silhouette is made from the same file at the same position, it lines up with the colour image pixel for pixel. Undiscovered album slots should use the same treatment at a lower opacity (around .2).

One consequence: if each animal has a different outline, the shadow match game works. So reject any generation whose silhouette can't be recognised, and run the dinosaur silhouette test from section 3 on the whole set.

## 6. What to check when reviewing screenshots

- [ ] Only one accent colour is dominant on each screen, and nothing uses a pure saturated colour.
- [ ] All text is at least 4.5:1 and labels on accent buttons are dark.
- [ ] Tap targets are 88px or larger, with 6 or fewer per screen.
- [ ] All animals sit on the same baseline at the same scale, and their eyes and grain look alike.
- [ ] Emoji and illustrations are never mixed on the same screen.
- [ ] Silhouettes line up exactly with the colour art.
- [ ] Nothing looks like money, ads, locks or timers.
- [ ] Every animal is free of pig-like features, including round flat snouts.
- [ ] No dinosaur shows teeth or sharp points.
- [ ] All 8 dinosaurs pass the side-by-side silhouette test at 120px.
- [ ] Layout holds at 360px width and with the iPhone notch and safe areas.
- [ ] Motion is calm, and reduced-motion settings are respected.
- [ ] The app icon still reads clearly at 60px.
