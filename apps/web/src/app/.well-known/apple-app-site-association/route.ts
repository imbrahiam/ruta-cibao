import { connection } from "next/server";
import { env } from "@/lib/env";

const appIdPattern = /^[A-Z0-9]{10}\.do\.rutacibao\.app(?:\.(dev|preview))?$/;

export async function GET() {
  await connection();
  const appIDs = (env.IOS_APP_IDS ?? "")
    .split(",")
    .map((appID) => appID.trim())
    .filter(Boolean);
  if (appIDs.some((appID) => !appIdPattern.test(appID))) {
    throw new Error("IOS_APP_IDS must contain Ruta Cibao application IDs.");
  }

  return Response.json({
    applinks: {
      details: appIDs.length
        ? [{ appIDs, components: [{ "/": "/s/*" }, { "/": "/contributions" }] }]
        : [],
    },
  });
}
