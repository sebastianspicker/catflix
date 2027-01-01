# Changelog

Notable changes to Catflix are documented here. This project follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and uses semantic
versioning once a release is tagged.

## Unreleased

### Added

- A sixth scene, "The Mouse in the Skirting Board", with pictures drawn as
  vectors and a quiet scurry
- Animals can be caught: a paw that stays down, or a second pat, pins the animal,
  which lies limp for a moment and then leaves. Every pat on an animal is
  answered with a twitch and a trace.
- At the end of a scene, the observation form suggests a real toy or a treat
- A Content-Security-Policy in the built page: only the site's own files run or
  load
- A `/demo` screenshot tour on the site, plus secret scanning and Dependabot in CI
- Public alpha documentation and a maintained screenshot gallery
- Browser-local history for observations, legacy notes, and comparison links,
  with bounded pagination and individual deletion
- Automatic pairing of compatible canonical contrast and motion A/B runs
- Validated import preview before an atomic seven-store replacement
- MIT licensing for the software and original project documentation
- GitHub Actions build and deployment of Pages artifacts
- Contributor and private vulnerability reporting guidance
- Synthesized scene sound with the Web Audio API; sound stays optional, starts
  muted, and is generated locally rather than loading a recording
- The package version and build commit are shown below the catalogue, so bug
  reports can name the build they were made against
- Known issues for alpha testers, linked from the README and the bug form

- Damaged records are counted in "Your records" and can be deleted there
- A download of all stored records when "Your records" cannot open
- A switch for the quiet background sound, separate from scene sound
- The setup dialog names the signs for an immediate stop and what vulnerable
  cats need, with a link to the full list
- A notice that Safari deletes a site's data after seven days without a visit
- The licence texts of the bundled libraries, published as `licenses.md`
- Private vulnerability reports through GitHub

### Changed

- Scene content revision `2027.01.01.3`. Every seeded run changes again, and the
  first half of an A/B comparison recorded with an earlier revision can no longer
  be completed.
  - Animals dash, freeze and dash: birds hop and fly short ways, the koi swims in
    strokes, the moth flutters and lands, the beetle hides under a fern, and the
    string is pulled in tugs.
  - Scenes end with a slower wind-down and about ten seconds of visible rest. No
    animal stays still for long before that.
- The rest after three contacts in 20 seconds is replaced by a calm pause of 6 to
  8 seconds after 12 touches within 6 seconds
- Watchlist and progress hold six entries. A backup with the mouse scene cannot
  be imported into an older build.
- A new look for the whole site: a wordmark and an eye icon, the Archivo typeface
  served with the site, one set of colour roles, and rings that mark something to
  watch. One scene leads the catalogue, a different one each day.
- Catflix can be added to the Home Screen with its own icon
- Clearer wording in the setup, the player, the observation form, the curator and
  the scene notes
- Scene content revision `2026.12.24.1`. Every seeded run changes again, and the
  first half of an A/B comparison recorded with an earlier revision can no longer
  be completed.
  - Animals move with their own bodies: the beetle walks on six legs, the koi
    swims with its tail, the bird beats a real wing, and the moth folds its wings
    without shrinking its body. The string carries a slow wave and ends in a knot.
  - The koi, the beetle and the string move faster, because their old speeds were
    close to the slowest movement cats detect in laboratory tests. The authored
    top speed of the bird and the moth is unchanged, and long pauses stay.
  - The moth and the beetle are brighter against their backgrounds.
  - Resting animals make small movements: a tilted head, a twitching antenna, a
    wing that half folds. None in low motion or in the finale.
  - A touched animal holds still for a moment before it moves away, and the touch
    leaves a small fading trace.
  - Wing, water, paper, leaf and fabric sounds are longer and cover a wider range
    of pitches. They are no louder than before.
- Scene content revision `2026.12.22.1`. Every seeded run changes, and the
  first half of an A/B comparison recorded with an earlier revision can no
  longer be completed.
  - Scenes keep their shape on every screen: upright screens show dark bands
    instead of cutting off the sides, and animals stay in the visible part.
  - The koi is opaque again, swims head first, and rests at the end.
  - Cover follows the outlines of plants and rocks. Animals stay covered only
    briefly and always end in view.
  - Animals turn gradually after a touch. The beetle crouches or heads for the
    right fern and no longer vanishes.
  - Touches no longer count during the finale.
