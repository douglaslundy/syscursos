import { beforeEach, describe, expect, it, vi } from "vitest";

const repo = vi.hoisted(() => ({ listStudentCourseEnrollments: vi.fn() }));

vi.mock("@/server/repositories/student-repository", () => repo);
vi.mock("@/server/services/student-service", () => ({ getCourseAccessStatus: () => "AVAILABLE" }));

import { runAsAgentStudent } from "@/server/auth/agent-context";
import { listAvailableCourses } from "@/server/services/study-access";

beforeEach(() => {
  vi.resetAllMocks();
  repo.listStudentCourseEnrollments.mockResolvedValue([
    { courseId: "a", course: { title: "A" } },
    { courseId: "b", course: { title: "B" } },
  ]);
});

describe("listAvailableCourses na Alexa", () => {
  it("fora da Alexa devolve todos", async () => {
    expect((await listAvailableCourses("s")).map((course) => course.id)).toEqual(["a", "b"]);
  });

  it("dentro da Alexa tira os cursos que o aluno desmarcou", async () => {
    const ids = await runAsAgentStudent("s", async () => (await listAvailableCourses("s")).map((course) => course.id), ["b"]);

    expect(ids).toEqual(["a"]);
  });
});
