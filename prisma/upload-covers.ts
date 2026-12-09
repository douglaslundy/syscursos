// Sobe capas baixadas (<dir>/<slug>.img) para o bucket de capas e grava Course.coverImageUrl (so se vazio).
// Uso: node --env-file=.env node_modules/tsx/dist/cli.mjs prisma/upload-covers.ts <dir>
import { readdirSync, readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { createClient } from "@supabase/supabase-js";

const sniff = (b: Buffer) => b[0] === 0xff ? ["image/jpeg", "jpg"] : b[0] === 0x89 ? ["image/png", "png"] : b.subarray(8, 12).toString() === "WEBP" ? ["image/webp", "webp"] : b.subarray(0, 3).toString() === "GIF" ? ["image/gif", "gif"] : null;

(async () => {
  const dir = process.argv[2];
  const prisma = new PrismaClient();
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const bucket = process.env.SUPABASE_COURSE_COVER_BUCKET ?? "course-covers";
  let ok = 0;

  for (const f of readdirSync(dir).filter((x) => x.endsWith(".img"))) {
    const slug = f.replace(/\.img$/, "");
    const bytes = readFileSync(`${dir}/${f}`);
    const t = sniff(bytes);

    if (!t) { console.log("formato desconhecido", slug); continue; }

    const course = await prisma.course.findUnique({ where: { slug }, select: { id: true, coverImageUrl: true } });

    if (!course || course.coverImageUrl) continue;

    const path = `courses/${Date.now()}-${crypto.randomUUID()}.${t[1]}`;
    const up = await sb.storage.from(bucket).upload(path, bytes, { contentType: t[0], upsert: false });

    if (up.error) { console.log("erro upload", slug, up.error.message); continue; }

    await prisma.course.update({ where: { id: course.id }, data: { coverImageUrl: sb.storage.from(bucket).getPublicUrl(path).data.publicUrl } });
    ok++;
  }

  console.log(`capas gravadas: ${ok}`);
  await prisma.$disconnect();
})();
