# Visual asset provenance

This is the public provenance record for the visual assets in content revision
`2026.12.12.1`.

## How these were made

- Creator: Catflix studio.
- Generation provider and tool: OpenAI built-in image generation, used for the independently generated visual sources.
- Build date: 12 August 2026. This is the rebuild date for the record, not the generation date of each source.
- Model: not recorded.
- Inputs: no earlier Catflix poster, background, pose sheet, or other image was recorded as an input or reference.
- Real people: these are synthetic assets, and no real-person source or reference is recorded. That does not establish that an image can't resemble a person, and it doesn't settle any third-party-rights question.

## Transformations

The authored catalogue records these transformations:

- Poster masters combine independent environment and subject sources locally; the browser formats are encoded locally from those masters.
- Pose sheets have a flat matte removed locally and despill applied, then assemble restrained RGBA transform variants.
- Background plates are locally cropped and encoded as 1920 by 1080 WebP runtime masters.
- The red-string tile is built locally from original geometric cord strokes.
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
| `koi-pool-master-v3` | `assets/masters/posters/koi.png` | `ebece0a59f161889ba099c3ac415bc7d77c55f93aa3862b61b134304aa7b94de` |
| `koi-webp-v3` | `/assets/koi.webp` | `fcf799c595b2aee72fe80512d093db11007a93b1901d9135717af3aa2e44bd8a` |
| `koi-avif-v3` | `/assets/koi.avif` | `d36607d6049ee4bd1412afba4a7efe418d9f77cabce037f4d15fad310c532e91` |
| `koi-pool-poses-v4` | `/assets/scenes/v2/koi-pool-poses.png` | `34b59343d2db66901b47230dbb1b1efa4edb040d0329b175573518f648b43ed0` |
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
| `red-string-textures-v3` | `/assets/scenes/v2/red-string-textures.png` | `4d77adaa229f6bc84614acb5d711c493ede6914a88579f0c2e6daeedaec6cb92` |
| `red-string-rope-tile-v4` | `/assets/scenes/v2/red-string-tile.png` | `e93a812552a73d8307320dc7d6b4c15b1e6f03f10386c5abe0063a940bea04bd` |
| `red-string-background-v3` | `/assets/scenes/v2/red-string-background.webp` | `39c04a572bc8a538f8b4418a822eb0ac45a0c9e77355cbb340bd8459cbc964e5` |

## Audio

Scene audio is synthesized in the browser at runtime by
[`src/encounter/runtime/audioRecipes.ts`](../../src/encounter/runtime/audioRecipes.ts)
and `audio.ts`; it is original code, generated at runtime, with no bundled or
streamed recording.

## Rights boundary

The [MIT License](../../LICENSE) covers the Catflix software and original project
documentation, not these visual assets. The authored catalogue identifies the
visual assets as subject to [OpenAI's Terms of
Use](https://openai.com/policies/terms-of-use/). This record is not a licence
grant and does not confirm redistribution clearance. Before release or
redistribution, the owner or a legal reviewer must determine the terms that apply
to the account, service, jurisdiction, and intended use.
