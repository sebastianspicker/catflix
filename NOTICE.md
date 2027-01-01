# Asset notice

The [MIT License](LICENSE) covers the Catflix software and original project
documentation unless a file says otherwise. It does not grant rights in the
bundled visual assets, except the locally drawn red-string tile, the locally drawn
mouse-scene pictures and the small line-drawn cats.

The other bundled pictures are synthetic images generated for this project, plus
locally made derivatives; the mouse-scene pictures were drawn locally as vector
shapes, without an image generator. Their identities, SHA-256 checksums,
creators, transformation history, and terms designation live in
[`src/catalogue/model/authoredScenes.ts`](src/catalogue/model/authoredScenes.ts)
and are summarized in
[`assets/masters/PROVENANCE.md`](assets/masters/PROVENANCE.md). The authored
catalogue designates the generated pictures as subject to [OpenAI's Terms of Use](https://openai.com/policies/terms-of-use/), not the
repository's MIT license, and the red-string tile and the mouse-scene pictures as
MIT.

This notice does not establish that redistribution, licensing, or any particular
use has been cleared. Before release or redistribution, the owner or a legal
reviewer must confirm the terms that apply to the account, service, jurisdiction,
and intended use.

The Catflix wordmark (`src/ui/Logo.tsx`) and the eye icon (`public/icons/`) were
drawn for this project as vector shapes and are not covered by the MIT License:
all rights are reserved. You may show them to refer to Catflix. Please give a
changed version of the project its own name and logo. The wordmark uses letter
shapes of the Archivo typeface. The small line-drawn cats in the interface are
MIT-licensed. The social preview picture `public/icons/social.jpg` combines the
wordmark with the six scene posters, so both sets of terms apply to it.

The interface typeface is [Archivo](https://github.com/Omnibus-Type/Archivo),
used under the SIL Open Font License 1.1. A Latin subset is bundled with the
site; the licence text is published as
[`archivo-ofl.txt`](public/archivo-ofl.txt).

Scene audio is synthesized in the browser at runtime from original code, not a
recording; no audio file is bundled or streamed.
