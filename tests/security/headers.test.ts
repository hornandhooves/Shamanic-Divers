import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";

describe("security headers", () => {
  it("applies the baseline to every route", async () => {
    const rules = await (
      nextConfig as {
        headers: () => Promise<{ source: string; headers: { key: string; value: string }[] }[]>;
      }
    ).headers();
    const all = rules.find((r) => r.source === "/:path*");
    const keys = all?.headers.map((h) => h.key) ?? [];
    for (const key of [
      "X-Content-Type-Options",
      "X-Frame-Options",
      "Referrer-Policy",
      "Permissions-Policy",
      "Content-Security-Policy-Report-Only",
    ])
      expect(keys).toContain(key);
    expect(all?.headers.find((h) => h.key === "X-Frame-Options")?.value).toBe("DENY");
  });

  it("does not advertise the framework", () => {
    expect((nextConfig as { poweredByHeader?: boolean }).poweredByHeader).toBe(false);
  });
});
