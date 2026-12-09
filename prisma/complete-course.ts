// Completa um curso ja cadastrado com aulas/modulos/materiais do Drive que faltam, sem tocar no que ja existe (progresso preservado).
// Uso: IMPORT_LIB=1 node --env-file=.env node_modules/tsx/dist/cli.mjs prisma/complete-course.ts <all.json> "<trecho da pasta>" "<slug>" [--run]
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

import { build } from "./import-new-courses";

type Node = { path: string[]; name: string; id: string };

async function main() {
  const [file, needle, slug] = process.argv.slice(2);
  const apply = process.argv.includes("--run");
  const all = JSON.parse(readFileSync(file, "utf8")) as Record<string, Node[]>;
  const folder = Object.keys(all).find((k) => k.normalize("NFC").includes(needle));
  if (!folder) throw new Error("pasta nao encontrada");
  const { modules } = build(all[folder]);
  const prisma = new PrismaClient();
  const course = await prisma.course.findUniqueOrThrow({ where: { slug }, select: { id: true } });
  const existing = await prisma.module.findMany({
    where: { courseId: course.id },
    select: { id: true, title: true, lessons: { select: { id: true, youtubeUrl: true, materials: { select: { url: true } } } } },
  });
  const byTitle = new Map(existing.map((m) => [m.title, m]));
  const lessonByUrl = new Map(existing.flatMap((m) => m.lessons.map((l) => [l.youtubeUrl, l] as const)));
  const addLessons = modules.flatMap((m) => m.lessons).filter((l) => !lessonByUrl.has(l.url)).length;
  console.log(`${apply ? "OK " : "DRY"} modulos desejados ${modules.length} (existentes ${existing.length}); aulas a criar ${addLessons}`);
  if (!apply) return prisma.$disconnect();

  // So renumera aulas dos modulos que ganham aula nova (cursos grandes estouram o tempo da transacao).
  const touched = new Set(modules.filter((m) => m.lessons.some((l) => !lessonByUrl.has(l.url))).map((m) => m.title));

  // Sem transacao interativa: cursos grandes passam do limite; os passos sao idempotentes (reexecutar completa).
  {
    const tx = prisma;
    {
      // libera as posicoes (unique) antes de renumerar
      for (const [i, m] of existing.entries()) {
        await tx.module.update({ where: { id: m.id }, data: { position: 10_000 + i } });
        if (touched.has(m.title)) for (const [j, l] of m.lessons.entries()) await tx.lesson.update({ where: { id: l.id }, data: { position: 10_000 + j } });
      }

      for (const [mi, m] of modules.entries()) {
        let mod = byTitle.get(m.title);
        if (mod) await tx.module.update({ where: { id: mod.id }, data: { position: mi + 1 } });
        else {
          const created = await tx.module.create({ data: { courseId: course.id, title: m.title, position: mi + 1, status: "ACTIVE" }, select: { id: true } });
          mod = { id: created.id, title: m.title, lessons: [] };
        }

        if (!touched.has(m.title)) continue;

        for (const [li, l] of m.lessons.entries()) {
          const have = lessonByUrl.get(l.url);

          if (have) {
            await tx.lesson.update({ where: { id: have.id }, data: { moduleId: mod.id, position: li + 1 } });
            const urls = new Set(have.materials.map((x) => x.url));
            for (const [pi, p] of l.pdfs.filter((p) => !urls.has(p.url)).entries()) {
              await tx.lessonMaterial.create({ data: { lessonId: have.id, type: p.type ?? "PDF", title: p.title, url: p.url, position: 100 + pi } });
            }
          } else {
            await tx.lesson.create({
              data: {
                moduleId: mod.id, title: l.title, position: li + 1, status: "ACTIVE", youtubeUrl: l.url,
                materials: { create: l.pdfs.map((p, pi) => ({ type: p.type ?? ("PDF" as const), title: p.title, url: p.url, position: pi + 1 })) },
              },
            });
          }
        }
      }
    }
  }
  await prisma.$disconnect();
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
