-- Codigo de acesso da skill de estudos na Alexa. Um por aluno; so o HMAC do codigo fica gravado.
CREATE TABLE "alexa_access" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "student_id" UUID NOT NULL,
    "code_hash" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "alexa_access_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "alexa_access_student_id_key" ON "alexa_access"("student_id");
CREATE UNIQUE INDEX "alexa_access_code_hash_key" ON "alexa_access"("code_hash");
ALTER TABLE "alexa_access" ADD CONSTRAINT "alexa_access_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- Sem politicas: so o servidor (Prisma) acessa; a API publica do Supabase nao le a tabela.
ALTER TABLE "alexa_access" ENABLE ROW LEVEL SECURITY;
