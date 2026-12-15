import { router } from "expo-router";
import { goBackOr } from "./navigation";

jest.mock("expo-router", () => ({
  router: {
    back: jest.fn(),
    canGoBack: jest.fn(),
    replace: jest.fn(),
  },
}));

describe("goBackOr", () => {
  beforeEach(() => jest.clearAllMocks());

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
