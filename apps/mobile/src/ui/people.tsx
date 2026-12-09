import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { API_ORIGIN } from "@/lib/config";
import { Text } from "./text";
import { personTone, useTheme } from "./theme";

/** First letters of the first two words, upper case; "?" for no name. */
export function initialsOf(name: string | null | undefined): string {
  const letters = (name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? "")
    .join("");
  return letters ? letters.toUpperCase() : "?";
}

/**
 * Someone shown by face: their photo when they have one, their initials on a
 * soft colour of their own otherwise (the colour follows the name, so it is
 * the same everywhere). A name is never shown alone when there is a face.
 */
export function PersonAvatar({
  name,
  image,
  size = 40,
}: {
  name: string | null | undefined;
  image?: string | null;
  size?: number;
}) {
  const { scheme } = useTheme();
  const uri = image ? new URL(image, `${API_ORIGIN}/`).href : null;
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const showPhoto = !!uri && failedUri !== uri;
  const tone = personTone(name, scheme);
  return (
    <View
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: tone.fill,
        },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {showPhoto ? (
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
      ) : (
        <Text
          weight="600"
          style={{
            color: tone.ink,
            fontSize: size * 0.38,
            lineHeight: size * 0.5,
          }}
          allowFontScaling={false}
        >
          {initialsOf(name)}
        </Text>
      )}
    </View>
  );
}

/** A few faces overlapping in a row: the people who joined. */
export function FacePile({
  people,
  size = 26,
  max = 4,
}: {
  people: ReadonlyArray<{ name: string; image?: string | null }>;
  size?: number;
  max?: number;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={styles.pile}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {people.slice(0, max).map((person, index) => (
        <View
          key={`${person.name}-${person.image ?? index}`}
          style={[
            styles.ring,
            {
              // The ring sits outside the face, so the one behind reads as a
              // separate person.
              padding: 2,
              borderRadius: (size + 4) / 2,
              backgroundColor: colors.background,
              marginLeft: index === 0 ? 0 : -size * 0.32,
              zIndex: max - index,
            },
          ]}
        >
          <PersonAvatar name={person.name} image={person.image} size={size} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  pile: { flexDirection: "row", alignItems: "center" },
  ring: {},
});
