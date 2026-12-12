import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({ generateAlexaCodeAction: vi.fn(), deleteAlexaCodeAction: vi.fn(), setAlexaCourseReviewAction: vi.fn() }));

vi.mock("@/server/actions/alexa-actions", () => actions);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { AlexaAccessPanel } from "@/components/student/alexa-access-panel";

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("AlexaAccessPanel", () => {
  it("sem código: gera e mostra o código uma vez, com o aviso", async () => {
    actions.generateAlexaCodeAction.mockResolvedValue({ code: "134792" });
    render(<AlexaAccessPanel active={false} createdAt={null} />);
    expect(screen.queryByText("Excluir")).toBeNull();

    fireEvent.click(screen.getByText("Gerar codigo"));

    await waitFor(() => expect(screen.getByTestId("alexa-code").textContent).toBe("134792"));
    expect(screen.getByText(/nao sera mostrado de novo/)).toBeTruthy();
  });

  it("com código: mostra a data, renovar e excluir; excluir chama a ação", async () => {
    render(<AlexaAccessPanel active createdAt="2026-12-11T15:00:00.000Z" />);
    expect(screen.getByText(/11\/12\/2026/)).toBeTruthy();
    expect(screen.getByText("Renovar codigo")).toBeTruthy();

    fireEvent.click(screen.getByText("Excluir"));

    await waitFor(() => expect(actions.deleteAlexaCodeAction).toHaveBeenCalled());
  });

  it("lista os cursos marcados e grava a escolha de cada um", async () => {
    render(<AlexaAccessPanel active courses={[{ courseId: "c1", title: "Excel", enabled: true }, { courseId: "c2", title: "Poker", enabled: false }]} createdAt={null} />);
    const [excel, poker] = screen.getAllByRole("checkbox") as HTMLInputElement[];
    expect([excel.checked, poker.checked]).toEqual([true, false]);

    fireEvent.click(excel);

    await waitFor(() => expect(actions.setAlexaCourseReviewAction).toHaveBeenCalledWith("c1", false));
  });
});
