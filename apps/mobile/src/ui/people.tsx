import { StyleSheet, View } from "react-native";
import { useCoverPhoto } from "./cover-photo";
import { Text } from "./text";
import { personTone, useTheme } from "./theme";

/** How far the initials step away from a corner badge, as a share of the avatar. */
const BADGE_CLEARANCE = 0.09;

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
  badged = false,
}: {
  name: string | null | undefined;
  image?: string | null;
  size?: number;
  /**
   * A badge sits on the bottom-right corner (a consultation's kind): the
   * initials move up and left so the badge never covers a letter.
   */
  badged?: boolean;
}) {
  const { scheme } = useTheme();
  const photo = useCoverPhoto(image);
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
      {photo ?? (
        <Text
          weight="600"
          style={{
            color: tone.ink,
            fontSize: size * 0.38,
            lineHeight: size * 0.5,
            ...(badged
              ? {
                  transform: [
                    { translateX: -size * BADGE_CLEARANCE },
                    { translateY: -size * BADGE_CLEARANCE },
                  ],
                }
              : null),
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
          style={{
            padding: 2,
            borderRadius: (size + 4) / 2,
            backgroundColor: colors.background,
            marginLeft: index === 0 ? 0 : -size * 0.32,
            zIndex: max - index,
          }}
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
});
