import { Platform, Share } from "react-native";
import { shareUrl } from "@/lib/share";

/** Shares the public web page of a consultation, never plain text. */
export async function shareConsultation(slug: string): Promise<void> {
  const url = shareUrl({ kind: "consultation", ref: slug });
  await Share.share(Platform.OS === "ios" ? { url } : { message: url });
}
