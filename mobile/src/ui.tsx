import { Children, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text as NativeText,
  TextInput,
  View,
  type TextInputProps,
  type TextProps,
} from "react-native";
import { useLocale } from "./locale";

export function Text({
  children,
  verbatim = false,
  ...props
}: TextProps & { verbatim?: boolean }) {
  const tx = useLocale();
  return (
    <NativeText {...props}>
      {verbatim
        ? children
        : Children.map(children, (child) =>
            typeof child === "string" ? tx(child) : child,
          )}
    </NativeText>
  );
}

export const colors = {
  background: "#F5F5EF",
  paper: "#FFFFFF",
  ink: "#203D34",
  muted: "#65796F",
  green: "#1C604C",
  lime: "#DFEEBA",
  line: "#DAE2D9",
  orange: "#9D4A28",
  pale: "#FFF0E6",
};

export const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: colors.background },
  page: { padding: 22, paddingBottom: 36, gap: 18 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flexWrap: "wrap",
  },
  between: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  title: {
    fontSize: 32,
    fontWeight: "700",
    color: colors.ink,
    letterSpacing: -1,
  },
  subtitle: { fontSize: 22, fontWeight: "600", color: colors.ink },
  body: { fontSize: 16, lineHeight: 24, color: colors.ink },
  small: { fontSize: 13, lineHeight: 20, color: colors.muted },
  label: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.4,
    color: colors.muted,
  },
  card: {
    backgroundColor: colors.paper,
    padding: 20,
    borderRadius: 22,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  hero: {
    backgroundColor: colors.green,
    padding: 24,
    borderRadius: 26,
    gap: 16,
  },
  heroTitle: {
    fontSize: 30,
    lineHeight: 38,
    fontWeight: "600",
    color: "#FFFFFF",
    letterSpacing: -0.8,
  },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    padding: 14,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: "#FFFFFF",
  },
  button: {
    minHeight: 52,
    backgroundColor: colors.green,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    paddingVertical: 13,
  },
  secondary: { backgroundColor: "#E8EEE4" },
  buttonText: { fontSize: 16, fontWeight: "600", color: "#FFFFFF" },
  secondaryText: { color: colors.green },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.paper,
  },
  chipActive: { backgroundColor: colors.lime, borderColor: colors.green },
  divider: { height: 1, backgroundColor: colors.line },
  stat: {
    flex: 1,
    minWidth: 80,
    padding: 16,
    borderRadius: 18,
    backgroundColor: colors.paper,
    gap: 8,
  },
  statValue: { fontSize: 32, fontWeight: "600", color: colors.green },
  notice: {
    backgroundColor: colors.pale,
    padding: 14,
    borderRadius: 14,
    gap: 8,
  },
  tabs: {
    flexDirection: "row",
    paddingHorizontal: 4,
    paddingVertical: 8,
    backgroundColor: colors.paper,
    borderTopWidth: 1,
    borderColor: colors.line,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 54,
    gap: 4,
    borderRadius: 14,
  },
  tabActive: { backgroundColor: "#EDF2E5" },
  tabText: { fontSize: 11, color: colors.muted, fontWeight: "600" },
  modal: { flex: 1, backgroundColor: colors.background },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.lime,
    alignItems: "center",
    justifyContent: "center",
  },
});

export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

export function Button({
  label,
  onPress,
  secondary = false,
  disabled = false,
  busy = false,
}: {
  label: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  busy?: boolean;
}) {
  const tx = useLocale();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tx(label)}
      accessibilityState={{ disabled: disabled || busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.secondary,
        { opacity: disabled || busy ? 0.5 : pressed ? 0.75 : 1 },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={secondary ? colors.green : "#FFFFFF"} />
      ) : (
        <Text style={[styles.buttonText, secondary && styles.secondaryText]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const tx = useLocale();
  return (
    <View style={{ gap: 7 }}>
      <Text style={styles.small}>{label}</Text>
      <TextInput
        accessibilityLabel={tx(label)}
        placeholderTextColor={colors.muted}
        {...props}
        placeholder={props.placeholder ? tx(props.placeholder) : undefined}
        style={[
          styles.input,
          props.multiline && { minHeight: 120, textAlignVertical: "top" },
          props.style,
        ]}
      />
    </View>
  );
}

export function Chips<T extends string>({
  values,
  selected,
  onChange,
}: {
  values: { value: T; label: string }[];
  selected: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.row}>
      {values.map(({ value, label }) => (
        <Pressable
          key={value}
          accessibilityRole="radio"
          accessibilityState={{ selected: selected === value }}
          onPress={() => onChange(value)}
          style={[styles.chip, selected === value && styles.chipActive]}
        >
          <Text style={styles.body}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
