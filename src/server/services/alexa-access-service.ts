import { createHmac, randomInt } from "node:crypto";

import { prisma } from "@/lib/db/prisma";
import { hitGlobal, isLimited } from "@/server/security/rate-limit";
import { listAvailableCourses } from "@/server/services/study-access";
import { requireStudentProfileId } from "@/server/services/student-service";

const MAX_LOGIN_ATTEMPTS = 10;
const LOGIN_WINDOW_MS = 15 * 60_000;
// Soma de todos os aparelhos: o userId da Alexa muda ao reativar a skill, entao o limite por aparelho sozinho nao segura forca bruta.
// shortcut: quem errar de proposito trava o login de todos por ate 1 hora; se acontecer, trocar o codigo por um maior.
const MAX_TOTAL_FAILURES = 30;
const FAILURE_WINDOW_MS = 60 * 60_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AlexaLogin = { ok: true; access: string; name: string } | { ok: false; error: "invalid_code" | "rate_limited" };

// HMAC: com so 6 digitos, um hash sem segredo seria quebrado por forca bruta a partir de um dump do banco.
function hashCode(code: string) {
  const secret = process.env.ALEXA_CODE_SECRET ?? "";

  if (secret.length < 32) throw new Error("ALEXA_CODE_SECRET ausente ou curto (minimo 32 caracteres).");

  return createHmac("sha256", secret).update(code).digest("hex");
}

async function activeProfile(studentId: string) {
  const profile = await prisma.studentProfile.findUnique({ where: { id: studentId }, select: { id: true, user: { select: { name: true, status: true, accessExpiresAt: true } } } });

  if (!profile || profile.user.status !== "ACTIVE") return null;
  if (profile.user.accessExpiresAt && profile.user.accessExpiresAt.getTime() <= Date.now()) return null;

  return profile;
}

// Aluno logado: um codigo por aluno. Renovar cria uma linha nova (id novo), o que derruba a Alexa conectada com o codigo antigo.
export async function generateAlexaCode() {
  const studentId = await requireStudentProfileId();
  const draw = () => String(randomInt(1_000_000)).padStart(6, "0");
  let code = draw();
  let codeHash = hashCode(code);

  await prisma.alexaAccess.deleteMany({ where: { studentId } });

  for (let attempt = 1; ; attempt++) {
    try {
      await prisma.alexaAccess.create({ data: { studentId, codeHash } });
      return { code };
    } catch (error) {
      if ((error as { code?: string }).code !== "P2002" || attempt >= 5) throw error;
      code = draw();
      codeHash = hashCode(code);
    }
  }
}

export async function deleteAlexaCode() {
  const studentId = await requireStudentProfileId();

  await prisma.alexaAccess.deleteMany({ where: { studentId } });
}

export async function getAlexaStatus() {
  const studentId = await requireStudentProfileId();
  const row = await prisma.alexaAccess.findUnique({ where: { studentId }, select: { createdAt: true } });

  return { active: Boolean(row), createdAt: row?.createdAt.toISOString() ?? null };
}

// `client` identifica o aparelho (hash do userId da Alexa) para limitar tentativas.
export async function loginByAlexaCode(rawCode: string, client: string): Promise<AlexaLogin> {
  if (await isLimited("alexa-login-fail", MAX_TOTAL_FAILURES, FAILURE_WINDOW_MS)) return { ok: false, error: "rate_limited" };
  if (!(await hitGlobal(`alexa-login:${client}`, MAX_LOGIN_ATTEMPTS, LOGIN_WINDOW_MS))) return { ok: false, error: "rate_limited" };

  const code = rawCode.replace(/\D/g, "");
  const row = code.length === 6 ? await prisma.alexaAccess.findUnique({ where: { codeHash: hashCode(code) }, select: { id: true, studentId: true } }) : null;
  const profile = row ? await activeProfile(row.studentId) : null;

  if (!row || !profile) {
    await hitGlobal("alexa-login-fail", MAX_TOTAL_FAILURES, FAILURE_WINDOW_MS);
    return { ok: false, error: "invalid_code" };
  }

  return { ok: true, access: row.id, name: profile.user.name?.trim().split(/\s+/)[0] ?? "aluno" };
}

export async function findStudentByAccess(access: string) {
  if (!UUID.test(access)) return null;

  const row = await prisma.alexaAccess.findUnique({ where: { id: access }, select: { studentId: true } });

  return row ? ((await activeProfile(row.studentId))?.id ?? null) : null;
}

// Cursos que o aluno tirou da revisão pela Alexa.
export async function listAlexaHiddenCourseIds(studentId: string) {
  const rows = await prisma.enrollment.findMany({ where: { studentId, alexaReview: false }, select: { courseId: true } });

  return rows.map((row) => row.courseId);
}

// Cursos do aluno com a marca "disponível na revisão da Alexa" (padrão: sim).
export async function listAlexaCourses() {
  const studentId = await requireStudentProfileId();
  const [courses, hidden] = await Promise.all([listAvailableCourses(studentId), listAlexaHiddenCourseIds(studentId)]);

  return courses.map((course) => ({ courseId: course.id, title: course.title, enabled: !hidden.includes(course.id) }));
}

// Estado do curso na revisão da Alexa; null se o aluno não está matriculado.
export async function getAlexaCourseReview(courseId: string) {
  const studentId = await requireStudentProfileId();
  const row = await prisma.enrollment.findFirst({ where: { studentId, courseId }, select: { alexaReview: true } });

  return row ? row.alexaReview : null;
}

export async function setAlexaCourseReview(courseId: string, enabled: boolean) {
  const studentId = await requireStudentProfileId();

  await prisma.enrollment.updateMany({ where: { studentId, courseId }, data: { alexaReview: enabled } });
}
