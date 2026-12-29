import { router } from "expo-router";
import { backFromTab, goBackOr, openInnerTab, resetTabOrigin } from "./navigation";

jest.mock("expo-router", () => ({
  router: {
    back: jest.fn(),
    canGoBack: jest.fn(),
    navigate: jest.fn(),
    replace: jest.fn(),
  },
}));

beforeEach(() => jest.clearAllMocks());

describe("goBackOr", () => {
  it("returns to navigation history when it exists", () => {
    jest.mocked(router.canGoBack).mockReturnValue(true);
    goBackOr("/");
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("uses the fallback without dispatching an invalid GO_BACK", () => {
    jest.mocked(router.canGoBack).mockReturnValue(false);
    goBackOr("/(tabs)");
    expect(router.back).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith("/(tabs)");
  });
});

describe("tabs opened from inside another tab", () => {
  it("go back to the tab that opened them, not always to the home", () => {
    openInnerTab("transactions", "sheet");
    expect(router.navigate).toHaveBeenLastCalledWith("/(tabs)/transactions");
    backFromTab("transactions");
    expect(router.navigate).toHaveBeenLastCalledWith("/(tabs)/sheet");

    openInnerTab("transactions", "index");
    backFromTab("transactions");
    expect(router.navigate).toHaveBeenLastCalledWith("/(tabs)");
  });

  it("keep one origin each", () => {
    openInnerTab("cards", "profile");
    openInnerTab("planning", "index");
    backFromTab("cards");
    expect(router.navigate).toHaveBeenLastCalledWith("/(tabs)/profile");
    backFromTab("planning");
    expect(router.navigate).toHaveBeenLastCalledWith("/(tabs)");
  });

  it("forget the origin when opened from the sidebar", () => {
    openInnerTab("transactions", "sheet");
    resetTabOrigin("transactions");
    backFromTab("transactions");
    expect(router.navigate).toHaveBeenLastCalledWith("/(tabs)");
  });
});
