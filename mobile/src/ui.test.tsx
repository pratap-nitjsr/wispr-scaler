import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { Text } from "./ui";

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useContext: () => "hi",
}));
vi.mock("react-native", () => ({
  Text: "native-text",
  ActivityIndicator: "spinner",
  Pressable: "button",
  TextInput: "input",
  View: "view",
  StyleSheet: { create: (styles: unknown) => styles },
}));

describe("localized text without changing record content", () => {
  it("translates interface text but preserves a beneficiary/record with the same word", () => {
    expect(Text({ children: "Today" }).props.children).not.toEqual(["Today"]);
    expect(Text({ children: "Today", verbatim: true }).props.children).toBe(
      "Today",
    );
  });
  it("normalizes multiline interface instructions and leaves nested patient text untouched", () => {
    const patient = createElement("record", null, "Meena");
    const result = Text({ children: ["Review \n all fields", patient] }).props
      .children;
    expect(result[0]).toBe("सभी फ़ील्ड जाँचें");
    expect(result[1].props.children).toBe("Meena");
  });
});
