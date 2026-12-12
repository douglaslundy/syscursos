import { createHmac } from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  rateLimitEvent: { count: vi.fn(), create: vi.fn(), deleteMany: vi.fn() },
  alexaAccess: { create: vi.fn(), deleteMany: vi.fn(), findUnique: vi.fn() },
  studentProfile: { findUnique: vi.fn() },
  enrollment: { updateMany: vi.fn(), findMany: vi.fn() }
}));
const rate = vi.hoisted(() => ({ hitGlobal: vi.fn(), isLimited: vi.fn() }));
const student = vi.hoisted(() => ({ requireStudentProfileId: vi.fn() }));

vi.mock("@/lib/db/prisma", () => ({ prisma: db }));
vi.mock("@/server/security/rate-limit", () => ({ hitGlobal: rate.hitGlobal, isLimited: rate.isLimited }));
vi.mock("@/server/services/student-service", () => student);
vi.mock("@/server/services/study-access", () => ({ listAvailableCourses: vi.fn() }));

import { deleteAlexaCode, findStudentByAccess, generateAlexaCode, getAlexaStatus, loginByAlexaCode } from "@/server/services/alexa-access-service";

const SECRET = "s".repeat(32);
const ACCESS = "3f2b9c1e-8d4a-4b7e-9c2f-1a2b3c4d5e6f";
const hmac = (code: string) => createHmac("sha256", SECRET).update(code).digest("hex");
const profile = (status = "ACTIVE", accessExpiresAt: Date | null = null) => ({ id: "stu-1", user: { name: "Douglas Silva", status, accessExpiresAt } });

beforeEach(() => {
  vi.resetAllMocks();
  process.env.ALEXA_CODE_SECRET = SECRET;
  rate.hitGlobal.mockResolvedValue(true);
  student.requireStudentProfileId.mockResolvedValue("stu-1");
});

describe("generateAlexaCode", () => {
  it("gera 6 dígitos e guarda só o hash", async () => {
    const { code } = await generateAlexaCode();
    const data = db.alexaAccess.create.mock.calls[0][0].data;

    expect(code).toMatch(/^\d{6}$/);
    expect(data).toEqual({ studentId: "stu-1", codeHash: hmac(code) });
  });

  it("renovar apaga a linha anterior antes de criar outra", async () => {
    await generateAlexaCode();

    expect(db.alexaAccess.deleteMany).toHaveBeenCalledWith({ where: { studentId: "stu-1" } });
    expect(db.alexaAccess.deleteMany.mock.invocationCallOrder[0]).toBeLessThan(db.alexaAccess.create.mock.invocationCallOrder[0]);
  });

  it("colisão de código tenta outro", async () => {
    db.alexaAccess.create.mockRejectedValueOnce(Object.assign(new Error("unique"), { code: "P2002" }));

    expect((await generateAlexaCode()).code).toMatch(/^\d{6}$/);
    expect(db.alexaAccess.create).toHaveBeenCalledTimes(2);
  });

  it("sem segredo configurado, falha sem gravar", async () => {
    process.env.ALEXA_CODE_SECRET = "curto";

    await expect(generateAlexaCode()).rejects.toThrow("ALEXA_CODE_SECRET");
    expect(db.alexaAccess.deleteMany).not.toHaveBeenCalled();
  });
});

describe("loginByAlexaCode", () => {
  it("código certo devolve o access e o primeiro nome", async () => {
    db.alexaAccess.findUnique.mockResolvedValue({ id: ACCESS, studentId: "stu-1" });
    db.studentProfile.findUnique.mockResolvedValue(profile());

    expect(await loginByAlexaCode("13 47 92", "echo-1")).toEqual({ ok: true, access: ACCESS, name: "Douglas" });
    expect(db.alexaAccess.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { codeHash: hmac("134792") } }));
    expect(rate.hitGlobal).toHaveBeenCalledWith("alexa-login:echo-1", 10, 900_000);
  });

  it("código errado ou com tamanho errado dá invalid_code", async () => {
    db.alexaAccess.findUnique.mockResolvedValue(null);

    expect(await loginByAlexaCode("000000", "echo-1")).toEqual({ ok: false, error: "invalid_code" });
    expect(await loginByAlexaCode("123", "echo-1")).toEqual({ ok: false, error: "invalid_code" });
  });

  it("excesso de tentativas não consulta o banco", async () => {
    rate.hitGlobal.mockResolvedValue(false);

    expect(await loginByAlexaCode("134792", "echo-1")).toEqual({ ok: false, error: "rate_limited" });
    expect(db.alexaAccess.findUnique).not.toHaveBeenCalled();
  });

  it("aluno bloqueado ou expirado não entra", async () => {
    db.alexaAccess.findUnique.mockResolvedValue({ id: ACCESS, studentId: "stu-1" });

    db.studentProfile.findUnique.mockResolvedValueOnce(profile("BLOCKED"));
    expect(await loginByAlexaCode("134792", "echo-1")).toEqual({ ok: false, error: "invalid_code" });
    db.studentProfile.findUnique.mockResolvedValueOnce(profile("ACTIVE", new Date(Date.now() - 1000)));
    expect(await loginByAlexaCode("134792", "echo-1")).toEqual({ ok: false, error: "invalid_code" });
  });
});

