import { useQuery } from "@tanstack/react-query";
import { useMe } from "@/features/auth/session";
import { orpc } from "@/lib/api";

/** The name of the municipality the person chose as theirs, once known. */
export function useHomeTownName(): string | undefined {
  const { me } = useMe();
  const municipalities = useQuery(orpc.municipalities.list.queryOptions());
  return municipalities.data?.find((town) => town.id === me?.municipalityId)
    ?.name;
}
