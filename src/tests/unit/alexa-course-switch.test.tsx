import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({ setAlexaCourseReviewAction: vi.fn() }));

vi.mock("@/server/actions/alexa-actions", () => actions);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { AlexaCourseSwitch } from "@/components/student/alexa-course-switch";

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("AlexaCourseSwitch", () => {
  it("mostra o estado e grava a escolha ao clicar", async () => {
    render(<AlexaCourseSwitch courseId="c1" enabled={false} />);
    const toggle = screen.getByRole("switch");
    expect(toggle.getAttribute("aria-checked")).toBe("false");

    fireEvent.click(toggle);

    await waitFor(() => expect(actions.setAlexaCourseReviewAction).toHaveBeenCalledWith("c1", true));
    expect(toggle.getAttribute("aria-checked")).toBe("true");
  });

  it("volta ao estado anterior e avisa se a gravação falhar", async () => {
    actions.setAlexaCourseReviewAction.mockRejectedValue(new Error("x"));
    render(<AlexaCourseSwitch courseId="c1" enabled />);

    fireEvent.click(screen.getByRole("switch"));

    await waitFor(() => expect(screen.getByText(/Nao foi possivel/)).toBeTruthy());
    expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("true");
  });
});
