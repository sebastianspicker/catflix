# Visual asset provenance

This is the public provenance record for the visual assets in content revision
`2027.01.01.3`.

## How these were made

- Creator: Catflix studio.
- The mouse-hole scene is the exception to the points below: its pictures were drawn locally on 1 January 2027 as vector shapes, with no image generator, photograph or third-party picture as a source. The sources are in [`scenes-v2/mouse-hole/`](scenes-v2/mouse-hole/).
- Generation provider and tool: OpenAI built-in image generation, used for the independently generated visual sources.
- Dates: the visual sources were rebuilt on 12 August 2026; the koi was repaired on 22 December 2026; the bird, moth and beetle were cut into parts on 24 December 2026. The generation date of each source is not recorded.
- Model: not recorded.
- Inputs: no earlier Catflix poster, background, pose sheet, or other image was recorded as an input or reference.
- Real people: these are synthetic assets, and no real-person source or reference is recorded. That does not establish that an image can't resemble a person, and it doesn't settle any third-party-rights question.

## Transformations

The authored catalogue records these transformations:

- Poster masters combine independent environment and subject sources locally; the browser formats are encoded locally from those masters.
- Animal sheets have a flat matte removed locally and despill applied. The koi sheet assembles restrained RGBA transform variants; the app draws its first cell and bends it while the fish swims.
- The bird, moth and beetle are cut locally into movable parts (body, head, tail, wings, legs, antennae). Card hidden behind another part was filled in locally with matching colour and grain.
- The moth and beetle have their luminance lifted locally for dim-room figure-ground separation, in the part sheets and in the posters. The beetle poster was composed again from its background and the lifted parts.
- Background plates are locally cropped and encoded as 1920 by 1080 WebP runtime masters.
- The red-string tile is built locally from original geometric cord strokes.
- The mouse pictures are rendered from layered SVG sources: the poster master from `poster.svg`, the 4 by 2 sheet of movable parts (body, head, two tail pieces, four legs) from `parts.svg`, and the 1920 by 1080 background from `background.svg`. The WebP and AVIF posters are encoded from the PNG master.
- The white body of the koi was lost when its matte was removed. It was repainted locally on 22 December 2026 inside a hand-traced outline, using the fish's own remaining colours, and the koi poster was composed again from the background and the repaired fish.
- The koi pose sheet and the red-string tile have their luminance lifted locally (alpha unchanged) for dim-room figure-ground separation.

## Asset register

These entries mirror the asset IDs, paths, and SHA-256 checksums in [`src/catalogue/model/authoredScenes.ts`](../../src/catalogue/model/authoredScenes.ts).
Paths starting with `/assets/` are published with the site. The PNG poster masters stay in
the repository under `assets/masters/posters/` and are not deployed; the site loads their
WebP and AVIF encodings.

