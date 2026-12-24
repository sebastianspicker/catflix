# Design guide

Catflix borrows the look of a streaming service and points it at a cat. The page
is loud and flat; the scenes are dark and quiet. One idea holds both together: a
red dot that somebody is watching.

## Logo

- **Wordmark.** Lowercase "catflix". The dot of the i has rolled off its stem into
  the x. It is drawn in [`src/ui/Logo.tsx`](../src/ui/Logo.tsx).
- **Eye icon.** A round cat's eye with a slit pupil in ink; the red dot sits at
  its upper right edge. It is for places without room for a word: browser tab,
  Home Screen, avatar.
- Never show the wordmark and the eye side by side. That would be two red dots.
- Use the wordmark in ink on purple, lime or white, and in white on ink.
- Do not outline it, tilt it, recolour the dot, or set the name in another font.
- Both are reserved and not under the MIT License; see the [asset
  notice](../NOTICE.md).

## Colour

| Role | Colour | Use |
| --- | --- | --- |
| Page | `#c687f4` purple | The ground of the catalogue and dialog heads |
| Ink | `#080b20` | Text, frames, the player, the panel beside the lead scene |
| Action | `#8ee957` lime | The main action: Prepare, Start, Save, Read |
| Reading | white | Forms, records, the research text |
| Watched | `#ff453a` red | Only the dot, on ink or with an ink outline |
| Stop | `#b13029` dark red | Stop, delete, warnings |

Red on purple has a contrast of 1.33:1, so the dot never carries meaning alone
there. Every text on the site reaches at least 4.5:1.

## Type

Archivo, one variable file. Headlines use weight 900 and width 125. A screen has
one headline in capitals; section headlines and everything else are in sentence
case. Body text is
16 px, and nothing is smaller than 12 px.

## Rings

Rings with a dot mean there is something to watch. Rings without a dot mean empty.
A partly drawn ring shows how much of a scene had passed.

## Words

Catflix speaks as a small cinema with three very serious referees: scenes,
programme, curator, watchlist, referee's note. The joke never covers a safety
sentence, and no text says or suggests that a cat enjoys, prefers or needs
anything. See the [product principles](../PRODUCT.md).

## Scenes

The rules come from the [research record](research/feline-perception.md); the
numbers are design choices.

- **Brightness first.** Colour differences are weak cues for cats, so an animal
  stands out by brightness. The contrast of each animal against its background is
  between .74 and .88 (Michelson, natural variant).
- **Move, stop, move.** Bird, moth, beetle and string rest for about half of a
  scene or more. The koi only slows down.
- **Whole bodies.** Legs step as far as the beetle walks; the tail pushes when the
  koi speeds up; the wing beats only in the air.
- **A touch has an answer, never a reward for more.** The animal holds still, then
  leaves at its ordinary speed. The trace fades within 1.2 seconds. Contacts add no
  speed, sound, animals, contrast or time, and three in 20 seconds bring a rest.
- **Sound follows the animal.** Short, quiet and wide in pitch, at most 1.2
  seconds, at least 7 seconds apart, soft at the start, nothing above 16 kHz.
  Every session starts muted.
- **Every scene ends in view.** The last thing shown is a resting animal.

### A note on speed

This note is a design reason, not part of the closed evidence ledger. Cats need
faster movement than people to notice that something moves. In one laboratory
study their thresholds lay between .6 and 2.3 degrees per second, against about
.05 for people ([Pasternak and Merigan
1980](https://doi.org/10.1037/h0077806)). A paper on motion detection
in dogs lists cat thresholds between 1.3 (moving dots) and 6.4 (turning crosses)
from earlier work ([Lõoke and others
2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7769578)).

The table shows the speed of each animal while it moves, for a scene 38 degrees
wide (a tablet at close range). On a television across the room, about 28 degrees
wide, multiply by .74.

| Scene | Middle speed before | Middle speed now | Fastest now |
| --- | --- | --- | --- |
| Birds | 1.7°/s | 1.5°/s | 11.7°/s |
| Koi | 0.5°/s | 1.9°/s | 4.6°/s |
| Moth | 2.2°/s | 2.6°/s | 8.8°/s |
| Beetle | 1.0°/s | 3.0°/s | 6.0°/s |
| String | 1.1°/s | 1.7°/s | 8.7°/s |

Thresholds from trained cats and test patterns do not say which speed a cat at
home notices or likes. They only say that slower movement risks being missed.

## Do not

- Use lime for anything but the main action, a switch that is on, and the focus
  outline on ink.
- Add a second typeface or a beige ground.
- Put a shadow, glow or gradient behind text or cards.
- Use the red dot as decoration.
- Speed a scene up, flash, or add sound to win a cat's attention back.
