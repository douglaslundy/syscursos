import { beforeEach, describe, expect, it, vi } from "vitest";

const svc = vi.hoisted(() => ({
  dashboard: vi.fn(),
  startQuiz: vi.fn(),
  startDeck: vi.fn(),
  submit: vi.fn(),
  check: vi.fn(),
  queue: vi.fn(),
  findCard: vi.fn(),
  review: vi.fn(),
  generate: vi.fn(),
  chat: vi.fn(),
  pendingGen: vi.fn(),
  pendingQuiz: vi.fn(),
}));

vi.mock("@/server/services/student-service", () => ({ getStudentDashboard: svc.dashboard, getStudentCourse: vi.fn() }));
vi.mock("@/server/services/course-quiz-service", () => ({ startCourseQuiz: svc.startQuiz, startCourseDeck: svc.startDeck, submitCourseQuiz: svc.submit, checkCourseQuizAnswer: svc.check, countPendingQuizByCourse: svc.pendingQuiz }));
vi.mock("@/server/services/review-service", () => ({ getReviewQueue: svc.queue, findReviewCard: svc.findCard, reviewCard: svc.review }));
vi.mock("@/server/services/ai/ai-content-service", () => ({ generateAiContent: svc.generate, listLessonAiItems: vi.fn() }));
vi.mock("@/server/services/ai/chat-service", () => ({ askLessonChat: svc.chat }));
vi.mock("@/server/services/material-queue-service", () => ({ pendingGenerationByCourse: svc.pendingGen, countPendingMaterials: vi.fn(), generatePendingMaterials: vi.fn() }));
vi.mock("@/server/services/transcript-service", () => ({ findTranscribableLesson: vi.fn(), generateLessonTranscript: vi.fn() }));

import { AGENT_TOOLS, callAgentTool } from "@/server/agent/agent-tools";
import { runAsAgentStudent } from "@/server/auth/agent-context";

const C = "11111111-1111-4111-8111-111111111111";
const L = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  vi.resetAllMocks();
  svc.queue.mockResolvedValue({ due: [], fresh: [], dueTotal: 0 });
  svc.pendingQuiz.mockResolvedValue(new Map());
  svc.pendingGen.mockResolvedValue(new Map());
});

