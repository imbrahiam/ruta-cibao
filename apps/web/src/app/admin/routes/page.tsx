import { adminPageMetadata } from "@/app/admin/page-metadata";
import { RouteImageManager } from "@/components/admin/routes/route-image-manager";

export const metadata = adminPageMetadata("/admin/routes");

/** Withheld during prerender until `AdminShell` verifies the staff session. */
export const instant = false;

export default function AdminRoutesPage() {
  return <RouteImageManager />;
}
