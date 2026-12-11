import type { AppTarget } from "@ruta/shared/app-target";
import { Share2 } from "lucide-react-native";
import { Share } from "react-native";
import { useTranslations } from "use-intl";
import { shareUrl } from "@/lib/share";
import { useToast } from "@/ui/toast";

export function useShareTarget() {
  const t = useTranslations("common");
  const toast = useToast();
  return (title: string, target: AppTarget) => ({
    icon: Share2,
    label: t("share"),
    onPress: () => {
      void Share.share({
        title,
        message: `${title}\n${shareUrl(target)}`,
      }).catch(() => toast.show({ title: t("errorTitle"), tone: "error" }));
    },
  });
}
