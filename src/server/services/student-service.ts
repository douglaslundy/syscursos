import { notFound, redirect } from "next/navigation";

import { getAgentStudentId } from "@/server/auth/agent-context";
import { requireAnyRole } from "@/server/auth/guards";
import { getCachedCourseContent } from "@/server/cache/course-content";
import * as repository from "@/server/repositories/student-repository";
import { calculateCourseProgress } from "@/server/services/progress-service";
import { getLessonVideoEmbed } from "@/server/services/video-platform-service";
import type { CompleteLessonInput } from "@/server/validators/student";
import type {
  LessonNoteInput,
  NotebookQueryInput,
  StudentProfileInput,
} from "@/server/validators/student";

export type CourseAccessStatus = "AVAILABLE" | "EXPIRED" | "INACTIVE" | "CANCELED";

export type StudentCourseCard = {
  id: string;
  title: string;
  description: string | null;
  coverImageUrl: string | null;
  enrollmentStatus: CourseAccessStatus;
  expiresAt: Date | null;
  progress: {
    completedLessons: number;
    totalLessons: number;
    percentage: number;
  };
};

export type ContinueLessonCard = {
  href: string;
  watchAgainHref: string;
  nextLessonHref: string | null;
  nextLessonTitle: string | null;
  courseTitle: string;
  moduleTitle: string;
  lessonTitle: string;
  lessonPosition: number;
  modulePosition: number;
  mode: "NEXT_LESSON" | "REVIEW_LAST";
} | null;

export async function getStudentDashboard() {
  const studentId = await requireStudentProfileId();
  const enrollments = await repository.listStudentCourseEnrollments(studentId);

  const allCards = await buildStudentCourseCards(studentId, enrollments);
  // Subcursos so aparecem dentro do curso pai; o progresso do pai soma o dos filhos.
  const parentOf = new Map(enrollments.map((e) => [e.courseId, e.course.parentId]));
  const sums = new Map<string, { completedLessons: number; totalLessons: number }>();

  for (const card of allCards) {
    const parentId = parentOf.get(card.id);
    if (!parentId) continue;
    const sum = sums.get(parentId) ?? { completedLessons: 0, totalLessons: 0 };
    sum.completedLessons += card.progress.completedLessons;
    sum.totalLessons += card.progress.totalLessons;
    sums.set(parentId, sum);
  }

  const courses = allCards
    .filter((card) => !parentOf.get(card.id))
    .map((card) => {
      const sum = sums.get(card.id);
      return sum ? { ...card, progress: calculateCourseProgress(sum.completedLessons, sum.totalLessons) } : card;
    });

  const continueLesson = await resolveContinueLessonCard(studentId, enrollments.map((enrollment) => enrollment.courseId));

  return {
    courses,
    continueHref: continueLesson?.href ?? null,
    continueLesson,
  };
}

export async function buildStudentCourseCards(
  studentId: string,
  enrollments: Awaited<ReturnType<typeof repository.listStudentCourseEnrollments>>,
) {
  const courseIds = enrollments.map((enrollment) => enrollment.courseId);
  const [totalsByCourse, completedByCourse] = await Promise.all([
    repository.countActiveLessonsForCourses(courseIds),
    repository.countCompletedLessonsForCourses(studentId, courseIds),
  ]);

  const courses = enrollments.map((enrollment): StudentCourseCard => {
    const totalLessons = totalsByCourse.get(enrollment.courseId) ?? 0;
    const completedLessons = completedByCourse.get(enrollment.courseId) ?? 0;

    return {
      id: enrollment.course.id,
      title: enrollment.course.title,
      description: enrollment.course.description,
      coverImageUrl: enrollment.course.coverImageUrl,
      enrollmentStatus: getCourseAccessStatus(enrollment),
      expiresAt: enrollment.expiresAt,
      progress: calculateCourseProgress(completedLessons, totalLessons),
    };
  });

  return courses;
}

export async function getStudentSubCourses(courseId: string, parentId: string | null) {
  const studentId = await requireStudentProfileId();
  const [children, parent] = await Promise.all([
    repository.listChildCourseEnrollments(studentId, courseId),
    parentId ? repository.findCourseSummary(parentId) : null,
  ]);

  return { parent, subCourses: await buildStudentCourseCards(studentId, children) };
}

