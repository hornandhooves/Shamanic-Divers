import { describe, expect, it } from "vitest";
import { pickLocalized } from "../../src/lib/i18n/localized";

describe("pickLocalized", () => {
  const value = { en: "Reef", es: "Arrecife", fr: "", de: "  " };

  it("returns the requested locale when present", () => {
    expect(pickLocalized(value, "es")).toBe("Arrecife");
  });

  it("falls back to en when the locale is missing or blank", () => {
    expect(pickLocalized(value, "ru")).toBe("Reef");
    expect(pickLocalized(value, "fr")).toBe("Reef");
    expect(pickLocalized(value, "de")).toBe("Reef");
  });

  it("returns an empty string for non-map values", () => {
    expect(pickLocalized(null, "en")).toBe("");
    expect(pickLocalized("Reef", "en")).toBe("");
    expect(pickLocalized(["Reef"], "en")).toBe("");
    expect(pickLocalized({ es: "Arrecife" }, "fr")).toBe("");
  });
});
