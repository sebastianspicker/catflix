import type { SceneId } from "../../domain";

export interface AssetProvenance {
  assetId: string;
  creator: string;
  source: string;
  license: string;
  derivativeHistory: string[];
  checksum: string;
  masteringFormat: "webp" | "avif" | "png" | "opus" | "mp3" | "wav";
  contentRevision: string;
}
export interface AudioProfile {
  enabledVariant: "on";
  ambience?: "water" | "fabric" | "leaves";
  eventKinds: readonly string[];
  sourceCoherent: true;
  startsMuted: true;
  excluded: readonly string[];
  provenance?: readonly { eventKind: string; source: string; license: string; eligible: boolean }[];
}
interface EncounterEditorialMetadata {
  authoredScore: string;
  finale: string;
  presentation: { tablet: { distance: "near-screen"; frameWidthPercent: readonly [number, number] }; television: { distance: "room-display"; frameWidthPercent: readonly [number, number] } };
  targetCorridorRationale: string;
  backgroundComplexityRationale: string;
  contactResponseSemantics: string;
  restBehavior: string;
  riskRationale: { edgeExits: string; repeatedContact: string; occlusion: string; audio: string };
  editorialClaims: readonly { claim: string; evidenceEndpoint: string; confidence: "limited" | "moderate" }[];
}
interface MotionMetadata {
  apparentSpeed: "still" | "slow" | "measured" | "variable";
  trajectory: readonly ("curved" | "direct" | "fluttering" | "grounded" | "authored")[];
  intermittency: "continuous" | "continuous-with-pauses" | "intermittent";
  directionChanges: "none" | "gentle" | "frequent" | "authored";
  acceleration: "none" | "gentle" | "brief" | "variable";
  occlusion: { frequency: "none" | "occasional" | "recurring"; duration: "none" | "brief" | "variable" | "sustained" };
}
interface ApparentSizeMetadata {
  frameWidthPercent: readonly [number, number];
  intendedViewingDistance: "near-screen" | "room-display" | "mixed";
  visualAngle: "device-dependent";
  basis: "editorial-legibility";
}
interface SceneVisualPackage {
  backgroundPlateUrl: string;
  /** Every scene but the rope encounter has one. */
  subjectPoseSheetUrl?: string;
  /** Authored only for the rope encounter; renderers do not infer asset paths. */
  ropeTextureUrl?: string;
}
interface CataloguePresentation {
  /** Product copy is authored alongside its manifest, never inferred from its id. */
  displayTitle: string;
  theme: "nature" | "inside";
  rhythm: "flowing" | "intermittent" | "grounded";
  note: string;
}
export interface ContentManifest {
  id: SceneId;
  title: string;
  revision: string;
  subjectClass: "bird" | "fish" | "insect" | "object" | "mammal";
  // Editorial notes from here to noveltyFamily, and in encounter: checked by the build, not measured and not shown in the app.
  apparentSize: ApparentSizeMetadata;
  contrast: { natural: string; enhanced: string };
  motion: MotionMetadata;
  occlusion: string;
  supervision: string;
  riskFlags: readonly string[];
  evidenceEndpoint: string;
  evidenceConfidence: "limited" | "moderate";
  noveltyFamily: string;
  catalogue: CataloguePresentation;
  posterUrl: string;
  visuals: SceneVisualPackage;
  finiteDurationMs: number;
  audio?: AudioProfile;
  encounter: EncounterEditorialMetadata;
  assets: readonly AssetProvenance[];
}
export type ManifestValidationResult = { ok: true; value: ContentManifest } | { ok: false; errors: readonly string[] };
