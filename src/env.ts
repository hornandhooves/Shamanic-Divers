import { z } from "zod";

const EnvSchema = z.object({
  DATABASE_URL: z.string().url(),
});

export type Env = z.infer<typeof EnvSchema>;

/** Validates server-side environment variables; throws a readable error if anything is missing. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment: ${problems}`);
  }
  return parsed.data;
}