- One room check replaces the four check boxes of the setup dialog. It counts
  for the day, and unticking it takes effect at once
- The calm-pause reminder covers the owner bar, never the scene
- Low scene motion is preselected when the system asks for reduced motion
- Automatic pairing needs a recorded cat
- Watchlist changes from several open tabs are all kept
- The production build also checks the data that drives the simulation and
  compares every picture with its recorded checksum
- Scene content revision `2026.12.12.1`: the five encounters were reworked
  to suit how cats see and hear.
  - The koi and red rope are brighter against their backgrounds in dim light.
  - The bird and moth beat their wings.
  - Subjects hide behind real scenery instead of fading out.
  - Moth landings and bird perches sit in the open.
  - Touching a subject makes it crouch instead of growing.
  - Behaviour no longer repeats in an exact loop, and most moving subjects
    make occasional brief darts within each scene's speed limit.
  - The "enhanced" contrast variant brightens the subject instead of
    darkening the scene.
  - Observations recorded from now on name the new revision.
- Scene sound is timed to what the subject does, can be heard while the
  subject is hidden, and reaches up to 16 kHz (was 12 kHz).
  - Bird calls and rope sounds are broadband, which makes them easier to
    locate.
  - Koi, beetle and string scenes add a quiet optional background sound.
- TypeScript also enforces checked index access, exact optional properties,
  and explicit overrides
- CI pins every action to a commit SHA and no longer cancels in-flight `main`
  deployments
- Closing the observation form with Escape, the close button, or "Finish
  without saving" now asks before discarding the session
- Observation notes and safety events are limited to 20,000 characters in the
  form, matching what can be saved
- The README and architecture guide no longer claim that module boundaries are
  checked automatically
- Comparison observations record the scene-motion mode, and the in-player
  scene-motion toggle is fixed during a comparison run. Exports that contain
  such observations cannot be imported by earlier builds
- The production build validates the authored scene catalogue, so invalid
  scene data stops the build instead of reaching the site
- The PNG poster masters moved to `assets/masters/posters/` and are no longer
  deployed with the site

### Fixed

- A second tap right after Start no longer ends the session
- Closing or reloading the page while the observation form is open asks first,
  where the browser supports it
- The scene stays visible while Phaser loads, when a paused window is resized,
  and when the browser withdraws the graphics context
- Sound that cannot play is reported instead of being shown as on
- Clicks at the end of wing sounds and a wrong pitch glide in bird calls
- Keyboard focus stays inside dialogs, returns to a sensible place, and is
  visible on every background
- Headlines no longer cover other content or widen the page on phones, and
  small red text has enough contrast
- Direct links to a section of the research page
- Research page table-of-contents links now reach their sections
- Research record corrections: where the shelter TV study measured the
  attention decline, what its five conditions were and which comparisons it
  tested, one sample size, and three PubMed IDs
- The README lists every scene's length
- Exports keep their download link alive long enough for every browser
- A failure to load saved records is reported instead of silently stopping
  later saves
- Phaser no longer prints its banner to the browser console
- Repeated touches open a rest window every time the contact limit is reached,
  even while the first reminder is still on screen
- Comparison pairing only joins runs of the same cat, playback mode, and
  scene-motion mode. An open comparison side saved by an earlier build has no
  recorded scene-motion mode, so it no longer pairs; delete it and record both
  sides again
- A failed save no longer switches the app to temporary-memory mode or blocks
  export, and a database connection closed by the browser is reopened
- Pausing stops the Phaser renderer from drawing every frame
- The red string is drawn at the right height by the Phaser renderer on screens
  narrower than 1900 pixels
- Animals that rest or reach the finale show their resting pose instead of
  movement frames
- Watchlist items keep the date they were added, and loading the page no
  longer rewrites the watchlist and asset records

No release has been tagged yet. Until one is, the app reports the package
version (currently 0.2.0) together with the build commit.
