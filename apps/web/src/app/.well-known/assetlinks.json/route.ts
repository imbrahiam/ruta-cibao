import { connection } from "next/server";
import { z } from "zod";
import { env } from "@/lib/env";

const targets = z.array(
  z.object({
    package_name: z.enum([
      "do.rutacibao.app",
      "do.rutacibao.app.dev",
      "do.rutacibao.app.preview",
    ]),
    sha256_cert_fingerprints: z
      .array(
        z
          .string()
          .regex(/^[0-9a-f]{2}(?::[0-9a-f]{2}){31}$/i)
          .toUpperCase(),
      )
      .min(1),
  }),
);
const relation = "delegate_permission/common.handle_all_urls";

export async function GET() {
  await connection();
  const config = env.ANDROID_APP_LINKS;
  if (!config) return Response.json([]);

  let json: unknown;
  try {
    json = JSON.parse(config);
  } catch {
    throw new Error("ANDROID_APP_LINKS must be a JSON array.");
  }
  const parsed = targets.safeParse(json);
  if (!parsed.success) {
    throw new Error(
      "ANDROID_APP_LINKS must list Ruta Cibao packages and SHA-256 fingerprints.",
    );
  }

  return Response.json(
    parsed.data.map((target) => ({
      relation: [relation],
      target: { namespace: "android_app", ...target },
      // Android 15+ also checks these rules. Older versions use the manifest.
      relation_extensions: {
        [relation]: {
          dynamic_app_link_components: [
            { "/": "/s/*" },
            { "/": "/contributions" },
            { "/": "*", exclude: true },
          ],
        },
      },
    })),
  );
}