| Asset ID | Path | SHA-256 |
| --- | --- | --- |
| `balcony-birds-master-v3` | `assets/masters/posters/balcony-birds.png` | `83a17165033875331cb85b36ab2662ee15b4088f6732277b2ea0cda21d03d7a6` |
| `balcony-birds-webp-v3` | `/assets/balcony-birds.webp` | `bc4266baad78155bdf4a05c8f5094e5904bf107d393405d7c37b1c9e6c10a437` |
| `balcony-birds-avif-v3` | `/assets/balcony-birds.avif` | `c7ba2533d62ab06dc31623ab58516202a8863782833211fb2c70489241d5c0ef` |
| `balcony-birds-parts-v4` | `/assets/scenes/v2/balcony-birds-parts.png` | `42188e5afd1948b0529d340c187c0c09e5458e68704fd4dc818ddc21e9f2467b` |
| `balcony-birds-background-v3` | `/assets/scenes/v2/balcony-birds-background.webp` | `e1c4deb6e9439e3461e1a26f8447a894d617bb6c3aca1dfee82838ab1ba20034` |
| `koi-pool-master-v4` | `assets/masters/posters/koi.png` | `b8384f8c85b3ac5da0345917488a600479233e4f711f53d59aaff763807ef005` |
| `koi-webp-v4` | `/assets/koi.webp` | `47afde5752d6ff1b560a10f72ef3af9f05718a0e34a07b110bd2c4ee14141521` |
| `koi-avif-v4` | `/assets/koi.avif` | `a6b5773ca4828b9aa7f28c22810d1bdadb58c6de2e27e900f4f70091c57ded44` |
| `koi-pool-poses-v5` | `/assets/scenes/v2/koi-pool-poses.png` | `c6ebe9338135dcbd3631ad46daca09210fdf6014a9016c32518e49bac3190c0b` |
| `koi-pool-background-v3` | `/assets/scenes/v2/koi-pool-background.webp` | `0253159562484902db8185bf81218488e89a845ec7e2d84f64d4eec9a3afa890` |
| `paper-moth-master-v4` | `assets/masters/posters/paper-moth.png` | `fce408af12f0b78c732db72c60b0e48ec9b35defbdde012c41d3b5a876c26d1f` |
| `paper-moth-webp-v4` | `/assets/paper-moth.webp` | `593f5b17774e5056a78374107383b1d55aa6cddf6e95bc21f5018f71c2b4d791` |
| `paper-moth-avif-v4` | `/assets/paper-moth.avif` | `7844988e84d549e1496f7c9dd17d7f971fad80500b7366a83325c214566af2db` |
| `paper-moth-parts-v4` | `/assets/scenes/v2/paper-moth-parts.png` | `6df701943f023417c20079ba676cec674fc222df63ab51e2f8918f159fe55532` |
| `paper-moth-background-v3` | `/assets/scenes/v2/paper-moth-background.webp` | `b77e106ec95c3cc01a3439a61aa59d71135a83d615b8f76bdeab24d75f9d86f9` |
| `beetle-fern-master-v4` | `assets/masters/posters/beetle.png` | `d668354a8b2eb280ce88ae8e38f00665f98a9be628f2961e8055fc7d55101605` |
| `beetle-webp-v4` | `/assets/beetle.webp` | `753a6299afa915a7ac925c26bfd9b72acc09dfe4c99420eaf2c8eaf04be5382c` |
| `beetle-avif-v4` | `/assets/beetle.avif` | `704c86b17ecc27809cf9c701b701d6eda0bcce259436bf92478c347c0ea21ed8` |
| `beetle-parts-v4` | `/assets/scenes/v2/beetle-parts.png` | `b650abf0d3f79e26cb021fe04723b4494f6022ba4d0c0e21460f229b644bdb3c` |
| `beetle-background-v3` | `/assets/scenes/v2/beetle-background.webp` | `167df41e21c475580844708e61ed326975c5bf3823f300c8fe3543f3ef27e268` |
| `red-string-master-v3` | `assets/masters/posters/red-string.png` | `7af028474c5ff412678ed7c88d27200d3a825e947bac830944a598b1e8e392f5` |
| `red-string-webp-v3` | `/assets/red-string.webp` | `afa24d334ef1baef65ba6175dd3fdb3e50ffc56c9d8c1e99fca9a778d41f1cec` |
| `red-string-avif-v3` | `/assets/red-string.avif` | `04091c6dc5020654f74ddb7c45ec56e978797f5202157c2d472c037d938f575a` |
| `red-string-rope-tile-v4` | `/assets/scenes/v2/red-string-tile.png` | `e93a812552a73d8307320dc7d6b4c15b1e6f03f10386c5abe0063a940bea04bd` |
| `red-string-background-v3` | `/assets/scenes/v2/red-string-background.webp` | `39c04a572bc8a538f8b4418a822eb0ac45a0c9e77355cbb340bd8459cbc964e5` |
| `mouse-hole-master-v1` | `assets/masters/posters/mouse-hole.png` | `6fef15e91af77bfdcb6022d2ab3c4482739c3a9ce94198fcaee51ef799cdae93` |
| `mouse-hole-webp-v1` | `/assets/mouse-hole.webp` | `d06233597d207a088b38b897852b7a42e4c43487499647cb262fcbd66fb82bfe` |
| `mouse-hole-avif-v1` | `/assets/mouse-hole.avif` | `f9c8c13f7203db6ac590838dd20c65e1ba8c1197c98076676e200b4176c84cc5` |
| `mouse-hole-parts-v1` | `/assets/scenes/v2/mouse-hole-parts.png` | `a6e21156ced6f28731b0fe7968293ddaf9966c1339f16f5bcb3eb8ecb9d44d9d` |
| `mouse-hole-background-v1` | `/assets/scenes/v2/mouse-hole-background.webp` | `7fcb4162d0e5b304ffd834e67eaf843e51908bfc639ea1b26fc53aae08450980` |

### Source pictures

Kept in the repository for later edits. They are not published with the site.