export async function getStudentCourse(courseId: string) {
  const studentId = await requireStudentProfileId();
  const enrollment = await repository.findEnrollmentForCourse(studentId, courseId);

  if (!enrollment) {
    redirect("/app/forbidden");
  }

  const accessStatus = getCourseAccessStatus(enrollment);

  if (accessStatus !== "AVAILABLE") {
    return {
      status: accessStatus,
      course: enrollment.course,
      modules: [],
      completedLessonIds: new Set<string>(),
      progress: calculateCourseProgress(0, 0),
      continueLesson: null,
    };
  }

  const course = await getCachedCourseContent(courseId);

  if (!course) {
    return {
      status: "INACTIVE" as const,
      course: enrollment.course,
      modules: [],
      completedLessonIds: new Set<string>(),
      progress: calculateCourseProgress(0, 0),
      continueLesson: null,
    };
  }

  const [totalLessons, completedLessons, completedLessonIds, recentProgress] = await Promise.all([
    repository.countActiveLessonsByCourse(courseId),
    repository.countCompletedLessonsByCourse(studentId, courseId),
    repository.getCompletedLessonIds(studentId, courseId),
    repository.findMostRecentLessonProgressForCourse(studentId, courseId),
  ]);
  const continueLesson = recentProgress
    ? buildContinueLessonCardFromRecentProgress(recentProgress, course.modules, completedLessonIds)
    : buildContinueLessonCardFromCourseModules(course.modules, completedLessonIds, courseId, course.title);

  return {
    status: "AVAILABLE" as const,
    course,
    modules: course.modules,
    completedLessonIds,
    progress: calculateCourseProgress(completedLessons, totalLessons),
    continueHref: continueLesson?.href ?? buildContinueHrefFromCourseModules(course.modules, completedLessonIds, courseId),
    continueLesson,
  };
}

export async function getStudentLesson(courseId: string, lessonId: string) {
  const studentId = await requireStudentProfileId();
  const enrollment = await repository.findEnrollmentForCourse(studentId, courseId);

  if (!enrollment) {
    redirect("/app/forbidden");
  }

  const accessStatus = getCourseAccessStatus(enrollment);

  if (accessStatus !== "AVAILABLE") {
    return {
      status: accessStatus,
      course: enrollment.course,
      lesson: null,
      videoEmbed: null,
      isCompleted: false,
      navigation: null,
      progress: calculateCourseProgress(0, 0),
    };
  }

  const [lesson, progress, totalLessons, completedLessons, note, courseContent, completedLessonIds, materials] =
    await Promise.all([
      repository.getActiveLessonForStudent(courseId, lessonId),
      repository.findLessonProgress(studentId, lessonId),
      repository.countActiveLessonsByCourse(courseId),
      repository.countCompletedLessonsByCourse(studentId, courseId),
      repository.findLessonNote(studentId, lessonId),
      getCachedCourseContent(courseId),
      repository.getCompletedLessonIds(studentId, courseId),
      repository.listActiveLessonMaterials(lessonId),
    ]);

  if (!lesson) {
    notFound();
  }

  if (!courseContent) {
    notFound();
  }

  // Registra "última aula vista" para o bloco de continuar, fora do caminho
  // crítico do render e no máximo uma vez por minuto para não escrever no banco
  // a cada navegação.
  const lastTouchedAt = progress?.updatedAt?.getTime() ?? 0;
  if (Date.now() - lastTouchedAt > 60_000) {
    void Promise.resolve(repository.touchLessonProgress(studentId, lessonId)).catch(() => {});
  }

  return {
    status: "AVAILABLE" as const,
    course: enrollment.course,
    lesson: {
      ...lesson,
      materials,
    },
    videoEmbed: getLessonVideoEmbed(lesson.youtubeUrl, lesson.youtubeVideoId),
    isCompleted: progress?.status === "COMPLETED",
    positionSeconds: progress?.positionSeconds ?? 0,
    note,
    navigation: buildLessonNavigation(courseContent.modules, lessonId, completedLessonIds),
    progress: calculateCourseProgress(completedLessons, totalLessons),
  };
}

