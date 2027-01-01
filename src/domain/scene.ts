/** Stable identifiers for the finite authored encounter catalogue. */
export const sceneIds = [
  "balcony-birds",
  "koi-pool",
  "paper-moth",
  "beetle-under-the-fern",
  "red-string",
  "mouse-hole",
] as const;

export type SceneId = (typeof sceneIds)[number];

type FigureGroundVariant = "natural" | "enhanced";
type MotionVariant = "continuous" | "intermittent";
type SoundVariant = "off" | "on";
type NoveltyVariant = "familiar" | "alternate";

export interface VariantSelection {
  figureGround: FigureGroundVariant;
  motion: MotionVariant;
  sound: SoundVariant;
  novelty: NoveltyVariant;
}

/** One named default for an ordinary, familiar tablet encounter. */
export const defaultSessionVariant: Readonly<VariantSelection> = {
  figureGround: "natural",
  motion: "intermittent",
  sound: "on",
  novelty: "familiar",
};

/** The A side of every curator comparison; B changes exactly the compared dimension. */
export const comparisonBaselineVariant: Readonly<VariantSelection> = {
  figureGround: "natural",
  motion: "continuous",
  sound: "off",
  novelty: "familiar",
};
const comparisonChanges = { figureGround: { figureGround: "enhanced" }, motion: { motion: "intermittent" } } as const;

export const comparisonVariant = (dimension: "figureGround" | "motion", side: "a" | "b"): VariantSelection =>
  side === "a" ? { ...comparisonBaselineVariant } : { ...comparisonBaselineVariant, ...comparisonChanges[dimension] };
