// Preenche Lesson.transcript (so se vazio) a partir de <pasta do curso>/.transcriber-cache/<MD5 do caminho relativo em minusculas, com "\">.txt
// Uso: node --env-file=.env node_modules/tsx/dist/cli.mjs prisma/fill-transcripts-cache.ts <all.json> "<trecho da pasta>" "<slug>" [--run]
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const DRIVE_DIR = "G:/Meu Drive/CURSOS";

(async () => {
  const [file, needle, slug] = process.argv.slice(2);
  const apply = process.argv.includes("--run");
  const all = JSON.parse(readFileSync(file, "utf8")) as Record<string, Array<{ path: string[]; name: string; id: string }>>;
  const folder = Object.keys(all).find((k) => k.normalize("NFC").includes(needle));
  if (!folder) throw new Error("pasta nao encontrada");
  const byId = new Map(all[folder].map((n) => [n.id, n]));
  const prisma = new PrismaClient();
  const producer = await prisma.user.findFirstOrThrow({ where: { email: "douglaslundy@gmail.com", role: "PRODUCER", status: "ACTIVE" } });
  const lessons = await prisma.lesson.findMany({ where: { module: { course: { slug } } }, select: { id: true, title: true, transcript: true, youtubeUrl: true } });
  let filled = 0, noCache = 0, already = 0;

  for (const l of lessons) {
    const node = byId.get(l.youtubeUrl?.match(/\/d\/([^/]+)/)?.[1] ?? "");
    if (!node || !/\.(mp4|mkv|mov|avi|webm|m4v|ts)$/i.test(node.name)) continue;
    if (l.transcript) { already++; continue; }
    const key = createHash("md5").update([...node.path, node.name].join("\\").toLowerCase(), "utf8").digest("hex").toUpperCase();
    const f = path.join(DRIVE_DIR, folder, ".transcriber-cache", `${key}.txt`);
    const text = existsSync(f) ? readFileSync(f, "utf8").trim() : "";
    if (text.length < 50) { noCache++; continue; }
    filled++;
    if (apply) await prisma.lesson.update({ where: { id: l.id }, data: { transcript: text, transcriptAuthorId: producer.id } });
  }

  console.log(`${apply ? "OK " : "DRY"} preenchidas ${filled}, sem cache ${noCache}, ja tinham ${already}`);
  await prisma.$disconnect();
})();