export async function getContinueLearningTarget() {
  const studentId = await requireStudentProfileId();
  const enrollments = await repository.listStudentCourseEnrollments(studentId);
  const card = await resolveContinueLessonCard(studentId, enrollments.map((enrollment) => enrollment.courseId));
  return card?.href ?? "/app?status=no-continue-lesson";
}

export async function completeLesson(input: CompleteLessonInput) {
  return toggleLessonCompletion(input, true);
}

export async function toggleLessonCompletion(input: CompleteLessonInput, isCompleted: boolean) {
  const studentId = await requireStudentProfileId();
  const enrollment = await repository.findEnrollmentForCourse(studentId, input.courseId);

  if (!enrollment || getCourseAccessStatus(enrollment) !== "AVAILABLE") {
    redirect("/app/forbidden");
  }

  const lesson = await repository.getActiveLessonForStudent(input.courseId, input.lessonId);

  if (!lesson) {
    notFound();
  }

  return repository.toggleLessonCompleted(studentId, input.lessonId, isCompleted);
}

export async function saveLessonNote(input: LessonNoteInput) {
  const studentId = await requireStudentProfileId();
  const enrollment = await repository.findEnrollmentForCourse(studentId, input.courseId);

  if (!enrollment || getCourseAccessStatus(enrollment) !== "AVAILABLE") {
    redirect("/app/forbidden");
  }

  const lesson = await repository.getActiveLessonForStudent(input.courseId, input.lessonId);

  if (!lesson) {
    notFound();
  }

  return repository.upsertLessonNote(studentId, input.lessonId, input.content);
}

export async function getStudentNotebook(input: NotebookQueryInput) {
  const studentId = await requireStudentProfileId();
  const courseOptions = await repository.listNotebookCourseOptions(studentId);
  // Sem curso escolhido, mostra as anotacoes de todos os cursos liberados.
  const selectedCourseId = input.courseId ?? null;

  if (selectedCourseId) {
    const enrollment = await repository.findEnrollmentForCourse(studentId, selectedCourseId);

    if (!enrollment || getCourseAccessStatus(enrollment) !== "AVAILABLE") {
      redirect("/app/forbidden");
    }
  }

  const courseIds = selectedCourseId ? [selectedCourseId] : courseOptions.map((option) => option.course.id);
  const rows = courseIds.length > 0 ? await repository.listNotebookNotes(studentId, courseIds) : [];
  const notes = rows.filter((note) => matchesNotebookQuery(note, input.query));

  return {
    courseOptions: courseOptions.map((option) => option.course),
    selectedCourseId,
    courses: groupNotesByCourse(notes),
    query: input.query,
  };
}

export async function getOwnStudentProfile() {
  const studentId = await requireStudentProfileId();
  return repository.getStudentProfile(studentId);
}

export async function updateOwnStudentProfile(input: StudentProfileInput) {
  const studentId = await requireStudentProfileId();
  return repository.updateStudentProfile(studentId, input);
}

export async function requireStudentProfileId() {
  const agentStudentId = getAgentStudentId();

  if (agentStudentId) return agentStudentId;

  const user = await requireAnyRole(["STUDENT"]);

  if (!user.studentProfileId) {
    redirect("/app/forbidden");
  }

  return user.studentProfileId;
}

export function getCourseAccessStatus(enrollment: {
  status: string;
  expiresAt: Date | null;
  startsAt: Date;
  course: { status: string };
}): CourseAccessStatus {
  const now = new Date();

  if (enrollment.status === "CANCELED") {
    return "CANCELED";
  }

  if (enrollment.course.status !== "ACTIVE" || enrollment.status !== "ACTIVE" || enrollment.startsAt > now) {
    return "INACTIVE";
  }

  if (enrollment.expiresAt && enrollment.expiresAt <= now) {
    return "EXPIRED";
  }

  return "AVAILABLE";
}

type CourseModuleRow = NonNullable<
  Awaited<ReturnType<typeof repository.getCourseWithActiveContent>>
>["modules"];

