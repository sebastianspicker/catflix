import { sceneIds, type SceneId, type SceneScore } from "../../domain";
import { compileContentManifest, compileSceneScore } from "./authoredScene";
import { authoredScenes } from "./authoredScenes";
import type { ContentManifest } from "./contentManifest";
import { sceneRuntimeErrors } from "./runtimeValidation";
import { validateContentManifest } from "./validation";

export type CatalogueThemeFilter = "all" | ContentManifest["catalogue"]["theme"];
export type CatalogueSubjectFilter = "all" | ContentManifest["subjectClass"];
export type CatalogueRhythmFilter = "all" | ContentManifest["catalogue"]["rhythm"];

const authoredSceneList = sceneIds.map((id) => authoredScenes[id]);
const manifests = authoredSceneList.map(compileContentManifest);
const scoreById = new Map(authoredSceneList.map((scene) => [scene.id, compileSceneScore(scene)] as const));

sceneIds.forEach((id, index) => {
  const result = validateContentManifest(manifests[index]);
  const errors = [...(authoredScenes[id].id === id ? [] : ["The scene is filed under another scene's id."]), ...(result.ok ? [] : result.errors), ...sceneRuntimeErrors(authoredScenes[id])];
  if (errors.length > 0) throw new Error(`Invalid scene ${id}: ${errors.join(" ")}`);
});

export function listContentManifests(): readonly ContentManifest[] { return [...manifests]; }

/** Read model used by the catalogue UI. The authored manifest remains the source of truth. */
export function matchesCatalogueFilters(
  manifest: ContentManifest,
  theme: CatalogueThemeFilter,
  subject: CatalogueSubjectFilter,
  rhythm: CatalogueRhythmFilter,
): boolean {
  return (theme === "all" || manifest.catalogue.theme === theme)
    && (subject === "all" || manifest.subjectClass === subject)
    && (rhythm === "all" || manifest.catalogue.rhythm === rhythm);
}

export function getSceneScore(id: SceneId): SceneScore {
  const score = scoreById.get(id);
  if (!score) throw new Error(`Unknown scene: ${id}`);
  return score;
}