describe("findStudentByAccess", () => {
  it("devolve o aluno ativo dono do access", async () => {
    db.alexaAccess.findUnique.mockResolvedValue({ studentId: "stu-1" });
    db.studentProfile.findUnique.mockResolvedValue(profile());

    expect(await findStudentByAccess(ACCESS)).toBe("stu-1");
  });

  it("null para access removido, aluno bloqueado ou valor que não é UUID", async () => {
    db.alexaAccess.findUnique.mockResolvedValueOnce(null);
    expect(await findStudentByAccess(ACCESS)).toBeNull();

    db.alexaAccess.findUnique.mockResolvedValueOnce({ studentId: "stu-1" });
    db.studentProfile.findUnique.mockResolvedValueOnce(profile("BLOCKED"));
    expect(await findStudentByAccess(ACCESS)).toBeNull();

    db.alexaAccess.findUnique.mockClear();
    expect(await findStudentByAccess("stu-1")).toBeNull();
    expect(db.alexaAccess.findUnique).not.toHaveBeenCalled();
  });
});

describe("status e exclusão", () => {
  it("getAlexaStatus diz se há código e desde quando", async () => {
    db.alexaAccess.findUnique.mockResolvedValueOnce({ createdAt: new Date("2026-12-11T12:00:00Z") });
    expect(await getAlexaStatus()).toEqual({ active: true, createdAt: "2026-12-11T12:00:00.000Z" });

    db.alexaAccess.findUnique.mockResolvedValueOnce(null);
    expect(await getAlexaStatus()).toEqual({ active: false, createdAt: null });
  });

  it("deleteAlexaCode apaga o acesso do aluno logado", async () => {
    await deleteAlexaCode();

    expect(db.alexaAccess.deleteMany).toHaveBeenCalledWith({ where: { studentId: "stu-1" } });
  });
});

describe("limite total de códigos errados", () => {
  const HOUR = 3_600_000;

  it("trava todos os aparelhos, sem nem consultar o código", async () => {
    rate.isLimited.mockResolvedValue(true);
    expect(await loginByAlexaCode("134792", "echo-novo")).toEqual({ ok: false, error: "rate_limited" });
    expect(rate.isLimited).toHaveBeenCalledWith("alexa-login-fail", 30, HOUR);
    expect(db.alexaAccess.findUnique).not.toHaveBeenCalled();
  });

  it("conta o código errado", async () => {
    db.alexaAccess.findUnique.mockResolvedValue(null);
    await loginByAlexaCode("000000", "echo-1");
    expect(rate.hitGlobal).toHaveBeenCalledWith("alexa-login-fail", 30, HOUR);
  });

  it("não conta o código certo", async () => {
    db.alexaAccess.findUnique.mockResolvedValue({ id: ACCESS, studentId: "stu-1" });
    db.studentProfile.findUnique.mockResolvedValue(profile());
    expect((await loginByAlexaCode("134792", "echo-1")).ok).toBe(true);
    expect(rate.hitGlobal).not.toHaveBeenCalledWith("alexa-login-fail", 30, HOUR);
  });

  it("isLimited conta no banco sem registrar tentativa", async () => {
    const { isLimited } = await vi.importActual<typeof import("@/server/security/rate-limit")>("@/server/security/rate-limit");
    db.rateLimitEvent.count.mockResolvedValue(30);
    expect(await isLimited("k", 30, HOUR)).toBe(true);
    db.rateLimitEvent.count.mockResolvedValue(29);
    expect(await isLimited("k", 30, HOUR)).toBe(false);
    expect(db.rateLimitEvent.create).not.toHaveBeenCalled();
  });
});

describe("cursos na revisão da Alexa", () => {
  it("setAlexaCourseReview grava só na matrícula do próprio aluno", async () => {
    const { setAlexaCourseReview } = await import("@/server/services/alexa-access-service");
    db.enrollment.updateMany.mockResolvedValue({ count: 1 });

    await setAlexaCourseReview("c1", false);

    expect(db.enrollment.updateMany).toHaveBeenCalledWith({ where: { studentId: "stu-1", courseId: "c1" }, data: { alexaReview: false } });
  });

  it("listAlexaHiddenCourseIds devolve os cursos desmarcados", async () => {
    const { listAlexaHiddenCourseIds } = await import("@/server/services/alexa-access-service");
    db.enrollment.findMany.mockResolvedValue([{ courseId: "c2" }]);

    expect(await listAlexaHiddenCourseIds("stu-1")).toEqual(["c2"]);
    expect(db.enrollment.findMany).toHaveBeenCalledWith({ where: { studentId: "stu-1", alexaReview: false }, select: { courseId: true } });
  });
});