function buildLessonNavigation(
  modules: CourseModuleRow,
  lessonId: string,
  completedLessonIds: Set<string>,
) {
  const lessons = modules.flatMap((module) =>
    module.lessons.map((lesson) => ({
      ...lesson,
      moduleId: module.id,
      moduleTitle: module.title,
      completed: completedLessonIds.has(lesson.id),
    })),
  );
  const currentIndex = lessons.findIndex((lesson) => lesson.id === lessonId);

  return {
    modules,
    completedLessonIds,
    previousLesson: currentIndex > 0 ? lessons[currentIndex - 1] : null,
    nextLesson: currentIndex >= 0 && currentIndex < lessons.length - 1 ? lessons[currentIndex + 1] : null,
  };
}

function buildContinueHrefFromCourseModules(
  modules: CourseModuleRow,
  completedLessonIds: Set<string>,
  courseId: string,
) {
  const lessons = modules.flatMap((module) => module.lessons);
  if (lessons.length === 0) {
    return null;
  }

  const firstNotCompleted = lessons.find((lesson) => !completedLessonIds.has(lesson.id));
  const targetLesson = firstNotCompleted ?? lessons[lessons.length - 1];

  return `/app/courses/${courseId}/lessons/${targetLesson.id}`;
}

async function resolveContinueLessonCard(
  studentId: string,
  courseIds: string[],
): Promise<ContinueLessonCard> {
  const recentProgress = await repository.findMostRecentLessonProgress(studentId);

  if (recentProgress) {
    const recentCourseId = recentProgress.lesson.module.course.id;
    const [recentCourse, recentCompletedLessonIds] = await Promise.all([
      getCachedCourseContent(recentCourseId),
      repository.getCompletedLessonIds(studentId, recentCourseId),
    ]);

    return buildContinueLessonCardFromRecentProgress(
      recentProgress,
      recentCourse?.modules ?? [],
      recentCompletedLessonIds,
    );
  }

  for (const courseId of courseIds) {
    const enrollment = await repository.findEnrollmentForCourse(studentId, courseId);
    if (!enrollment || getCourseAccessStatus(enrollment) !== "AVAILABLE") {
      continue;
    }

    const [course, completedLessonIds] = await Promise.all([
      getCachedCourseContent(courseId),
      repository.getCompletedLessonIds(studentId, courseId),
    ]);

    if (!course) {
      continue;
    }

    const card = buildContinueLessonCardFromCourseModules(
      course.modules,
      completedLessonIds,
      courseId,
      course.title,
    );
    if (card) {
      return card;
    }
  }

  return null;
}

function findNextLessonToWatch(
  modules: CourseModuleRow,
  completedLessonIds: Set<string>,
  courseId: string,
  fromLessonId: string,
): { href: string; title: string } | null {
  const lessons = modules.flatMap((module) => module.lessons);
  const fromIndex = lessons.findIndex((lesson) => lesson.id === fromLessonId);

  if (fromIndex < 0) {
    return null;
  }

  const nextPending = lessons.slice(fromIndex).find((lesson) => !completedLessonIds.has(lesson.id));

  // Sem bloco de "proxima" quando a propria aula do bloco ja e a proxima
  // pendente (os dois botoes apontariam para o mesmo lugar) ou quando nao
  // sobra nenhuma aula pendente a partir dali.
  if (!nextPending || nextPending.id === fromLessonId) {
    return null;
  }

  return {
    href: `/app/courses/${courseId}/lessons/${nextPending.id}`,
    title: nextPending.title,
  };
}

function buildContinueLessonCardFromRecentProgress(
  recentProgress: NonNullable<Awaited<ReturnType<typeof repository.findMostRecentLessonProgress>>>,
  modules: CourseModuleRow,
  completedLessonIds: Set<string>,
): ContinueLessonCard {
  const courseId = recentProgress.lesson.module.course.id;
  const href = `/app/courses/${courseId}/lessons/${recentProgress.lesson.id}`;
  const nextLesson = findNextLessonToWatch(
    modules,
    completedLessonIds,
    courseId,
    recentProgress.lesson.id,
  );

  return {
    href,
    watchAgainHref: href,
    nextLessonHref: nextLesson?.href ?? null,
    nextLessonTitle: nextLesson?.title ?? null,
    courseTitle: recentProgress.lesson.module.course.title,
    moduleTitle: recentProgress.lesson.module.title,
    lessonTitle: recentProgress.lesson.title,
    lessonPosition: recentProgress.lesson.position,
    modulePosition: recentProgress.lesson.module.position,
    mode: recentProgress.status === "COMPLETED" ? "REVIEW_LAST" : "NEXT_LESSON",
  };
}