describe("agent tools", () => {
  it("expõe nomes únicos com schema de objeto", () => {
    const names = AGENT_TOOLS.map((tool) => tool.name);

    expect(new Set(names).size).toBe(names.length);
    expect(AGENT_TOOLS.every((tool) => tool.inputSchema.type === "object" && tool.description.length > 20)).toBe(true);
  });

  it("list_courses lista só cursos disponíveis e em andamento, com porcentagem", async () => {
    const card = (id: string, enrollmentStatus: string, percentage: number) => ({ id, title: `Curso ${id}`, enrollmentStatus, progress: { completedLessons: percentage, totalLessons: 100, percentage } });

    svc.dashboard.mockResolvedValue({ courses: [card("a", "AVAILABLE", 40), card("b", "AVAILABLE", 100), card("c", "EXPIRED", 10), card("d", "AVAILABLE", 0)] });

    expect(await callAgentTool("list_courses", {})).toMatchObject({ ok: true, data: { courses: [{ courseId: "a", percent: 40 }, { courseId: "d", percent: 0 }] } });
    expect(await callAgentTool("list_courses", { includeFinished: true })).toMatchObject({ data: { courses: [{ courseId: "a" }, { courseId: "b" }, { courseId: "d" }] } });
  });

  it("list_courses esconde, em qualquer tipo (quiz, revisão, resumos), o curso que o aluno tirou da Alexa", async () => {
    const card = (id: string) => ({ id, title: `Curso ${id}`, enrollmentStatus: "AVAILABLE", progress: { completedLessons: 10, totalLessons: 100, percentage: 10 } });

    svc.dashboard.mockResolvedValue({ courses: [card("a"), card("b")] });
    svc.queue.mockResolvedValue({ due: [{ courseId: "a" }, { courseId: "b" }], fresh: [], dueTotal: 2 });

    const run = (kind: string) => runAsAgentStudent("stu", () => callAgentTool("list_courses", { scope: "all", kind }), ["b"]);

    expect(await run("review")).toMatchObject({ data: { courses: [{ courseId: "a" }] } });
    expect((await run("review") as { data: { courses: unknown[] } }).data.courses).toHaveLength(1);
    expect((await run("material") as { data: { courses: unknown[] } }).data.courses).toHaveLength(1);
    expect((await runAsAgentStudent("stu", () => callAgentTool("list_courses", {}), ["b"]) as { data: { courses: unknown[] } }).data.courses).toHaveLength(1);
  });

  it("na Alexa, curso desmarcado é negado em qualquer ferramenta e a sessão geral exige escolher o curso", async () => {
    const uid = "11111111-1111-4111-8111-111111111111";
    const run = (name: string, args: object) => runAsAgentStudent("stu", () => callAgentTool(name, args), [uid]);

    expect(await run("list_lessons", { courseId: uid })).toEqual({ ok: false, error: "forbidden" });
    expect(await run("get_material", { courseId: uid, lessonId: uid, kind: "summary" })).toEqual({ ok: false, error: "forbidden" });
    expect(await run("start_session", { kind: "quiz", format: "choice", scope: "all" })).toEqual({ ok: false, error: "course_required" });
  });

  it("list_courses com scope pending mostra só cursos com pendência; all mostra todos, inclusive concluídos", async () => {
    const card = (id: string, percentage: number) => ({ id, title: `Curso ${id}`, enrollmentStatus: "AVAILABLE", progress: { completedLessons: percentage, totalLessons: 100, percentage } });

    svc.dashboard.mockResolvedValue({ courses: [card("a", 40), card("b", 100), card("d", 0)] });
    svc.queue.mockResolvedValue({ due: [{ courseId: "b" }, { courseId: "b" }], fresh: [{ courseId: "d" }], dueTotal: 2 });

    expect(await callAgentTool("list_courses", { scope: "pending", kind: "review" })).toMatchObject({ data: { courses: [{ courseId: "b", pending: 2 }, { courseId: "d", pending: 1 }] } });
    expect(await callAgentTool("list_courses", { scope: "all", kind: "review" })).toMatchObject({ data: { courses: [{ courseId: "a", pending: 0 }, { courseId: "b" }, { courseId: "d" }] } });
  });

  it("list_courses generate lista só as aulas pendentes de cada curso, com o que falta", async () => {
    const card = (id: string) => ({ id, title: `Curso ${id}`, enrollmentStatus: "AVAILABLE", progress: { completedLessons: 5, totalLessons: 10, percentage: 50 } });

    svc.dashboard.mockResolvedValue({ courses: [card("a"), card("b")] });
    svc.pendingGen.mockResolvedValue(new Map([["a", [{ title: "Aula 3", missing: ["quiz", "resumo"] }]]]));

    const result = await callAgentTool("list_courses", { scope: "pending", kind: "generate" });

    expect(result).toMatchObject({ data: { courses: [{ courseId: "a", pending: 1, pendingLessons: [{ title: "Aula 3", missing: ["quiz", "resumo"] }] }] } });
    expect((result as { data: { courses: unknown[] } }).data.courses).toHaveLength(1);
  });

  it("start_session quiz de múltipla escolha esconde o gabarito e usa só pendentes", async () => {
    svc.startQuiz.mockResolvedValue({
      ok: true,
      quiz: { questions: [{ q: "P1", options: ["a", "b", "c", "d"], correct: 2, explanation: "x", source: "Curso - Aula", context: "Contexto curto." }] },
      refs: [{ courseId: C, lessonId: L, key: "k1" }],
    });

    const result = await callAgentTool("start_session", { kind: "quiz", format: "choice", scope: "pending", courseId: C, count: 5 });

    expect(svc.startQuiz).toHaveBeenCalledWith(C, 5, { onlyDue: true });
    expect(result).toMatchObject({ ok: true, data: { format: "choice", questions: [{ n: 1, q: "P1", options: ["a", "b", "c", "d"] }], refs: [{ key: "k1" }] } });
    expect(JSON.stringify(result)).not.toContain("explanation");
    expect((result as { data: { questions: Array<{ display: string }> } }).data.questions[0].display).toBe("*Pergunta 1/1* — Curso - Aula\n\n_Contexto curto._\n\nP1\nA) a\nB) b\nC) c\nD) d");
    expect(JSON.stringify(result)).not.toContain('"correct"');
  });

  it("start_session sem courseId e scope all busca todos os cursos, incluindo já respondidas", async () => {
    svc.startQuiz.mockResolvedValue({ ok: false, error: "no_quiz" });

    const result = await callAgentTool("start_session", { kind: "quiz", format: "choice", scope: "all" });

    expect(svc.startQuiz).toHaveBeenCalledWith(null, 10, { onlyDue: false });
    expect(result).toEqual({ ok: false, error: "no_quiz" });
  });

  it("start_session review em baralho usa a fila de revisão sem expor o verso", async () => {
    const card = (cardKey: string, courseId: string) => ({ courseId, courseTitle: "Curso", moduleTitle: "M", lessonId: L, lessonTitle: "Aula", cardKey, q: `Pergunta ${cardKey}`, a: "SEGREDO", isNew: false });

    svc.queue.mockResolvedValue({ due: [card("a", C), card("b", "outro")], fresh: [card("c", C)], dueTotal: 2 });

    const result = await callAgentTool("start_session", { kind: "review", format: "deck", scope: "pending", courseId: C });

    expect(result).toMatchObject({ ok: true, data: { format: "deck", cards: [{ cardKey: "a", q: "Pergunta a" }, { cardKey: "c" }] } });
    expect(JSON.stringify(result)).not.toContain("SEGREDO");
  });

  it("start_session review pendente vazio devolve none_pending", async () => {
    svc.queue.mockResolvedValue({ due: [], fresh: [], dueTotal: 0 });

    expect(await callAgentTool("start_session", { kind: "review", format: "deck", scope: "pending" })).toEqual({ ok: false, error: "none_pending" });
  });

  it("start_session baralho do banco de quiz usa startCourseDeck", async () => {
    svc.startDeck.mockResolvedValue({ ok: true, cards: [{ courseId: C, courseTitle: "Curso", moduleTitle: "M", lessonId: L, lessonTitle: "Aula", cardKey: "quiz:k", q: "P", a: "R", isNew: true }] });

    const result = await callAgentTool("start_session", { kind: "quiz", format: "deck", scope: "all", count: 3 });

    expect(svc.startDeck).toHaveBeenCalledWith(null, 3, { onlyDue: false });
    expect(result).toMatchObject({ ok: true, data: { cards: [{ cardKey: "quiz:k", q: "P" }] } });
  });

  it("submit_quiz corrige no servidor e devolve acertos, letra certa e explicação", async () => {
    svc.submit.mockResolvedValue({ ok: true, score: 1, total: 2, results: [{ correct: true, chosen: 1, answer: 1, explanation: "e1" }, { correct: false, chosen: null, answer: 3, explanation: "e2" }] });

    const result = await callAgentTool("submit_quiz", { refs: [{ courseId: C, lessonId: L, key: "a" }, { courseId: C, lessonId: L, key: "b" }], answers: [1, null] });

    expect(result).toMatchObject({ ok: true, data: { score: 1, total: 2, percent: 50, results: [{ correct: true }, { correct: false, correctLetter: "D", explanation: "e2" }] } });
  });

  it("check_answer confere uma resposta e devolve a letra certa e a explicação", async () => {
    svc.check.mockResolvedValue({ correct: false, answer: 2, explanation: "porque sim" });

    const ref = { courseId: C, lessonId: L, key: "a" };

    expect(await callAgentTool("check_answer", { ref, choice: 0 })).toMatchObject({ ok: true, data: { correct: false, correctLetter: "C", explanation: "porque sim" } });
    expect(svc.check).toHaveBeenCalledWith({ ref, choice: 0 });

    svc.check.mockResolvedValue(null);
    expect(await callAgentTool("check_answer", { ref, choice: 0 })).toEqual({ ok: false, error: "stale_session" });
  });

  it("answer_card compara a resposta digitada e sugere a nota", async () => {
    svc.findCard.mockResolvedValue({ a: "Mitocôndria - produz energia" });

    const result = await callAgentTool("answer_card", { courseId: C, lessonId: L, cardKey: "k", userAnswer: "mitocondria" });

    expect(result).toMatchObject({ ok: true, data: { expected: "Mitocôndria - produz energia", suggestedGrade: expect.any(String) } });
    expect((result as { data: { percent: number } }).data.percent).toBeGreaterThanOrEqual(70);
  });

  it("answer_card com cartão inexistente devolve not_found", async () => {
    svc.findCard.mockResolvedValue(null);

    expect(await callAgentTool("answer_card", { courseId: C, lessonId: L, cardKey: "k", userAnswer: "x" })).toEqual({ ok: false, error: "not_found" });
  });

  it("rate_card grava só as 4 notas do SRS", async () => {
    svc.review.mockResolvedValue({ intervalDays: 3, dueAt: "2026-10-27T00:00:00.000Z" });

    expect(await callAgentTool("rate_card", { courseId: C, lessonId: L, cardKey: "k", grade: "good" })).toMatchObject({ ok: true, data: { nextReviewInDays: 3 } });
    expect(await callAgentTool("rate_card", { courseId: C, lessonId: L, cardKey: "k", grade: "muito_facil" })).toMatchObject({ ok: false, error: "invalid_input" });
  });

  it("tool desconhecida e entrada inválida não lançam", async () => {
    expect(await callAgentTool("nada", {})).toEqual({ ok: false, error: "unknown_tool" });
    expect(await callAgentTool("submit_quiz", { refs: [], answers: "x" })).toMatchObject({ ok: false, error: "invalid_input" });
  });

  it("erro inesperado vira erro genérico sem vazar detalhes", async () => {
    svc.dashboard.mockRejectedValue(new Error("senha do banco"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(await callAgentTool("list_courses", {})).toEqual({ ok: false, error: "internal_error" });
  });
  it("list_courses diz, por curso, o que há para estudar (revisão, quiz, material pronto) e o que dá para gerar", async () => {
    const card = (id: string, completed: number) => ({ id, title: `Curso ${id}`, enrollmentStatus: "AVAILABLE", progress: { completedLessons: completed, totalLessons: 100, percentage: 10 } });

    svc.dashboard.mockResolvedValue({ courses: [card("a", 5), card("b", 3)] });
    svc.queue.mockResolvedValue({ due: [{ courseId: "a" }, { courseId: "a" }], fresh: [], dueTotal: 2 });
    svc.pendingQuiz.mockResolvedValue(new Map([["a", 4]]));
    svc.pendingGen.mockResolvedValue(new Map([["b", [{ title: "x", missing: ["summary"] }, { title: "y", missing: ["summary"] }, { title: "z", missing: ["summary"] }]]]));

    const { data } = (await callAgentTool("list_courses", {})) as { data: { courses: Array<{ courseId: string; available: object }> } };

    expect(data.courses[0]).toMatchObject({ courseId: "a", available: { review: 2, quiz: 4, study: 5, generate: 0 } });
    expect(data.courses[1]).toMatchObject({ courseId: "b", available: { review: 0, quiz: 0, study: 0, generate: 3 } });
  });
});
