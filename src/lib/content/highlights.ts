/**
 * Controlled vocabulary for dive-site highlights.
 *
 * Site files store these codes (never free text). Labels are translated in `messages/<locale>.json` under
 * `highlights.<code>`. The same codes are the matching keys for the recommender wizard, so adding a code needs
 * a label in all 5 locales (enforced by tests/content/highlights.test.ts). Numbers such as depths belong in the
 * site description, not here.
 */
export const HIGHLIGHT_CODES = [
  "halocline",
  "hydrogen_sulfide_cloud",
  "light_beams",
  "microalgae_light",
  "mangrove_light",
  "clear_water",
  "formations",
  "fossils",
  "bat_cave",
  "geology",
  "sac_actun_system",
  "connected_cenotes",
  "dark_cave_atmosphere",
  "fallen_trees",
  "hells_bells",
  "deep_sinkhole",
  "freshwater_life",
  "aquatic_plants",
  "animal_remains",
  "turtles",
  "sharks_rays",
  "marine_life",
  "coral_formations",
  "sponges",
  "wall",
  "drift_dive",
  "mild_current",
  "swim_throughs",
  "cave_passages",
  "cavern_chamber",
  "coves_crevices",
  "wreck",
  "photography",
] as const;

export type HighlightCode = (typeof HIGHLIGHT_CODES)[number];

export function isHighlightCode(value: string): value is HighlightCode {
  return (HIGHLIGHT_CODES as readonly string[]).includes(value);
}
