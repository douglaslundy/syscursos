// Troca o link das aulas cadastradas com arquivo .ts (ou outro video nao-mp4) pelo .mp4 final de mesmo nome/pasta no Drive.
// Preserva a aula (progresso, notas, transcricao). Ignora mp4 ainda "em_verificacao". Registra o link antigo na saida.
// Uso: node --env-file=.env node_modules/tsx/dist/cli.mjs prisma/swap-ts-to-mp4.ts <all.json> [--run]
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

type Node = { path: string[]; name: string; id: string };

const nfc = (s: string) => s.normalize("NFC");
const stem = (n: string) => nfc(n).replace(/\.[^.]{1,5}$/, "");
const key = (folder: string, n: Node) => [folder, ...n.path, stem(n.name)].map(nfc).join("/").toLowerCase();

(async () => {
  const all = JSON.parse(readFileSync(process.argv[2], "utf8")) as Record<string, Node[]>;
  const apply = process.argv.includes("--run");
  const byId = new Map<string, { folder: string; node: Node }>();
  const mp4 = new Map<string, Node>();

  for (const [folder, nodes] of Object.entries(all)) {
    for (const n of nodes) {
      byId.set(n.id, { folder, node: n });
      if (/\.mp4$/i.test(n.name) && !n.name.includes("em_verificacao")) mp4.set(key(folder, n), n);
    }
  }

  const prisma = new PrismaClient();
  const lessons = await prisma.lesson.findMany({ where: { youtubeUrl: { contains: "drive.google.com/file/d/" } }, select: { id: true, youtubeUrl: true, module: { select: { course: { select: { title: true } } } } } });
  const perCourse = new Map<string, { swap: number; pending: number }>();
  let swapped = 0;

  for (const l of lessons) {
    const hit = byId.get(l.youtubeUrl?.match(/\/d\/([^/]+)/)?.[1] ?? "");

    if (!hit || /\.mp4$/i.test(hit.node.name) || !/\.(ts|mkv|mov|avi|webm|m4v)$/i.test(hit.node.name)) continue;

    const title = l.module.course.title;
    const stat = perCourse.get(title) ?? { swap: 0, pending: 0 };
    perCourse.set(title, stat);
    const target = mp4.get(key(hit.folder, hit.node));

    if (!target) { stat.pending++; continue; }

    stat.swap++;
    swapped++;
    console.log(`  ${l.youtubeUrl} -> ${target.id}`);
    if (apply) await prisma.lesson.update({ where: { id: l.id }, data: { youtubeUrl: `https://drive.google.com/file/d/${target.id}/view` } });
  }

  for (const [t, s] of perCourse) console.log(`${t}: trocar ${s.swap}, sem mp4 final ${s.pending}`);
  console.log(`${apply ? "FEITO" : "SIMULACAO"}: ${swapped} aulas trocadas para mp4`);
  await prisma.$disconnect();
})();
