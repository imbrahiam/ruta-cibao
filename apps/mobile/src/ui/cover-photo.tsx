import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet } from "react-native";
import { API_ORIGIN } from "@/lib/config";

export function useCoverPhoto(source: string | null | undefined) {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const uri = source ? new URL(source, `${API_ORIGIN}/`).href : null;
  if (!uri || failedUri === uri) return null;

  return (
    <Image
      source={uri}
      recyclingKey={uri}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      cachePolicy="memory-disk"
      transition={150}
      onError={() => setFailedUri(uri)}
      accessible={false}
    />
  );
}
