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

- **Brightness first.** The research record names no best colour for cats, so an
  animal stands out by brightness. The contrast of each animal against its
  background is between .74 and .88 (Michelson, natural variant).
- **Move, stop, move.** Dashes last 1 to 3 seconds and freezes 2 to 6 seconds,
  mostly short ones; in the "continuous" variant a freeze is meant to last at
  most .9 seconds. Birds are the exception there: half of their stops are about
  a second, and one may wait several seconds while the other flies. The koi
  swims in strokes: it gathers, pushes, glides a long way and comes nearly to a
  stop for 2 to 3 seconds. Nothing stays still for more than 8 seconds before
  the finale, except in a calm pause, under a paw and just after, or behind
  cover.
- **Whole bodies.** Legs step as far as the beetle or the mouse walks; the tail
  pushes when the koi speeds up; a bird's wing beats in flight and stays half open
  under a paw.
- **A touch has an answer, never a reward for more.** Every pat on an uncovered
  animal gets a twitch and a trace; a miss leaves a fainter trace. The first pat
  also gets the scene's own response: the animal holds still for about a second,
  then leaves. For 2.5 seconds after that hold, further pats only make it twitch. A
  trace fades within 1.2 seconds. Contacts add no speed, sound, animals, contrast
  or time, and television takes no touches.
- **Caught, not hurt.** A paw that stays down for .25 seconds, or a second pat
  within 1.5 seconds, pins the animal, for at most 5 seconds. It then lies limp
  for 2 to 3 seconds and leaves no faster than its base speed, without darts for 4
  seconds. It cannot be caught again for 4 seconds after the pin ends.
- **Calm pause.** 12 touches within 6 seconds, hits and misses counted, rest the
  scene for 6 to 8 seconds. This is an editorial safety cap, not a measured feline
  threshold.
- **Sound follows the animal.** Short, quiet and wide in pitch, at most 1.2
  seconds, at least 7 seconds apart, soft at the start, nothing above 16 kHz. A
  movement sound starts only when the animal sets off; a bird calls only while it
  sits. Every session starts muted.
- **Every scene ends in view.** The beats are invitation, passage, occlusion,
  reappearance, contact response, a rest of at most 5 seconds, a wind-down of
  about 15 percent of the scene (speeds times .7, no darts) and a finale of
  about 10 seconds of visible rest. An animal that is patted until the end may
  first take a few seconds of the finale to come out from cover.

The animals, each with its own way of moving:

- **Birds.** Two to four hops, or about one time in three a short flight after a
  small crouch; pecking and tail flicks. The two birds take turns unless a paw,
  cover or a long sit moves one; in the "continuous" variant both may hop at
  once, but only one flies. Sitting or hopping birds do not overlap, and now and
  then one goes behind the planter and comes out head first. Caught: wings half
  open, then head lowered, one shake, and it hops off.
- **Koi.** Some turns start with one tail flick. Now and then it rises and leaves
  one or two rings, never in answer to a touch. Under the lily pads it waits with
  only its head out. Caught: the tail beats, then it lies slightly on its side.
- **Moth.** It quivers for .4 to .8 seconds before take-off, flies an erratic 1 to
  3 seconds and then comes in to land, and sits for 2 to 4.8 seconds anywhere on
  the usable area. It hides behind the painted lantern and the plant. Caught: an
  uneven wingbeat, then flat; it folds its wings once and crawls off before it
  flies.
- **Beetle.** Runs of differing speed with antenna twitches. It goes under the
  right fern, the only frond broad enough, and shows antennae and head first. A
  pat on a crawling one can send it there, no faster than its base speed; in low
  motion, in the reappearance and before a rest it turns back instead, and
  beside the fern, during a visit and in the wind-down it only stops. Caught: it
  paddles, tips onto its back and rights itself.
- **String.** Two to four tugs per pull; the tail follows the knot's path and
  never folds onto itself. It flicks in some freezes and slides out from under the
  painted paper at the lower right. The whole visible string can be touched. Held:
  taut from paw to knot, or the tail straightens if held at the knot; then slack.
- **Mouse.** It runs along the skirting board and across the floor, in and out of
  its hole, nose first. Its sound is a scurry, never a squeak. Caught: weak
  scrabbling, then flat on its side, without injury.

In low motion there is one animal, it travels more slowly, and a catch only lies
still.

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
wide (a tablet at close range). "Moving" means faster than 1.3 degrees per
second; the values come from 24 simulated runs per scene without touches, up to
the finale. On a television across the room, about 28 degrees wide, multiply by
.74.

| Scene | Middle speed | Fastest |
| --- | --- | --- |
| Birds | 3.3°/s | 6.4°/s |
| Koi | 2.5°/s | 6.1°/s |
| Moth | 3.1°/s | 8.5°/s |
| Beetle | 3.4°/s | 6.1°/s |
| String | 4.4°/s | 8.7°/s |
| Mouse | 5.2°/s | 9.1°/s |

Thresholds from trained cats and test patterns do not say which speed a cat at
home notices or likes. They only say that slower movement risks being missed.

### On catching

This note is a design reason, not part of the closed evidence ledger. A survey of
618 cat guardians found that more laser-pointer play went with more reported
repetitive behaviours, a correlation only and not about tablets ([Kogan and Grigg
2021](https://doi.org/10.3390/ani11082178)). A thesis on object play in adult
cats found size, texture and movement the most important stimuli, with the most
intensive play for small moving toys covered in fur or feathers ([Hall 1995,
University of Southampton](https://eprints.soton.ac.uk/459217)). No study known
to us shows that an on-screen catch satisfies a cat; that is why the scene ends
with the offer of a real toy.

## Do not

- Use lime for anything but the main action, a switch that is on, and the focus
  outline on ink.
- Add a second typeface or a beige ground.
- Put a shadow, glow or gradient behind text or cards.
- Use the red dot as decoration.
- Speed a scene up, flash, or add sound to win a cat's attention back.