| Picture | Path | SHA-256 |
| --- | --- | --- |
| Balcony background | `assets/masters/scenes-v2/backgrounds/balcony-birds-background.png` | `9ccd5607aac963d470d8adcd567486801c4c8386d78dd2968111ce0225285adc` |
| Koi pool background | `assets/masters/scenes-v2/backgrounds/koi-pool-background.png` | `e96d28435e22ce9a0bc5ba10352b7983d199a0db564da15be4fba7a07126dacb` |
| Paper moth background | `assets/masters/scenes-v2/backgrounds/paper-moth-background.png` | `802f94b1fc8c451695c4d7751f52c5412a8445411518411c1a6485d94cf31a10` |
| Beetle background | `assets/masters/scenes-v2/backgrounds/beetle-background.png` | `e6d98583d2e03449248ba44ae0d4e0e8a348d48237a4d0b69ef7e15fef44dd66` |
| Red string background | `assets/masters/scenes-v2/backgrounds/red-string-background.png` | `2cfc7e1d1a6bcac3ad9a338d43d6a25b249a15c4c3fab5cd37a85979ac61808b` |
| Bird poses on matte | `assets/masters/scenes-v2/balcony-birds-poses-chroma.png` | `e702184cb944802eafacaf9ad6c80c3799e653d6568b4844f9e1e938e1c1769e` |
| Koi poses on matte (before the repair) | `assets/masters/scenes-v2/koi-pool-poses-chroma.png` | `7e4c3f373832be1c1703afca3b5a45dbb70eba3540c3cd7675c4ae32ceacc2ee` |
| Moth poses on matte | `assets/masters/scenes-v2/paper-moth-poses-chroma.png` | `cd71ee4823979212270368e65dbb0b17b1e0e33fd3e4e20115f70da8173c5979` |
| Beetle poses on matte | `assets/masters/scenes-v2/beetle-poses-chroma.png` | `95869703d97cd021bfdc0b8b470543241bf5c90ca148f6ff42fee9ab6a4da89d` |
| String textures on matte | `assets/masters/scenes-v2/red-string-textures-chroma.png` | `4bf9bf37ea4844acabbc316ef994483657f4714138576eff1180848d9a7b2c95` |
| String textures (no longer used by the app) | `assets/masters/scenes-v2/red-string-textures.png` | `4d77adaa229f6bc84614acb5d711c493ede6914a88579f0c2e6daeedaec6cb92` |
| Mouse background, drawn | `assets/masters/scenes-v2/mouse-hole/background.svg` | `8f679e4f61891a14fc6e67f5a7f3a671210574064738b161864b4b25fa026061` |
| Mouse background, rendered | `assets/masters/scenes-v2/backgrounds/mouse-hole-background.png` | `09e2574f074bd4e9a6a7a39116435520144742daf1b5ec407f2c35c04a82b321` |
| Mouse parts, drawn | `assets/masters/scenes-v2/mouse-hole/parts.svg` | `c771df47c692e54ff4e93c0fcc04afee22bd0378feca3aaa94e079699744a222` |
| Mouse poster, drawn | `assets/masters/scenes-v2/mouse-hole/poster.svg` | `8a24c3f08d4b7baa85e65ba4ca058a0b0f77573fa1a105b3aaf32ae22505e3bd` |
| First animal set (no longer used by the app) | `assets/masters/simulation-atlas-chroma-master.png` | `dfa9a5940071c3a54fee98760ff5dc8a253f7e93995396e01c3794a4c3d2a2c6` |

## Audio

Scene audio is synthesized in the browser at runtime by
[`src/encounter/runtime/audioRecipes.ts`](../../src/encounter/runtime/audioRecipes.ts)
and `audio.ts`; it is original code, generated at runtime, with no bundled or
streamed recording.

## Rights boundary

The [MIT License](../../LICENSE) covers the Catflix software and original project
documentation, the red-string tile, the mouse-scene pictures (including their SVG
sources) and the line-drawn cats of the interface, which were drawn locally without
generated material. The wordmark and the eye icon were
drawn locally too, but their rights are reserved (see the [asset
notice](../../NOTICE.md)). The license does not cover the other visual assets,
including the social preview picture `public/icons/social.jpg`, which is composed
from the wordmark and the six scene posters. The authored catalogue
identifies the generated scene pictures as subject to [OpenAI's Terms of
Use](https://openai.com/policies/terms-of-use/). This record is not a licence
grant and does not confirm redistribution clearance. Before release or
redistribution, the owner or a legal reviewer must determine the terms that apply
to the account, service, jurisdiction, and intended use.
