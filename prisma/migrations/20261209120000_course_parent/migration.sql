-- Curso dentro de curso (ex.: ChessFlix > Sistema London > modulos > aulas). Nulo = curso de topo.
ALTER TABLE "courses" ADD COLUMN "parent_id" UUID;
ALTER TABLE "courses" ADD CONSTRAINT "courses_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "courses_parent_id_idx" ON "courses"("parent_id");