function buildContinueLessonCardFromCourseModules(
  modules: CourseModuleRow,
  completedLessonIds: Set<string>,
  courseId: string,
  courseTitle: string,
): ContinueLessonCard {
  const lessons = modules.flatMap((module) =>
    module.lessons.map((lesson) => ({
      lesson,
      module,
    })),
  );

  if (lessons.length === 0) {
    return null;
  }

  const nextItem = lessons.find((item) => !completedLessonIds.has(item.lesson.id));
  if (nextItem) {
    const href = `/app/courses/${courseId}/lessons/${nextItem.lesson.id}`;
    return {
      href,
      watchAgainHref: href,
      nextLessonHref: null,
      nextLessonTitle: null,
      courseTitle,
      moduleTitle: nextItem.module.title,
      lessonTitle: nextItem.lesson.title,
      lessonPosition: nextItem.lesson.position,
      modulePosition: nextItem.module.position,
      mode: "NEXT_LESSON",
    };
  }

  const lastItem = lessons[lessons.length - 1];
  const lastHref = `/app/courses/${courseId}/lessons/${lastItem.lesson.id}`;
  return {
    href: lastHref,
    watchAgainHref: lastHref,
    nextLessonHref: null,
    nextLessonTitle: null,
    courseTitle,
    moduleTitle: lastItem.module.title,
    lessonTitle: lastItem.lesson.title,
    lessonPosition: lastItem.lesson.position,
    modulePosition: lastItem.module.position,
    mode: "REVIEW_LAST",
  };
}

type NotebookNoteRow = Awaited<ReturnType<typeof repository.listNotebookNotes>>[number];

// Busca no servico (nao no SQL) para ignorar acentos e maiusculas, e achar tambem pelo titulo da aula.
function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function matchesNotebookQuery(note: NotebookNoteRow, query: string) {
  const needle = normalizeSearch(query);

  return !needle || normalizeSearch(`${note.content} ${note.lesson.title}`).includes(needle);
}

function groupNotesByCourse(notes: NotebookNoteRow[]) {
  const byCourse = new Map<string, { courseId: string; courseTitle: string; notes: NotebookNoteRow[] }>();

  for (const note of notes) {
    const course = note.lesson.module.course;
    const entry = byCourse.get(course.id) ?? { courseId: course.id, courseTitle: course.title, notes: [] };

    entry.notes.push(note);
    byCourse.set(course.id, entry);
  }

  return Array.from(byCourse.values())
    .sort((a, b) => a.courseTitle.localeCompare(b.courseTitle, "pt-BR"))
    .map((entry) => ({
      courseId: entry.courseId,
      courseTitle: entry.courseTitle,
      groups: groupNotesByModule(entry.notes),
    }));
}

function groupNotesByModule(notes: NotebookNoteRow[]) {
  const groups = new Map<
    string,
    {
      moduleId: string;
      moduleTitle: string;
      modulePosition: number;
      notes: Array<{
        id: string;
        lessonId: string;
        lessonTitle: string;
        lessonPosition: number;
        content: string;
        updatedAt: Date;
      }>;
    }
  >();

  for (const note of notes) {
    const lessonModule = note.lesson.module;
    const existing = groups.get(lessonModule.id);
    const group = existing ?? {
      moduleId: lessonModule.id,
      moduleTitle: lessonModule.title,
      modulePosition: lessonModule.position,
      notes: [],
    };

    group.notes.push({
      id: note.id,
      lessonId: note.lesson.id,
      lessonTitle: note.lesson.title,
      lessonPosition: note.lesson.position,
      content: note.content,
      updatedAt: note.updatedAt,
    });
    groups.set(lessonModule.id, group);
  }

  return Array.from(groups.values()).sort((a, b) => a.modulePosition - b.modulePosition);
}
