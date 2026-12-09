// Cadastra o curso-pai ChessFlix e cada subcurso (pasta de 1o nivel) com modulos e aulas .mp4 do Drive. Idempotente (pula slug existente).
// Uso: IMPORT_LIB=1 node --env-file=.env node_modules/tsx/dist/cli.mjs prisma/import-chessflix.ts <all.json> [--run]
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

import { build } from "./import-new-courses";

type Node = { path: string[]; name: string; id: string };

const nfc = (s: string) => s.normalize("NFC");
const norm = (s: string) => nfc(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const slugify = (s: string) => norm(s).replace(/ /g, "-");
const isFinalMp4 = (n: Node) => /\.mp4$/i.test(n.name) && !n.name.includes("em_verificacao") && !n.path.some((p) => p.startsWith(".") || p.startsWith("_"));

async function main() {
  const all = JSON.parse(readFileSync(process.argv[2], "utf8")) as Record<string, Node[]>;
  const apply = process.argv.includes("--run");
  const files = all[Object.keys(all).find((k) => k.startsWith("ChessFlix"))!].filter(isFinalMp4);
  const subs = new Map<string, Node[]>();

  for (const f of files) {
    const sub = nfc(f.path[0] ?? "");
    if (!sub) continue; // mp4 solto na raiz do ChessFlix nao pertence a nenhum curso
    subs.set(sub, [...(subs.get(sub) ?? []), { ...f, path: f.path.slice(1) }]);
  }

  const prisma = new PrismaClient();
  const producer = await prisma.user.findFirstOrThrow({ where: { email: "douglaslundy@gmail.com", role: "PRODUCER", status: "ACTIVE" } });
  const student = await prisma.studentProfile.findFirstOrThrow({ where: { user: { email: "douglaslundy100@gmail.com" } } });
  const startsAt = new Date();
  const expiresAt = new Date(startsAt);
  expiresAt.setMonth(expiresAt.getMonth() + 12);
  const enroll = (courseId: string) => prisma.enrollment.upsert({
    where: { studentId_courseId: { studentId: student.id, courseId } },
    create: { studentId: student.id, courseId, startsAt, expiresAt, status: "ACTIVE" },
    update: {},
  });

  const parentSlug = "chessflix";
  let parent = await prisma.course.findUnique({ where: { slug: parentSlug }, select: { id: true } });

  if (!parent && apply) {
    parent = await prisma.course.create({
      data: { title: "ChessFlix", slug: parentSlug, status: "ACTIVE", organizationId: producer.organizationId, producerId: producer.id, description: "Plataforma de cursos de xadrez: aberturas, defesas, estrategia, tatica, finais e treinamento." },
      select: { id: true },
    });
  }

  if (apply && parent) await enroll(parent.id);
  let created = 0, skipped = 0, lessonsTotal = 0;

  for (const [sub, nodes] of [...subs].sort((a, b) => a[0].localeCompare(b[0], "pt"))) {
    const slug = `chessflix-${slugify(sub)}`.slice(0, 200);
    const { modules } = build(nodes);
    const lessons = modules.flatMap((m) => m.lessons).filter((l) => !l.isPdf);

    if (lessons.length === 0) continue;

    if (await prisma.course.findUnique({ where: { slug } })) { skipped++; console.log(`SKIP ${sub}`); continue; }

    console.log(`${apply ? "OK " : "DRY"} ${sub}: ${modules.length} mod, ${lessons.length} aulas`);
    created++;
    lessonsTotal += lessons.length;
    if (!apply || !parent) continue;

    const parentId = parent.id;
    await prisma.$transaction(
      async (tx) => {
        const c = await tx.course.create({ data: { title: sub.slice(0, 180), slug, parentId, status: "ACTIVE", organizationId: producer.organizationId, producerId: producer.id }, select: { id: true } });

        for (const [mi, m] of modules.entries()) {
          const ls = m.lessons.filter((l) => !l.isPdf);
          if (ls.length === 0) continue;
          const mod = await tx.module.create({ data: { courseId: c.id, title: m.title, position: mi + 1, status: "ACTIVE" }, select: { id: true } });
          await tx.lesson.createMany({ data: ls.map((l, li) => ({ moduleId: mod.id, title: l.title, position: li + 1, status: "ACTIVE" as const, youtubeUrl: l.url })) });
        }

        await tx.enrollment.create({ data: { studentId: student.id, courseId: c.id, startsAt, expiresAt, status: "ACTIVE" } });
      },
      { timeout: 120_000 },
    );
  }

  console.log(`${apply ? "FEITO" : "SIMULACAO"}: ${created} subcursos novos (${lessonsTotal} aulas), ${skipped} ja existiam`);
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
