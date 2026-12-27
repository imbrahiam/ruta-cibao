import {
  Host as ComposeHost,
  Text as ComposeText,
  DropdownMenuItem,
  ExposedDropdownMenu,
  ExposedDropdownMenuBox,
  ListItem,
  RNHostView,
} from "@expo/ui/jetpack-compose";
import {
  testID as composeTestID,
  fillMaxWidth,
  menuAnchor,
  semantics,
} from "@expo/ui/jetpack-compose/modifiers";
import {
  Host,
  HStack,
  Image,
  Menu,
  Text as NativeText,
  Picker,
  Spacer,
} from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  accessibilityValue,
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  menuIndicator,
  menuStyle,
  padding,
  pickerStyle,
  shapes,
  tag,
} from "@expo/ui/swift-ui/modifiers";
import { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { fieldSurface } from "./field";
import { Icon } from "./icon";
import { Text } from "./text";
import { radius, space, type, useTheme } from "./theme";

type NativePickerProps = {
  label: string;
  value: string | null;
  options: ReadonlyArray<{ value: string; label: string }>;
  onChange: (value: string) => void;
  placeholder: string;
  error?: string;
  testID?: string;
};

/** The box matches `Field`: 52 high, a 12 pt radius, a 1 pt border. */
const BOX = 52;

/**
 * One labelled choice, drawn as a field like `Field`: the label above, a
 * bordered box with the value in full ink (the placeholder in tertiary ink)
 * and an up-down chevron. Tapping it opens the system menu on iOS (the choice
 * carries the check; the placeholder is never an entry) and an exposed
 * dropdown on Android. `testID` is on the tappable box.
 */
export function NativePicker({
  label,
  value,
  options,
  onChange,
  placeholder,
  error,
  testID,
}: NativePickerProps) {
  const { colors, scheme } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const current = options.find((option) => option.value === value)?.label;
  // The surface every typed field has, so it reads as one of them.
  const box = [styles.box, fieldSurface(colors, { error: !!error })];
  return (
    <View style={styles.field}>
      <Text variant="label" accessibilityElementsHidden>
        {label}
      </Text>
      {Platform.OS === "ios" ? (
        <View style={box}>
          <Host
            matchContents={{ vertical: true }}
            colorScheme={scheme}
            seedColor={colors.accentInk}
            style={styles.host}
          >
            <Menu
              testID={testID}
              label={
                <HStack
                  spacing={space.sm}
                  modifiers={[
                    // Inside the field's 2 pt ring, with a typed field's inset.
                    frame({ minHeight: BOX - 4 }),
                    padding({ leading: space.md - 2, trailing: space.md - 2 }),
                    contentShape(shapes.rectangle()),
                  ]}
                >
                  <NativeText
                    modifiers={[
                      font({ textStyle: "body" }),
                      foregroundStyle(
                        current ? colors.text : colors.textTertiary,
                      ),
                      lineLimit(1),
                    ]}
                  >
                    {current ?? placeholder}
                  </NativeText>
                  <Spacer />
                  <Image
                    systemName="chevron.up.chevron.down"
                    size={15}
                    color={colors.textSecondary}
                  />
                </HStack>
              }
              modifiers={[
                menuStyle("button"),
                buttonStyle("plain"),
                menuIndicator("hidden"),
                accessibilityLabel(label),
                accessibilityValue(current ?? placeholder),
              ]}
            >
              <Picker
                label={label}
                selection={value ?? ""}
                onSelectionChange={(next) => {
                  if (next !== "") onChange(next);
                }}
                modifiers={[pickerStyle("inline")]}
              >
                {options.map((option) => (
                  <NativeText
                    key={option.value}
                    modifiers={[tag(option.value)]}
                  >
                    {option.label}
                  </NativeText>
                ))}
              </Picker>
            </Menu>
          </Host>
        </View>
      ) : (
        <View style={box}>
          <ComposeHost
            matchContents={{ vertical: true }}
            colorScheme={scheme}
            seedColor={colors.accentInk}
            style={styles.host}
          >
            <ExposedDropdownMenuBox
              expanded={expanded}
              onExpandedChange={setExpanded}
              modifiers={[fillMaxWidth()]}
            >
              <ListItem
                colors={{
                  containerColor: "transparent",
                  contentColor: colors.text,
                  trailingContentColor: colors.textSecondary,
                }}
                modifiers={[
                  fillMaxWidth(),
                  menuAnchor(),
                  semantics({
                    contentDescription: `${label}, ${current ?? placeholder}`,
                  }),
                  ...(testID ? [composeTestID(testID)] : []),
                ]}
              >
                <ListItem.HeadlineContent>
                  <ComposeText
                    color={current ? colors.text : colors.textTertiary}
                    // The size typed in every `Field`, value and placeholder alike.
                    style={{ fontSize: type.lead.fontSize }}
                  >
                    {current ?? placeholder}
                  </ComposeText>
                </ListItem.HeadlineContent>
                <ListItem.TrailingContent>
                  <RNHostView matchContents>
                    <View style={styles.chevron}>
                      <Icon
                        name="chevronUpDown"
                        size={20}
                        color="textSecondary"
                      />
                    </View>
                  </RNHostView>
                </ListItem.TrailingContent>
              </ListItem>
              <ExposedDropdownMenu
                expanded={expanded}
                onDismissRequest={() => setExpanded(false)}
              >
                {options.map((option) => (
                  <DropdownMenuItem
                    key={option.value}
                    onClick={() => {
                      setExpanded(false);
                      onChange(option.value);
                    }}
                  >
                    <DropdownMenuItem.Text>
                      <ComposeText>{option.label}</ComposeText>
                    </DropdownMenuItem.Text>
                  </DropdownMenuItem>
                ))}
              </ExposedDropdownMenu>
            </ExposedDropdownMenuBox>
          </ComposeHost>
        </View>
      )}
      {error ? (
        <Text variant="callout" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.xs + 2 },
  box: {
    minHeight: BOX,
    borderRadius: radius.field,
    borderCurve: "continuous",
    overflow: "hidden",
    justifyContent: "center",
  },
  host: { alignSelf: "stretch" },
  chevron: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
});
