# Visual asset provenance

This is the public provenance record for the visual assets in content revision
`2026.12.22.1`.

## How these were made

- Creator: Catflix studio.
- Generation provider and tool: OpenAI built-in image generation, used for the independently generated visual sources.
- Dates: the visual sources were rebuilt on 12 August 2026; the koi was repaired on 22 December 2026. The generation date of each source is not recorded.
- Model: not recorded.
- Inputs: no earlier Catflix poster, background, pose sheet, or other image was recorded as an input or reference.
- Real people: these are synthetic assets, and no real-person source or reference is recorded. That does not establish that an image can't resemble a person, and it doesn't settle any third-party-rights question.

## Transformations

The authored catalogue records these transformations:

- Poster masters combine independent environment and subject sources locally; the browser formats are encoded locally from those masters.
- Pose sheets have a flat matte removed locally and despill applied, then assemble restrained RGBA transform variants.
- Background plates are locally cropped and encoded as 1920 by 1080 WebP runtime masters.
- The red-string tile is built locally from original geometric cord strokes.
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
| `balcony-birds-poses-v3` | `/assets/scenes/v2/balcony-birds-poses.png` | `96209758ae7710c075fa143b70f59c1c23b2dcef4d514f6c09e7f3727188e22e` |
| `balcony-birds-background-v3` | `/assets/scenes/v2/balcony-birds-background.webp` | `e1c4deb6e9439e3461e1a26f8447a894d617bb6c3aca1dfee82838ab1ba20034` |
| `koi-pool-master-v4` | `assets/masters/posters/koi.png` | `b8384f8c85b3ac5da0345917488a600479233e4f711f53d59aaff763807ef005` |
| `koi-webp-v4` | `/assets/koi.webp` | `47afde5752d6ff1b560a10f72ef3af9f05718a0e34a07b110bd2c4ee14141521` |
| `koi-avif-v4` | `/assets/koi.avif` | `a6b5773ca4828b9aa7f28c22810d1bdadb58c6de2e27e900f4f70091c57ded44` |
| `koi-pool-poses-v5` | `/assets/scenes/v2/koi-pool-poses.png` | `c6ebe9338135dcbd3631ad46daca09210fdf6014a9016c32518e49bac3190c0b` |
| `koi-pool-background-v3` | `/assets/scenes/v2/koi-pool-background.webp` | `0253159562484902db8185bf81218488e89a845ec7e2d84f64d4eec9a3afa890` |
| `paper-moth-master-v3` | `assets/masters/posters/paper-moth.png` | `9cf8da6b37619b4c4ad3f580cb32db68824db59843421527c33650f8c0870461` |
| `paper-moth-webp-v3` | `/assets/paper-moth.webp` | `d903952df6b7483a704419d6be5509dd01870a6c923c633df5525f21f7b18124` |
| `paper-moth-avif-v3` | `/assets/paper-moth.avif` | `0bd4ea30e170f8d2763321bf8d379f18ceeb792d8aff05bd547476b87abda294` |
| `paper-moth-poses-v3` | `/assets/scenes/v2/paper-moth-poses.png` | `b8290f708fbdd04d97feac186b081ef852f1d309cd9ac086557722bcabc1bd09` |
| `paper-moth-background-v3` | `/assets/scenes/v2/paper-moth-background.webp` | `b77e106ec95c3cc01a3439a61aa59d71135a83d615b8f76bdeab24d75f9d86f9` |
| `beetle-fern-master-v3` | `assets/masters/posters/beetle.png` | `8626f05c0d5d5ca5cc83f6a96e56102e533e60f2ce3ecf2bcb2414e1577caf96` |
| `beetle-webp-v3` | `/assets/beetle.webp` | `489d542e9a83f2850c11cb115ac29391f7d8e988921b1a7697aa3510252a024b` |
| `beetle-avif-v3` | `/assets/beetle.avif` | `a0d282deb8fecdce6d2ed0ddead6e1b5529815f17050c9daabbdd20c5e1cf8d3` |
| `beetle-poses-v3` | `/assets/scenes/v2/beetle-poses.png` | `3f91d64b599a0bc2cdeb21218238de531926dee8d968ece6263768d1ac221aef` |
| `beetle-background-v3` | `/assets/scenes/v2/beetle-background.webp` | `167df41e21c475580844708e61ed326975c5bf3823f300c8fe3543f3ef27e268` |
| `red-string-master-v3` | `assets/masters/posters/red-string.png` | `7af028474c5ff412678ed7c88d27200d3a825e947bac830944a598b1e8e392f5` |
| `red-string-webp-v3` | `/assets/red-string.webp` | `afa24d334ef1baef65ba6175dd3fdb3e50ffc56c9d8c1e99fca9a778d41f1cec` |
| `red-string-avif-v3` | `/assets/red-string.avif` | `04091c6dc5020654f74ddb7c45ec56e978797f5202157c2d472c037d938f575a` |
| `red-string-rope-tile-v4` | `/assets/scenes/v2/red-string-tile.png` | `e93a812552a73d8307320dc7d6b4c15b1e6f03f10386c5abe0063a940bea04bd` |
| `red-string-background-v3` | `/assets/scenes/v2/red-string-background.webp` | `39c04a572bc8a538f8b4418a822eb0ac45a0c9e77355cbb340bd8459cbc964e5` |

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
| First animal set (no longer used by the app) | `assets/masters/simulation-atlas-chroma-master.png` | `dfa9a5940071c3a54fee98760ff5dc8a253f7e93995396e01c3794a4c3d2a2c6` |

## Audio

Scene audio is synthesized in the browser at runtime by
[`src/encounter/runtime/audioRecipes.ts`](../../src/encounter/runtime/audioRecipes.ts)
and `audio.ts`; it is original code, generated at runtime, with no bundled or
streamed recording.

## Rights boundary

The [MIT License](../../LICENSE) covers the Catflix software and original project
documentation, and the red-string tile, which was drawn locally without generated
material. It does not cover the other visual assets. The authored catalogue
identifies those as subject to [OpenAI's Terms of
Use](https://openai.com/policies/terms-of-use/). This record is not a licence
grant and does not confirm redistribution clearance. Before release or
redistribution, the owner or a legal reviewer must determine the terms that apply
to the account, service, jurisdiction, and intended use.
