// Preenche Lesson.transcript (so se vazio) de TODAS as aulas do Drive a partir de <pasta do curso>/.transcriber-cache/<MD5>.txt.
// A chave e o MD5 do caminho relativo em minusculas com "\"; tenta a extensao real da aula e as variantes (.mp4/.ts/...), pois o cache pode ter sido gerado antes da conversao.
// Uso: node --env-file=.env node_modules/tsx/dist/cli.mjs prisma/fill-all-transcripts.ts <all.json> [--run]
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

type Node = { path: string[]; name: string; id: string };

const DRIVE_DIR = "G:/Meu Drive/CURSOS";
const EXTS = ["mp4", "ts", "mkv", "mov", "avi", "webm", "m4v"];

const md5 = (parts: string[]) => createHash("md5").update(parts.join("\\").toLowerCase(), "utf8").digest("hex").toUpperCase();

const listings = new Map<string, Set<string>>();

// Lista a pasta de cache uma vez (stat por arquivo no Drive e lento demais).
function cacheNames(folder: string) {
  if (!listings.has(folder)) {
    let names: string[] = [];
    try { names = readdirSync(path.join(DRIVE_DIR, folder, ".transcriber-cache")); } catch { /* sem cache */ }
    listings.set(folder, new Set(names));
  }

  return listings.get(folder)!;
}

function readCache(folder: string, node: Node) {
  const have = cacheNames(folder);
  const stem = node.name.replace(/\.[^.]{1,5}$/, "");
  const names = [node.name, ...EXTS.map((e) => `${stem}.${e}`)];

  for (const name of new Set(names)) {
    const file = `${md5([...node.path, name])}.txt`;

    if (have.has(file)) {
      const text = readFileSync(path.join(DRIVE_DIR, folder, ".transcriber-cache", file), "utf8").trim();
      if (text.length >= 50) return text;
    }
  }

  return "";
}

(async () => {
  const all = JSON.parse(readFileSync(process.argv[2], "utf8")) as Record<string, Node[]>;
  const apply = process.argv.includes("--run");
  const prisma = new PrismaClient();
  const producer = await prisma.user.findFirstOrThrow({ where: { email: "douglaslundy@gmail.com", role: "PRODUCER", status: "ACTIVE" } });
  const byId = new Map<string, { folder: string; node: Node }>();

  for (const [folder, nodes] of Object.entries(all)) for (const n of nodes) byId.set(n.id, { folder, node: n });

  const lessons = await prisma.lesson.findMany({ where: { OR: [{ transcript: null }, { transcript: "" }] }, select: { id: true, youtubeUrl: true, module: { select: { course: { select: { title: true } } } } } });
  const perCourse = new Map<string, { todo: number; filled: number }>();
  let filled = 0;

  for (const l of lessons) {
    const hit = byId.get(l.youtubeUrl?.match(/\/d\/([^/]+)/)?.[1] ?? "");

    if (!hit || !/\.(mp4|mkv|mov|avi|webm|m4v|ts)$/i.test(hit.node.name)) continue;

    const title = l.module.course.title;
    const stat = perCourse.get(title) ?? { todo: 0, filled: 0 };
    stat.todo++;
    perCourse.set(title, stat);

    const text = readCache(hit.folder, hit.node);

    if (!text) continue;

    stat.filled++;
    filled++;
    if (apply) await prisma.lesson.update({ where: { id: l.id }, data: { transcript: text, transcriptAuthorId: producer.id } });
  }

  for (const [title, s] of perCourse) console.log(`${s.filled}/${s.todo} ${title}`);
  console.log(`${apply ? "FEITO" : "SIMULACAO"}: ${filled} transcricoes preenchidas`);
  await prisma.$disconnect();
})();
