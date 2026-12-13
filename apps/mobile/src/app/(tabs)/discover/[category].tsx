import { useLocalSearchParams } from "expo-router";
import { CategoryScreen } from "@/features/discover/category-screen";

/** One kind of place, opened from a shortcut; the town filter travels along. */
export default function DiscoverCategoryRoute() {
  const { category, municipality, name } = useLocalSearchParams<{
    category: string;
    municipality?: string;
    name?: string;
  }>();
  return (
    <CategoryScreen
      categoryId={category}
      municipalityId={municipality || null}
      title={name}
    />
  );
}
