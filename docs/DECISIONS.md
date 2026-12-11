# Decisoes Tecnicas

Registre aqui toda decisao tecnica relevante tomada durante o desenvolvimento.

## Formato obrigatorio

```md
## AAAA-MM-DD - Titulo da decisao

Decisao:

Motivo:

Alternativas consideradas:

Impacto:

Arquivos afetados:
```

## 2026-06-19 - Restore da VPS por schema e role

Decisao:

Gerar o backup logico do banco de origem e restaurar a VPS Supabase em tres etapas separadas, por schema:

- `public` com a role `postgres`;
- `auth` com a role `supabase_auth_admin`;
- `storage` com a role `supabase_storage_admin`.

Motivo:

A tentativa de restore unico falhou por restricoes de permissao e de ordem entre tabelas do schema `auth`. Separar o restore por schema e por role permitiu respeitar as permissoes do Supabase self-hosted sem desabilitar protecoes de banco que nao estavam acessiveis para os papes usados.

Alternativas consideradas:

1. Restaurar tudo como `postgres` e ignorar as restricoes de permissao.
2. Alterar a configuracao do banco para liberar `session_replication_role`.
3. Restaurar apenas `public` e deixar `auth`/`storage` fora do backup.

Impacto:

- O schema aplicacional `public` foi restaurado com sucesso.
- O schema `auth` foi restaurado com ordem manual para respeitar dependencias entre `users`, `identities`, `sessions` e `refresh_tokens`.
- O schema `storage` foi restaurado com os buckets e objetos metadados.
- A abordagem ficou reexecutavel e alinhada com o modelo de permissao do Supabase self-hosted.

Arquivos afetados:

- `backups/syscursos-full-backup-2026-06-19T20-49-54.547Z.sql`
- `backups/syscursos-public-restore-2026-06-19.sql`
- `backups/syscursos-auth-restore-2026-06-19.ordered.sql`
- `backups/syscursos-auth-restore-2026-06-19.nosrl.sql`
- `backups/syscursos-storage-restore-2026-06-19.nosrl.sql`
- `.codex/context/CURRENT_STATE.md`
- `docs/TODO.md`
- `docs/REVIEW.md`
- `docs/DECISIONS.md`

## 2026-06-20 - Conexao local do SysCursos com o Supavisor da VPS

Decisao:

Configurar o ambiente local do SysCursos para consumir o banco da VPS `supabase-syscursos` via Supavisor usando `DATABASE_URL` e `DIRECT_URL` com `options=reference=your-tenant-id`, mantendo `sslmode=disable` porque o listener do pooler nao oferece TLS nesse host.

Motivo:

O acesso direto ao IP em `55432` falhou sem tenant identifier. A documentacao oficial do Supavisor mostra que o `external_id` pode ser fornecido pelos `options` da string de conexao. A validacao com Prisma confirmou que essa forma resolve o tenant e que o schema do banco esta sincronizado.

Alternativas consideradas:

1. Usar SNI/TLS com o hostname publico.
2. Criar um tunel SSH local permanente.
3. Alterar a stack da VPS para expor outro listener apenas para o app.

Impacto:

- O projeto local passou a apontar para a VPS correta do SysCursos.
- Prisma consegue consultar o banco sem erro de tenant.
- O banco validado contem `11` cursos, `71` modulos e `555` aulas.

Arquivos afetados:

- `.env`
- `docs/DECISIONS.md`
- `docs/REVIEW.md`
- `docs/TODO.md`
- `.codex/context/CURRENT_STATE.md`

## 2026-05-04 - Validacao da stack oficial

Decisao:

Manter a stack oficial definida em `docs/PROJECT_CONTEXT.md`: Next.js App Router, TypeScript strict, Tailwind CSS, shadcn/ui, React Hook Form, Zod, Server Actions, Route Handlers quando necessario, Supabase Auth, Prisma ORM, Supabase Postgres, Vitest, React Testing Library e Playwright.

Motivo:

A stack atende aos requisitos de SaaS com areas segregadas, autenticacao, autorizacao por perfil, RLS, CRUD administrativo, area do aluno, anotacoes privadas, progresso e bloqueio por expiracao de matricula.

Alternativas consideradas:

React SPA tradicional, backend separado desde a primeira versao, MySQL, Drizzle ORM e autenticacao customizada.

Impacto:

O projeto seguira arquitetura full stack com forte validacao server-side, menor duplicacao operacional, uso de RLS como defesa em profundidade e produtividade alta com TypeScript.

Arquivos afetados:

- `docs/ARCHITECTURE.md`
- `docs/SECURITY.md`
- `docs/TODO.md`
- `docs/REVIEW.md`
- `docs/DECISIONS.md`

## 2026-05-04 - Arquitetura modular por dominio

Decisao:

Adotar arquitetura modular orientada a dominio, separando `app`, `components`, `features`, `server`, `lib`, `types`, `tests` e `prisma`.

Motivo:

O projeto exige separacao clara entre UI, regras de negocio, validacoes, autorizacao, persistencia e infraestrutura. Essa separacao reduz componentes monoliticos, duplicacao e acoplamento.

Alternativas consideradas:

Organizacao por tipo em poucas pastas globais e organizacao totalmente por feature sem camada server compartilhada.

Impacto:

Services centralizarao regras de negocio e autorizacao; repositories ficarao restritos a persistencia; UI recebera apenas dados ja autorizados; Server Actions serao pequenas e delegarao regras para services.

Arquivos afetados:

- `docs/ARCHITECTURE.md`
- `docs/TODO.md`

## 2026-05-04 - Modelo de seguranca em camadas

Decisao:

Aplicar seguranca em camadas com middleware, verificacoes server-side, RBAC, services de permissao, validacao Zod, constraints de banco e RLS.

Motivo:

O principal risco do produto e acesso horizontal entre alunos ou acesso a cursos expirados/inativos. Nenhuma camada isolada e suficiente para proteger todos os fluxos.

Alternativas consideradas:

Proteger apenas por middleware, proteger apenas por UI, ou depender apenas de RLS.

Impacto:

Cada operacao sensivel devera validar autenticacao, perfil, ownership, status de aluno, matricula ativa, expiracao, status de curso, modulo e aula. Testes de autorizacao serao obrigatorios antes de concluir fases criticas.

Arquivos afetados:

- `docs/SECURITY.md`
- `docs/TODO.md`
- `docs/REVIEW.md`

## 2026-05-04 - Setup inicial com Next.js 14

Decisao:

Criar o setup inicial com Next.js 14.2.35, React 18.3.1, App Router, TypeScript strict, Tailwind CSS 3, shadcn/ui configurado por `components.json`, ESLint, Prettier, Husky, lint-staged, Vitest, Testing Library e Playwright.

Motivo:

O ambiente local usa Node 18.17.1. Next.js 15 exige Node mais recente, enquanto Next.js 14.2.35 suporta `>=18.17.0`, compila corretamente neste workspace e preserva App Router, Server Components e Server Actions para as proximas fases.

Alternativas consideradas:

Usar Next.js 15 ou 16 e exigir upgrade imediato do Node; usar scaffold automatico `create-next-app`; adiar testes para fase posterior.

Impacto:

A Fase 2 fica funcional e validada no ambiente atual. O projeto permanece pronto para evoluir para autenticacao, banco e telas funcionais sem reestrutura inicial. Existe risco residual de auditoria em dependencias que o npm recomenda corrigir apenas com upgrade para Next.js 16, o que requer decisao futura de runtime.

Arquivos afetados:

- `package.json`
- `package-lock.json`
- `next.config.mjs`
- `tsconfig.json`
- `tailwind.config.ts`
- `postcss.config.mjs`
- `.eslintrc.json`
- `.prettierrc.json`
- `.prettierignore`
- `.gitignore`
- `.env.example`
- `components.json`
- `vitest.config.ts`
- `playwright.config.ts`
- `.husky/pre-commit`
- `src/app/globals.css`
- `src/app/layout.tsx`
- `src/app/page.tsx`
- `src/lib/utils.ts`
- `src/tests/setup.ts`
- `src/tests/unit/smoke.test.ts`
- `docs/TODO.md`
- `docs/REVIEW.md`
- `docs/DECISIONS.md`

## 2026-05-04 - Modelo relacional inicial com Prisma

Decisao:

Criar o schema inicial com as entidades `User`, `StudentProfile`, `Course`, `Module`, `Lesson`, `Enrollment`, `LessonNote` e `LessonProgress`, usando UUIDs, enums de status, timestamps, relacionamentos explicitos, indices e constraints de unicidade.

Motivo:

O dominio exige controle forte de aluno, curso, matricula, ordenacao de conteudo, anotacoes privadas e progresso individual. O modelo relacional normalizado facilita autorizacao server-side, RLS futura, integridade de dados e consultas administrativas.

Alternativas consideradas:

Modelo com uma tabela unica de usuarios sem `StudentProfile`; historico ilimitado de matriculas duplicadas por aluno e curso; progresso calculado apenas por eventos; anotacoes sem constraint unica.

Impacto:

Cada aluno possui no maximo uma matricula por curso na primeira versao, renovacoes devem atualizar a matricula existente, e cada aluno possui no maximo uma anotacao e um registro de progresso por aula. A Fase 4 devera adicionar policies RLS alinhadas a essas chaves.

Arquivos afetados:

- `prisma/schema.prisma`
- `prisma/migrations/20260504120000_initial_schema/migration.sql`
- `prisma/seed.ts`
- `src/lib/db/prisma.ts`
- `docs/DATABASE.md`
- `docs/TODO.md`
- `docs/REVIEW.md`
- `docs/DECISIONS.md`

## 2026-05-04 - Autenticacao Supabase com RBAC server-side

Decisao:

Implementar autenticacao com Supabase Auth via `@supabase/ssr`, manter RBAC no servidor com perfis `ADMIN` e `STUDENT`, proteger `/admin` e `/app` no middleware e repetir autorizacao critica com guards server-side.

Motivo:

Middleware melhora a experiencia e bloqueia acesso cedo, mas nao deve ser a unica barreira de seguranca. Guards server-side mantem a regra critica proxima da renderizacao protegida e reduzem risco de bypass por chamada direta.

Alternativas consideradas:

Confiar apenas no middleware; confiar apenas no frontend; usar autenticacao customizada; usar service role key nos fluxos de usuario.

Impacto:

Login e logout passam por Server Actions, inputs sao validados com Zod, usuarios internos precisam existir e estar ativos, e cada perfil e redirecionado para sua area. RLS foi criada como migration SQL, mas ainda depende de aplicacao em Supabase real.

Arquivos afetados:

- `middleware.ts`
- `src/lib/supabase/server.ts`
- `src/lib/supabase/middleware.ts`
- `src/server/actions/auth-actions.ts`
- `src/server/auth/session.ts`
- `src/server/auth/guards.ts`
- `src/server/auth/schemas.ts`
- `src/server/auth/types.ts`
- `src/server/permissions/rbac.ts`
- `src/app/(auth)/login/page.tsx`
- `src/app/admin/page.tsx`
- `src/app/app/page.tsx`
- `prisma/migrations/20260504130000_auth_rls_policies/migration.sql`
- `src/tests/unit/rbac.test.ts`
- `src/tests/unit/login-schema.test.ts`
- `docs/SECURITY.md`
- `docs/TODO.md`
- `docs/REVIEW.md`
- `docs/DECISIONS.md`

## 2026-05-04 - Modulo administrativo com Server Actions

Decisao:

Implementar o modulo administrativo com Server Components para leitura, Server Actions para mutacoes, validators Zod por entidade, services protegidos por `requireRole("ADMIN")` e repositories isolando o Prisma.

Motivo:

O modulo administrativo executa operacoes sensiveis e nao pode confiar no frontend. Separar UI, actions, services, repositories e validators mantem autorizacao critica no servidor, reduz duplicacao e deixa o dominio testavel.

Alternativas consideradas:

CRUD client-side com API Routes, queries Prisma diretamente nas paginas, componentes monoliticos por dominio e forms sem camada de service.

Impacto:

Todas as mutacoes administrativas passam por Server Actions e validacao Zod. Listagens usam paginacao simples por `page`, `pageSize` e `query`. A criacao de usuarios no Supabase Auth e definicao de senha inicial permanecem pendentes para uma etapa especifica de gerenciamento de identidade.

Arquivos afetados:

- `src/app/admin/**`
- `src/components/admin/**`
- `src/server/actions/admin-actions.ts`
- `src/server/services/admin-service.ts`
- `src/server/repositories/admin-repository.ts`
- `src/server/validators/admin.ts`
- `src/server/validators/pagination.ts`
- `src/tests/unit/admin-validators.test.ts`
- `docs/TODO.md`
- `docs/REVIEW.md`
- `docs/DECISIONS.md`

## 2026-05-04 - Area do aluno com autorizacao por matricula

Decisao:

Implementar a area do aluno com Server Components para leitura, Server Action para concluir aula, services protegidos por `requireRole("STUDENT")`, repositories filtrando matricula e conteudo ativo, e Route Handler `/app/forbidden` retornando HTTP 403 para acesso sem matricula.

Motivo:

O aluno so pode acessar conteudo vinculado a matricula ativa e nao expirada. Essa regra precisa ficar no servidor e nao pode depender de filtros visuais no frontend.

Alternativas consideradas:

Filtrar cursos apenas na UI; redirecionar acesso negado para dashboard sem status 403; calcular progresso no cliente; listar aulas inativas com bloqueio visual.

Impacto:

Dashboard e paginas do aluno exibem apenas dados autorizados. Cursos expirados ou inativos sao bloqueados com aviso. Curso sem matricula redireciona para endpoint 403. Progresso e calculado por aulas ativas concluidas.

Arquivos afetados:

- `src/app/app/**`
- `src/components/student/**`
- `src/server/actions/student-actions.ts`
- `src/server/repositories/student-repository.ts`
- `src/server/services/student-service.ts`
- `src/server/services/progress-service.ts`
- `src/server/services/youtube-service.ts`
- `src/server/validators/student.ts`
- `src/tests/unit/student-progress.test.ts`
- `src/tests/unit/youtube-service.test.ts`
- `src/tests/unit/student-validators.test.ts`
- `docs/TODO.md`
- `docs/REVIEW.md`
- `docs/DECISIONS.md`

## 2026-05-04 - Cadernos com texto plano sanitizado

Decisao:

Implementar anotacoes de aula e cadernos por curso com Server Actions para escrita, services validando perfil `STUDENT`, matricula ativa e aula ativa, repositories filtrando por `studentId`, e conteudo salvo como texto plano sanitizado.

Motivo:

As anotacoes sao privadas e fazem parte do risco principal de acesso horizontal. Salvar texto plano reduz superficie de XSS, simplifica renderizacao segura e evita introduzir editor rich text antes de haver necessidade real.

Alternativas consideradas:

Editor rich text com HTML sanitizado, API Route client-side, filtragem apenas no frontend e autosave sem debounce.

Impacto:

Cada aluno continua limitado a uma nota por aula pela constraint unica do banco. O autosave usa debounce para reduzir escritas, mas toda gravacao passa por Zod, sanitizacao, verificacao de matricula ativa e verificacao de aula ativa no servidor.

Arquivos afetados:

- `src/app/app/courses/[courseId]/lessons/[lessonId]/page.tsx`
- `src/app/app/notebooks/page.tsx`
- `src/components/student/lesson-note-editor.tsx`
- `src/components/student/student-shell.tsx`
- `src/server/actions/student-actions.ts`
- `src/server/repositories/student-repository.ts`
- `src/server/services/student-service.ts`
- `src/server/validators/student.ts`
- `src/tests/unit/student-validators.test.ts`
- `docs/TODO.md`
- `docs/REVIEW.md`
- `docs/DECISIONS.md`

## 2026-05-04 - UI da area do aluno com identidade proprietaria

Decisao:

Revisar a area do aluno com shell responsivo, sidebar desktop, bottom navigation mobile, cards de curso, skeletons, estados vazios e erro recuperavel, usando a logo proprietaria autorizada de `sysdoc.vercel.app`.

Motivo:

A etapa exige uma interface moderna de area de membros, original, responsiva e acessivel, sem copiar marca, textos ou assets de terceiros.

Alternativas consideradas:

Manter header simples, usar uma biblioteca de dashboard pronta, criar identidade visual inspirada em marketplace de cursos e carregar logo como `<img>` sem configuracao de imagem.

Impacto:

O aluno ganha navegacao persistente e clara em desktop e mobile. A logo remota foi configurada em `next.config.mjs` para uso com `next/image`. A paleta global foi ajustada para uma identidade propria com contraste adequado e sem dependencia de assets proibidos.

Arquivos afetados:

- `next.config.mjs`
- `src/app/globals.css`
- `src/app/app/**`
- `src/components/student/**`
- `docs/TODO.md`
- `docs/UI_UX.md`
- `docs/REVIEW.md`
- `docs/DECISIONS.md`

## 2026-05-04 - Autosave editavel nos cadernos

Decisao:

Reutilizar um componente unico de autosave para as anotacoes da aula e para as notas exibidas em `Meus Cadernos`, mantendo debounce de 900ms e botao de salvamento manual.

Motivo:

O caderno deve permitir edicao direta com autosave, sem criar uma rota paralela ou duplicar logica de persistencia. A Server Action existente ja valida Zod, sanitiza texto, verifica perfil `STUDENT`, matricula ativa e aula ativa.

Alternativas consideradas:

Manter o caderno somente leitura; criar uma API Route client-side separada; duplicar o editor da aula dentro da pagina de cadernos.

Impacto:

As notas do caderno passam a ser editaveis e salvas automaticamente pelo mesmo fluxo seguro das anotacoes da aula. O componente evita sobrescrever alteracoes mais recentes quando uma resposta de salvamento anterior retorna atrasada.

Arquivos afetados:

- `src/components/student/note-autosave-editor.tsx`
- `src/components/student/lesson-note-editor.tsx`
- `src/app/app/notebooks/page.tsx`
- `src/tests/unit/student-components.test.tsx`
- `docs/TODO.md`
- `docs/REVIEW.md`
- `docs/DECISIONS.md`

## 2026-05-04 - Build Vercel resiliente para Prisma

Decisao:

Adicionar `postinstall: prisma generate`, manter `build: prisma generate && next build`, criar `vercel.json` com build e install commands explicitos, sincronizar `package-lock.json` com Node `20.x`, aplicar override do `glob` usado pelo plugin ESLint do Next e manter somente um ignore de webpack especifico para o warning conhecido de `@supabase/realtime-js`.

Motivo:

O deploy da Vercel estava executando um commit antigo que ainda usava `next build` puro e falhava ao coletar dados de `/login` porque o Prisma Client nao era gerado durante o build. A documentacao oficial do Prisma recomenda `postinstall: prisma generate` em Vercel para evitar Prisma Client desatualizado quando ha cache de dependencias. A documentacao da Vercel tambem permite fixar o runtime por `engines.node`; o lockfile precisava refletir `20.x` para remover a inconsistencia. O warning de `@supabase/realtime-js` e originado por dependencia interna do `supabase-js`, nao por codigo da aplicacao, entao foi filtrado de forma restrita no webpack.

Alternativas consideradas:

Confiar apenas no script `build`, rodar migrations automaticamente no build da Vercel, commitar Prisma Client gerado e ignorar warnings de instalacao.

Impacto:

O Prisma Client passa a ser gerado no install e novamente antes do build, reduzindo risco de falha por cache ou build command. Migrations continuam fora do build para evitar alterar banco em deploy sem controle. O deploy deve ocorrer em Node 20 e usar os comandos versionados no repositorio.

Arquivos afetados:

- `package.json`
- `package-lock.json`
- `vercel.json`
- `next.config.mjs`
- `vitest.config.mts`
- `docs/DECISIONS.md`
- `docs/REVIEW.md`

## 2026-05-04 - Login resiliente a configuracao Supabase e falha de banco

Decisao:

Criar helper central para variaveis Supabase, aceitando `NEXT_PUBLIC_SUPABASE_ANON_KEY` ou `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, e tratar falhas de leitura do usuario interno durante login com redirecionamento controlado para `/login?error=server`.

Motivo:

Em producao, o login pode falhar por diferenca entre nomenclaturas das chaves atuais do Supabase ou por indisponibilidade/configuracao incorreta do banco no momento em que o Prisma busca o usuario interno. Sem tratamento, o Next.js exibe apenas `Application error` com digest, dificultando recuperacao do usuario e diagnostico.

Alternativas consideradas:

Exigir somente `NEXT_PUBLIC_SUPABASE_ANON_KEY`, expor a mensagem tecnica na UI, ou ignorar o erro de banco e permitir login sem usuario interno.

Impacto:

O sistema continua exigindo usuario interno ativo e autorizacao server-side, mas passa a falhar de forma controlada no login. O erro tecnico segue registrado no log do servidor, sem expor detalhes sensiveis ao usuario.

Arquivos afetados:

- `.env.example`
- `src/lib/supabase/env.ts`
- `src/lib/supabase/server.ts`
- `src/lib/supabase/middleware.ts`
- `src/server/actions/auth-actions.ts`
- `src/app/(auth)/login/page.tsx`
- `src/tests/unit/supabase-env.test.ts`
- `src/tests/integration/auth-actions.test.ts`

- `docs/TODO.md`
- `docs/REVIEW.md`
- `docs/DECISIONS.md`

## 2026-05-04 - Falhas de sessao protegidas contra tela de erro generica

Decisao:

Tratar excecoes de Supabase e Prisma em `getCurrentUser`, `requireRole` e `middleware`, retornando estado de erro controlado e redirecionando rotas protegidas para `/login?error=server`.

Motivo:

Em producao, uma falha de infraestrutura durante a resolucao da sessao ou do usuario interno pode ocorrer fora do fluxo de login, por exemplo apos o redirect para `/admin` ou `/app`. Sem tratamento, o Next.js exibe `Application error` com digest, sem orientar o usuario.

Alternativas consideradas:

Deixar a excecao subir para o error boundary, redirecionar sempre para `/login` sem distinguir erro tecnico, ou permitir acesso sem confirmar usuario interno.

Impacto:

O acesso continua bloqueado quando a autorizacao server-side nao pode ser confirmada. O usuario recebe uma mensagem segura no login, enquanto o erro tecnico fica registrado nos logs da Vercel.

Arquivos afetados:

- `middleware.ts`
- `src/server/auth/types.ts`
- `src/server/auth/session.ts`
- `src/server/auth/guards.ts`
- `src/server/actions/auth-actions.ts`
- `docs/TODO.md`
- `docs/REVIEW.md`
- `docs/DECISIONS.md`

## 2026-05-04 - CRUD administrativo com falhas controladas e provisionamento de aluno

Decisao:

Padronizar as Server Actions administrativas para capturar falhas de validacao, constraints e infraestrutura, redirecionando com status controlado. O cadastro de aluno passa a exigir senha inicial e provisionar o usuario no Supabase Auth com `SUPABASE_SERVICE_ROLE_KEY`; edicoes permitem troca opcional de senha.

Motivo:

Falhas em Server Actions, como constraint unica de curso ou indisponibilidade de banco/Auth, estavam subindo como excecao server-side e exibindo `Application error` com digest. Alem disso, alunos criados apenas na tabela interna nao conseguiam autenticar porque nao existia usuario correspondente no Supabase Auth.

Alternativas consideradas:

Manter CRUD apenas no Prisma e provisionar Auth por script separado; expor detalhes tecnicos na UI; capturar erros individualmente em cada pagina; permitir aluno sem usuario Auth ate etapa futura.

Impacto:

Todos os CRUDs administrativos passam a retornar feedback seguro em vez de erro generico. Alunos novos ja ficam aptos a acessar o sistema desde que o ambiente tenha `SUPABASE_SERVICE_ROLE_KEY` configurada. A autorizacao critica permanece no servidor e o frontend nao recebe secrets.

Arquivos afetados:

- `src/server/actions/admin-actions.ts`
- `src/server/repositories/admin-repository.ts`
- `src/server/validators/admin.ts`
- `src/lib/supabase/admin.ts`
- `src/components/admin/feedback.tsx`
- `src/app/admin/students/page.tsx`
- `src/tests/integration/admin-service.test.ts`
- `src/tests/unit/admin-validators.test.ts`
- `docs/TODO.md`
- `docs/REVIEW.md`
- `docs/DECISIONS.md`

## 2026-05-05 - Ajustes incrementais com economia de contexto

Decisao:

Tratar os novos ajustes de CRUD, aula, caderno e video como etapas pequenas, cada uma com analise de causa raiz, testes proporcionais e commit proprio. Para economizar tokens, cada retomada deve ler primeiro `docs/TODO.md`, `docs/DEVELOPMENT_MEMORY.md`, esta decisao e apenas os arquivos diretamente envolvidos na etapa em andamento.

Motivo:

Os problemas relatados cruzam UI administrativa, regras de matricula, navegacao da aula, caderno e normalizacao de video. Separar por fluxo reduz risco de regressao e facilita retomada apos reinicio ou limite de contexto.

Alternativas consideradas:

Resolver tudo em uma unica alteracao ampla; refatorar a area administrativa inteira antes de corrigir bugs; executar somente correcao visual sem revisar services e testes.

Impacto:

Cada etapa deve manter separacao entre UI, Server Actions, services, repositories e validators. CRUDs administrativos devem listar registros em modo leitura, usando formulario unico para criacao/edicao apos acao explicita de editar. Matriculas canceladas devem permanecer visiveis ao aluno com status de cancelamento, sem liberar conteudo protegido indevidamente.

Arquivos afetados:

- `docs/TODO.md`
- `docs/REVIEW.md`
- `docs/DECISIONS.md`
- `docs/DEVELOPMENT_MEMORY.md`
- `prompts/11_CRUD_ADMIN_UX_FIXES.md`
- `prompts/12_STUDENT_LESSON_NOTEBOOK_VIDEO_FIXES.md`

## 2026-05-07 - Login separado por publico com redirecionamento por intencao

Decisao:

Separar o login em paginas dedicadas (`/login/client` e `/login/admin`) e manter a autenticacao no mesmo `loginAction`, adicionando o campo `audience` para orientar o destino apos autenticar.

Motivo:

A demanda exige entradas separadas para clientes e administradores sem duplicar logica de autenticacao server-side.

Alternativas consideradas:

Duplicar Server Actions por publico; manter pagina unica com toggle visual.

Impacto:

Landing publica em `/` passa a direcionar para o login correto. O fluxo de cliente redireciona para `/app` mesmo para usuario admin, e o acesso final ao conteudo continua condicionado a `studentProfileId` no servidor.

Arquivos afetados:

- `src/app/page.tsx`
- `src/app/(auth)/login/page.tsx`
- `src/app/(auth)/login/client/page.tsx`
- `src/app/(auth)/login/admin/page.tsx`
- `src/components/shared/login-form.tsx`
- `src/server/actions/auth-actions.ts`
- `src/server/auth/guards.ts`
- `src/server/permissions/rbac.ts`
- `src/app/app/layout.tsx`
- `middleware.ts`

## 2026-05-07 - Capa de curso via URL HTTPS validada

Decisao:

Implementar capa de curso na forma de URL HTTPS (`coverImageUrl`) em vez de upload binario nesta iteracao.

Motivo:

Atende o requisito funcional com baixo risco, sem introduzir storage, upload, assinatura de URL ou pipeline adicional de seguranca de arquivos.

Alternativas consideradas:

Upload direto para Supabase Storage nesta mesma etapa; uso de assets locais fixos.

Impacto:

Curso passa a armazenar e exibir capa no dashboard do aluno mantendo os componentes existentes. Foi criada migration para coluna `cover_image_url`.

Arquivos afetados:

- `prisma/schema.prisma`
- `prisma/migrations/20260507195500_course_cover_image/migration.sql`
- `src/server/validators/admin.ts`
- `src/server/repositories/admin-repository.ts`
- `src/server/repositories/student-repository.ts`
- `src/server/services/student-service.ts`
- `src/app/admin/courses/page.tsx`
- `src/components/student/course-card.tsx`

## 2026-05-08 - Base SaaS multi-admin por organizacao

Decisao:

Introduzir `Organization` e vincular `User` e `Course` por `organizationId`, aplicando escopo de organizacao nas consultas administrativas principais e no dashboard de consumo por aluno.

Motivo:

Permitir que cada administrador gerencie apenas seus cursos e alunos, com suporte a cadastro de novos administradores e clientes no mesmo tenant.

Alternativas consideradas:

- Isolamento apenas via filtros de tela.
- Isolamento apenas por role sem tenant explicito.

Impacto:

- Estrutura de base pronta para modelo SaaS multi-admin.
- Necessidade de aplicar migration de tenant no banco real antes de executar novos fluxos.

Arquivos afetados:

- `prisma/schema.prisma`
- `prisma/migrations/20260508110000_multi_tenant_organizations/migration.sql`
- `src/server/repositories/admin-repository.ts`
- `src/server/services/admin-service.ts`
- `src/app/admin/page.tsx`

## 2026-05-08 - Capa de modulo por URL HTTPS

Decisao:

Adicionar `cover_image_url` em `modules` e tratar capa de modulo como URL HTTPS em vez de upload binario nesta etapa.

Status 2026-05-10:

Decisao substituida por requisito posterior. A capa foi removida de `modules` e movida para `lessons`.

Motivo:

Implementacao incremental e testavel, reaproveitando validacao ja adotada para capa de curso sem ampliar escopo para novos fluxos de storage.

Alternativas consideradas:

Upload de arquivo com bucket dedicado para modulos nesta mesma etapa.

Impacto:

Modulo passa a aceitar, persistir e exibir capa por URL sem alterar fluxo de aulas, cursos ou area do aluno.

Arquivos afetados:

- `prisma/schema.prisma`
- `prisma/migrations/20260508153000_module_cover_image/migration.sql`
- `src/server/validators/admin.ts`
- `src/server/repositories/admin-repository.ts`
- `src/app/admin/courses/[courseId]/modules/page.tsx`

## 2026-05-10 - Capa visual pertence a aula

Decisao:

Remover a coluna `cover_image_url` de `modules` e adicionar `cover_image_url` em `lessons`. A capa visual da trilha passa a ser cadastrada por aula.

Motivo:

O layout validado pelo print organiza modulos como grupos verticais e aulas como cards horizontais com imagem. A imagem representa o conteudo da aula, nao o modulo.

Alternativas consideradas:

- Manter capa no modulo e duplicar capa na aula.
- Usar apenas thumbnail do YouTube sem permitir capa cadastrada.

Impacto:

- Migration remove `modules.cover_image_url`, com perda intencional dos valores de capa de modulo.
- Migration adiciona `lessons.cover_image_url`.
- Area do produtor remove capa do formulario/listagem de modulos.
- Area do produtor adiciona capa de aula por URL HTTPS ou upload de imagem.
- Area do aluno usa capa da aula e fallback para thumbnail do YouTube.
- Pagina interna da aula permanece com a listagem existente.

Arquivos afetados:

- `prisma/schema.prisma`
- `prisma/migrations/20260510133000_lesson_cover_remove_module_cover/migration.sql`
- `src/server/validators/admin.ts`
- `src/server/actions/admin-actions.ts`
- `src/server/repositories/admin-repository.ts`
- `src/server/repositories/student-repository.ts`
- `src/server/services/youtube-service.ts`
- `src/app/admin/courses/[courseId]/modules/page.tsx`
- `src/app/admin/modules/[moduleId]/lessons/page.tsx`
- `src/app/app/courses/[courseId]/page.tsx`

## 2026-05-10 - Prisma com limite de conexao em producao

Decisao:

Reaproveitar `PrismaClient` em `globalThis` tambem em producao e adicionar `connection_limit=1` em `DATABASE_URL` quando o parametro nao estiver definido.

Motivo:

Ao investigar erro generico na area do aluno, o banco Supabase retornou `EMAXCONNSESSION max clients reached in session mode`. A aplicacao usa Prisma em rotas server-side e pode abrir pools demais para o limite atual do pooler.

Alternativas consideradas:

- Corrigir apenas por variavel de ambiente, exigindo ajuste operacional fora do repositorio.
- Trocar provider de banco ou fluxo de consulta, fora do escopo do incidente.

Impacto:

- Menor pressao de conexoes por instancia da aplicacao.
- URLs que ja definirem `connection_limit` continuam sendo respeitadas.
- Build local sem `DATABASE_URL` continua usando a configuracao padrao do Prisma.

Arquivos afetados:

- `src/lib/db/prisma.ts`

## 2026-05-08 - Cadastro publico por audiencia de login

Decisao:

Criar cadastro publico separado por audiencia (`admin` e `client`) com `registerAction` unica, definindo role pelo contexto da pagina de origem.

Motivo:

Atender requisito de solicitacao de cadastro nas duas telas de login sem duplicar camada de autenticacao.

Alternativas consideradas:

Cadastro unico sem separar audiencia; cadastro apenas administrativo com aprovacao manual.

Impacto:

Novos usuarios conseguem se cadastrar e entrar no sistema pela area correspondente. Cada cadastro cria uma `organization` propria para manter isolamento SaaS por tenant.

Arquivos afetados:

- `src/server/auth/schemas.ts`
- `src/server/actions/auth-actions.ts`
- `src/components/shared/login-form.tsx`
- `src/components/shared/register-form.tsx`
- `src/app/(auth)/login/admin/page.tsx`
- `src/app/(auth)/login/client/page.tsx`
- `src/app/(auth)/login/admin/register/page.tsx`
- `src/app/(auth)/login/client/register/page.tsx`

## 2026-05-08 - Papel PRODUCER com escopo administrativo restrito

Decisao:

Introduzir role `PRODUCER` com acesso ao painel `/admin` para gerenciamento de cursos/modulos/aulas e sem acesso a usuarios, alunos e matriculas.

Motivo:

Atender ao requisito de cadastro de produtores mantendo segregacao de responsabilidades entre administrador principal e produtores.

Alternativas consideradas:

1. Reutilizar apenas `ADMIN` para produtores.
2. Criar um painel separado para produtor.

Impacto:

- Fluxo admin passa a aceitar `ADMIN` e `PRODUCER` no login administrativo.
- Cadastro pela pagina administrativa publica cria usuario `PRODUCER`.
- Rotas sensiveis de gestao de usuarios/alunos/matriculas continuam exclusivas de `ADMIN`.

Arquivos afetados:

- `prisma/schema.prisma`
- `prisma/migrations/20260508170000_add_producer_role/migration.sql`
- `src/server/permissions/rbac.ts`
- `src/server/actions/auth-actions.ts`
- `src/server/services/admin-service.ts`
- `src/server/repositories/admin-repository.ts`
- `src/app/admin/layout.tsx`
- `src/app/admin/me/page.tsx`
- `src/components/admin/admin-shell.tsx`
- `src/app/admin/users/page.tsx`
- `src/app/(auth)/login/admin/page.tsx`
- `src/app/(auth)/login/admin/register/page.tsx`

## 2026-05-08 - Responsabilidades SaaS por papel com ownership de produtor

Decisao:

Separar responsabilidades por papel no mesmo tenant: `ADMIN` gerencia produtores; `PRODUCER` gerencia cursos/modulos/aulas/alunos/matriculas sob seu ownership; `STUDENT` gerencia dados pessoais e senha.

Motivo:

Atender aos requisitos de separacao SaaS com isolamento operacional por produtor e sem cadastro publico de administrador.

Alternativas consideradas:

1. Manter escopo apenas por organizacao.
2. Criar nova aplicacao/painel separado por papel.

Impacto:

- Novo ownership de cursos por produtor.
- Novo vinculo N:N produtor-aluno.
- Fluxo de cadastro de aluno passa a vincular aluno existente sem reset de senha.
- Ultimo acesso fica registrado em `users.last_login_at`.

Arquivos afetados:

- `prisma/schema.prisma`
- `prisma/migrations/20260508190000_saas_responsibilities/migration.sql`
- `src/server/repositories/admin-repository.ts`
- `src/server/services/admin-service.ts`
- `src/server/actions/admin-actions.ts`
- `src/server/actions/auth-actions.ts`
- `src/server/permissions/rbac.ts`
- `src/server/actions/student-actions.ts`
- `src/server/repositories/student-repository.ts`
- `src/app/admin/*`
- `src/app/app/me/page.tsx`
- `src/components/shared/login-form.tsx`
- `src/components/admin/feedback.tsx`

## 2026-05-08 - Redirect administrativo dedicado e saneamento de contas base

Decisao:

Direcionar acessos nao autenticados a rotas administrativas para `/login/admin` e padronizar a base com apenas 3 contas operacionais (1 admin, 1 produtor, 1 aluno) via script de provisionamento.

Motivo:

Atender o fluxo solicitado de entrada administrativa em `/admin` sem quebrar o painel e eliminar usuarios residuais/legados do ambiente.

Alternativas consideradas:

1. Manter redirect administrativo para `/login/client`.
2. Limpar usuarios manualmente por SQL avulso sem script versionado.

Impacto:

O fluxo de autenticacao administrativa fica explicito para o usuario final, e o saneamento de contas fica reexecutavel e auditavel pelo repositorio.

Arquivos afetados:

- `src/server/permissions/rbac.ts`
- `src/app/page.tsx`
- `src/app/(auth)/login/admin/page.tsx`
- `prisma/provision-saas-accounts.ts`
- `src/tests/unit/rbac.test.ts`

## 2026-05-09 - Cadastro idempotente do curso Shibari por script Prisma

Decisao:

Criar script dedicado `prisma/create-shibari-course.ts` para cadastrar/atualizar o curso `Shibari` com seus modulos e aulas, garantindo vinculo ao produtor `douglaslundy@gmail.com` e removendo a numeracao dos titulos de aula antes da persistencia.

Motivo:

A solicitacao exige carga estruturada de conteudo em grande volume, com ordenacao por sequencia, preservacao de modulos sem aulas e vinculo explicito de ownership ao produtor. Script idempotente reduz risco operacional e permite reexecucao segura.

Alternativas consideradas:

1. Cadastro manual pela interface administrativa.
2. Insercoes SQL avulsas diretamente no banco.

Impacto:

- Curso `Shibari` passa a existir no banco com slug fixo `shibari`.
- Modulos e aulas ficam alinhados ao material fornecido, incluindo modulos vazios quando explicitamente sem aulas.
- Reexecucoes futuras do script mantem consistencia ao recriar a arvore de modulos/aulas do curso.

Arquivos afetados:

- `prisma/create-shibari-course.ts`
- `.codex/context/CURRENT_STATE.md`
- `docs/TODO.md`
- `docs/REVIEW.md`
- `docs/DECISIONS.md`

## 2026-05-22 - Cadastro idempotente do curso de boxe por script Prisma

Decisao:

Criar script dedicado `prisma/create-boxing-course.ts` para cadastrar/atualizar o curso `CURSO DE BOXE` com slug `curso-de-boxe`, 4 modulos e aulas vinculadas aos videos identificados na playlist informada, sob ownership do produtor `douglaslundy@gmail.com`.

Motivo:

A carga possui volume alto de aulas e precisa manter ordenacao por modulo. Script idempotente reduz risco operacional, permite reexecucao controlada e evita cadastro manual inconsistente.

Alternativas consideradas:

1. Cadastro manual pela interface administrativa.
2. Insercoes SQL avulsas diretamente no banco.

Impacto:

- Curso `CURSO DE BOXE` passa a existir no banco com slug fixo `curso-de-boxe`.
- Reexecucoes futuras do script recriam modulos/aulas do curso para manter a estrutura alinhada ao material informado.
- `Aula 29 - Combinações Básicas` nao foi cadastrada porque o video nao foi identificado na playlist e `Lesson.youtubeUrl` e obrigatorio no schema.

Arquivos afetados:

- `prisma/create-boxing-course.ts`
- `.codex/context/CURRENT_STATE.md`
- `docs/TODO.md`
- `docs/REVIEW.md`
- `docs/DECISIONS.md`

## 2026-05-09 - Edicao de modulo desacoplada da paginacao da listagem

Decisao:

Buscar o modulo em edicao por `editId` diretamente no backend (escopado por curso/tenant/ownership), em vez de depender apenas de `modules.items` da pagina atual da listagem.

Motivo:

Quando a listagem esta paginada ou filtrada, o modulo alvo pode nao estar presente no array renderizado. Nessa situacao, o formulario perdia o campo oculto `id`, e a action de salvar executava fluxo de criacao, disparando conflito de unicidade.

Alternativas consideradas:

1. Aumentar `pageSize` para tentar manter o item na pagina.
2. Manter logica atual e exigir limpeza de filtros/paginacao antes de editar.

Impacto:

- Fluxo de edicao de modulo passa a ser estavel mesmo com filtros e paginacao ativos.
- Reduz falsos conflitos de duplicidade ao renomear modulo.

Arquivos afetados:

- `src/server/repositories/admin-repository.ts`
- `src/server/services/admin-service.ts`
- `src/app/admin/courses/[courseId]/modules/page.tsx`

## 2026-05-10 - Vinculo de aluno preexistente por `auth_user_id`

Decisao:

Quando o produtor cadastra um aluno novo e nao existe correspondencia interna por e-mail/documento, o fluxo passa a verificar se o e-mail ja existe no Supabase Auth e se esse `auth_user_id` ja pertence a um aluno do mesmo tenant. Nesse caso, o sistema vincula o aluno existente ao produtor e retorna sucesso de vinculacao, em vez de deixar a constraint unica de `users.auth_user_id` falhar.

Motivo:

Havia cenarios legados em que o aluno nao era encontrado pelo filtro interno inicial, mas o acesso Auth ja estava ligado a um usuario `STUDENT` do tenant. O cadastro acabava em `student_auth_conflict`, apesar de o comportamento esperado ser apenas reaproveitar e vincular esse aluno.

Alternativas consideradas:

1. Manter o erro de conflito e exigir saneamento manual no banco.
2. Atualizar automaticamente os dados cadastrais do aluno existente no fallback por Auth.

Impacto:

- O cadastro de aluno do produtor fica resiliente a inconsistencias legadas entre e-mail/documento e `auth_user_id`.
- O feedback de sucesso `linked_existing` passa a chegar corretamente na UI.
- O fallback continua restrito a usuarios `STUDENT` da mesma `organization`, evitando vincular acessos de outros papeis.

Arquivos afetados:

- `src/server/repositories/admin-repository.ts`
- `src/server/actions/admin-actions.ts`
- `src/components/admin/feedback.tsx`
- `src/tests/integration/admin-actions.test.ts`
- `src/tests/integration/admin-repository.test.ts`

## 2026-05-16 - Descoberta para materiais de aula (PDF/links) e continuidade da ultima aula

Decisao:

Evoluir o dominio de aula com uma entidade dedicada de materiais (`lesson_materials`) e implementar continuidade por ultima aula via leitura de progresso (`lesson_progress`), sem criar escrita adicional para "ultimo acesso" nesta etapa.

Motivo:

O fluxo atual de aula suporta apenas video YouTube e anotacoes. PDF e links exigem ordenacao, status e controle de acesso por aluno matriculado. Para "continuar ultima aula", o repositorio ja possui estado confiavel de conclusao (`COMPLETED`/`NOT_STARTED`) e trilha ordenada por modulo/aula.

Alternativas consideradas:

1. Adicionar apenas campos `pdfUrl`/`externalLink` em `lessons`.
2. Criar tabela unica de anexos sem tipagem forte.
3. Persistir "ultima aula acessada" em nova tabela de tracking.

Impacto:

- Modelo recomendado:
  - nova tabela `lesson_materials` com: `id`, `lesson_id`, `type` (`PDF`/`LINK`), `title`, `url`, `position`, `status`, timestamps;
  - `@@unique([lessonId, position])`, `@@index([lessonId, status])`.
- Seguranca:
  - URL de material obrigatoriamente HTTPS;
  - links externos com validacao server-side e renderizacao segura no cliente (`rel="noopener noreferrer"`).
- Continuidade:
  - "Continuar ultima aula" por curso: primeira aula ativa nao concluida; fallback para ultima aula ativa do curso.
  - "Continuar agora" global: primeiro curso com matricula ativa que possua aula elegivel.
  - fallback quando curso/modulo/aula estiver inativo ou acesso expirado: redirecionar para curso disponivel ou dashboard com mensagem controlada.
- Producao:
  - discovery sem escrita no banco de producao; qualquer escrita futura exige aprovacao previa explicita.

Arquivos afetados:

- `docs/TODO.md`
- `docs/REVIEW.md`
- `docs/DECISIONS.md`
- `prompts/13_DISCOVERY_PDF_LINKS_CONTINUE.md`
- `prompts/14_IMPLEMENT_PDF_LINKS.md`
- `prompts/15_IMPLEMENT_CONTINUE_LAST_LESSON.md`

## 2026-05-16 - Implementacao inicial de materiais de aula e rota de continuidade

Decisao:

Implementar a primeira entrega funcional de materiais de aula com suporte a `PDF`/`LINK` por URL HTTPS e adicionar rota server-side `/app/continue` para redirecionar o aluno para a proxima aula elegivel.

Motivo:

Atende ao requisito de materiais complementares e ao fluxo de continuidade sem escrita adicional em dados de progresso/alocacao de "ultimo acesso". Reaproveita as garantias existentes de matricula ativa e status de conteudo no backend.

Alternativas consideradas:

1. Implementar upload binario de PDF nesta mesma etapa.
2. Persistir tracking de ultimo acesso em tabela dedicada.

Impacto:

- Nova modelagem `lesson_materials` com ordenacao e status.
- CRUD de materiais no admin integrado a pagina de aulas.
- Exibicao de materiais na pagina da aula do aluno com links seguros.
- Entrada de navegacao "Continuar" e rota `/app/continue` com fallback para `/app?status=no-continue-lesson`.
- Upload binario de PDF adiado; nesta etapa o PDF e tratado por URL HTTPS.

Arquivos afetados:

- `prisma/schema.prisma`
- `prisma/migrations/20260516141000_add_lesson_materials/migration.sql`
- `src/server/validators/admin.ts`
- `src/server/repositories/admin-repository.ts`
- `src/server/repositories/student-repository.ts`
- `src/server/services/admin-service.ts`
- `src/server/services/student-service.ts`
- `src/server/actions/admin-actions.ts`
- `src/app/admin/modules/[moduleId]/lessons/page.tsx`
- `src/app/app/page.tsx`
- `src/app/app/continue/page.tsx`
- `src/app/app/courses/[courseId]/lessons/[lessonId]/page.tsx`
- `src/components/student/student-navigation.tsx`
- `docs/TODO.md`
- `docs/DECISIONS.md`

## 2026-06-04 - Erros de salvamento de aula com status especifico

Decisao:

O salvamento de aula passa a usar um mapeamento especifico de erros para `lesson_*` em vez de cair no fallback generico de mutacao administrativa.

Motivo:

O fluxo de aulas estava retornando a mensagem generica "Nao foi possivel concluir a operacao. Tente novamente." quando uma excecao nao mapeada ocorria no salvamento. Isso escondia a natureza da falha e dificultava diagnostico para o usuario e para manutencao.

Alternativas consideradas:

1. Manter o fallback generico para qualquer erro nao classificado.
2. Expor o texto tecnico completo da excecao na interface.

Impacto:

- Salvamento de aula passa a diferenciar falhas de validacao, conflito e erro desconhecido com mensagens proprias.
- O fluxo de lesson nao herda mais o fallback generico usado por outras mutacoes administrativas.
- Testes passam a cobrir o redirecionamento especifico de erro para o salvamento de aula.

Arquivos afetados:

- `src/server/actions/admin-actions.ts`
- `src/components/admin/feedback.tsx`
- `src/tests/integration/admin-actions.test.ts`

## 2026-06-04 - Home do aluno guiada por ultima progressao

Decisao:

A home da area do aluno passa a usar o `lesson_progress` mais recente para decidir qual curso aparece no bloco de continuidade.

Motivo:

O comportamento anterior priorizava a ordem de criacao da matricula, o que fazia o bloco exibir o ultimo curso criado em vez do ultimo curso efetivamente acessado.

Alternativas consideradas:

1. Manter a ordem por matricula mais recente.
2. Criar um campo dedicado de "ultima aula acessada" e passar a gravar esse estado em cada visita.

Impacto:

- O bloco de continuidade da home passa a refletir a ultima interacao real do aluno.
- O fallback continua funcionando para alunos sem progresso salvo.
- A selecao fica alinhada com o historico de progresso ja existente, sem criar nova tabela.

Arquivos afetados:

- `src/server/repositories/student-repository.ts`
- `src/server/services/student-service.ts`
- `src/tests/integration/student-service.test.ts`

## 2026-06-04 - Carga idempotente do curso Mestre co Claude

Decisao:

Criar um script idempotente dedicado para cadastrar o curso `Mestre co Claude`, remover o prefixo numerico dos titulos dos modulos no momento da gravacao e preservar apenas as aulas com URL de video fornecida.

Motivo:

A carga tem estrutura longa e precisa ser reexecutavel sem criar duplicacoes. Os modulos chegam numerados no pedido, mas a interface e o banco devem manter apenas o nome limpo. Duas aulas vieram sem URL, entao registrar esses itens como ausentes evita inventar links e mantém o banco consistente.

Alternativas consideradas:

1. Inserir os dados manualmente pela interface administrativa.
2. Inventar URLs ausentes para completar a carga.

Impacto:

- Curso `Mestre co Claude` passa a existir com 3 modulos e 27 aulas.
- Modulos sao gravados sem prefixo numerico.
- Aulas sem URL permanecem registradas apenas como pendencia de origem, sem insercao falsa.

Arquivos afetados:

- `prisma/create-mestre-com-claude-course.ts`
- `.codex/context/CURRENT_STATE.md`

## 2026-06-04 - Carga idempotente do modulo CONTEUDO EXTRA do curso O PODER DO FLASH

Decisao:

Criar um script idempotente para atualizar apenas o modulo `CONTEUDO EXTRA` do curso `O PODER DO FLASH`, limpando as aulas existentes naquele modulo antes de recriar a trilha e removendo a numeracao inicial dos titulos informados.

Motivo:

A solicitacao era localizada em um unico modulo de um curso existente. Limitar a escrita ao modulo alvo reduz risco de alterar a estrutura de outros modulos do curso e permite reexecucao segura sem duplicar aulas. A constraint de banco em `lessons.youtube_url` nao aceita URLs `shorts`, entao os links precisaram ser normalizados para `watch?v=` para manter compatibilidade com o schema atual.

Alternativas consideradas:

1. Recriar o curso inteiro.
2. Inserir as aulas manualmente pela interface administrativa.
3. Manter os links `shorts` e contornar a constraint no banco.

Impacto:

- Apenas o modulo alvo foi alterado.
- As aulas passaram a existir na ordem fornecida, sem o prefixo numerico no titulo.
- A carga ficou reexecutavel e aderente ao schema atual de `youtube_url`.

Arquivos afetados:

- `prisma/create-o-poder-do-flash-extra-lessons.ts`
- `.codex/context/CURRENT_STATE.md`

## 2026-06-04 - Home do aluno baseada na ultima aula aberta

Decisao:

A home da area do aluno passa a registrar `lesson_progress` quando a aula e aberta, mesmo sem conclusao, e usa essa ultima interacao real para montar o card de continuidade.

Motivo:

O comportamento anterior dependia apenas de progresso concluido, o que fazia a home permanecer presa ao ultimo curso cadastrado quando o aluno apenas assistia uma aula sem marcar como concluida. Registrar a abertura da aula no mesmo estado de progresso preserva a trilha existente e elimina a necessidade de uma nova tabela de tracking.

Alternativas consideradas:

1. Criar uma entidade separada de "ultima aula acessada".
2. Manter a home baseada somente em aulas concluidas.
3. Atualizar somente quando o aluno clica em "concluido".

Impacto:

- A home passa a refletir a ultima interacao real do aluno com a trilha.
- A leitura continua baseada em `lesson_progress`, sem duplicar modelo de dados.
- O fluxo de concluir aula continua funcionando e agora compartilha a mesma fonte de verdade da abertura da aula.

Arquivos afetados:

- `src/server/services/student-service.ts`
- `src/server/repositories/student-repository.ts`
- `src/tests/integration/student-service.test.ts`
- `.codex/context/CURRENT_STATE.md`

## 2026-06-04 - Card de continuidade do curso baseado na ultima aula tocada

Decisao:

A pagina do curso passou a usar a ultima aula tocada dentro daquele proprio curso para montar o card de continuidade, consultando a mesma fonte de verdade do service de aluno em vez de recomputar o card apenas pelas aulas concluidas.

Motivo:

Depois do ajuste da home, a pagina do curso ainda podia exibir uma sugestao baseada apenas no conjunto de aulas concluidas. Isso criava divergencia entre telas. Centralizar a regra no service de aluno garante consistencia e reduz duplicacao de logica.

Alternativas consideradas:

1. Manter a pagina do curso com logica local baseada em concluidas.
2. Criar uma nova entidade de tracking de visita.
3. Reaproveitar apenas a primeira aula pendente do curso.

Impacto:

- Home e pagina do curso passam a usar a mesma interpretacao de "continuar de onde parei".
- A pagina do curso deixa de depender de uma funcao local de calculo de card.
- O service de aluno permanece como ponto central da regra.

Arquivos afetados:

- `src/app/app/courses/[courseId]/page.tsx`
- `src/server/services/student-service.ts`
- `src/server/repositories/student-repository.ts`
- `src/tests/integration/student-service.test.ts`
- `.codex/context/CURRENT_STATE.md`

## 2026-06-04 - Carga idempotente do curso de fotografia

Decisao:

Criar o script idempotente `prisma/create-fotografia-course.ts` para cadastrar o curso como `CURSO DE FOTOGRAFIA` com slug `curso-de-fotografia`, vinculado ao produtor `douglaslundy@gmail.com`, removendo os prefixos dos modulos e preservando apenas as aulas com URL confiavel identificada no repositório ou na lista enviada.

Motivo:

A solicitacao trouxe uma estrutura extensa de modulos e aulas, mas parte do material nao tinha URL confiavel identificada. Como o schema exige `youtubeUrl`, a alternativa segura e reproduzivel e gravar apenas as aulas com link confirmado, registrar as ausentes como pendencia e manter a carga idempotente por `slug`.

Alternativas consideradas:

1. Inventar URLs para completar as aulas faltantes.
2. Criar os modulos manualmente pela interface administrativa.
3. Gravar lessons sem `youtubeUrl`, contrariando o schema do banco.

Impacto:

- O curso fica reexecutavel por script sem duplicar dados.
- Foram cadastrados 7 modulos e 84 aulas.
- 30 aulas ficaram como pendencia de origem por nao haver link confiavel identificado.
- O nome formal do curso nao estava identificado no repositório; a carga foi persistida como `CURSO DE FOTOGRAFIA` para manter consistencia operacional.

Arquivos afetados:

- `prisma/create-fotografia-course.ts`
- `docs/TODO.md`
- `docs/REVIEW.md`
- `.codex/context/CURRENT_STATE.md`

## 2026-06-05 - Carga idempotente do curso RUDAH Massagem

Decisao:

Criar o script idempotente `prisma/create-rudah-massagem-course.ts` para cadastrar o curso `CURSO RUDAH MASSAGEM` com slug `curso-rudah-massagem`, vinculado ao produtor `douglaslundy@gmail.com`, removendo dos titulos o trecho anterior a ` - `.

Motivo:

A solicitacao trouxe uma estrutura longa de modulos, submodulos e aulas com links YouTube. O script idempotente reduz risco operacional, evita duplicacao em reexecucoes e mantem a carga alinhada ao schema atual, onde `Lesson.youtubeUrl` e obrigatorio.

Alternativas consideradas:

1. Cadastro manual pela interface administrativa.
2. Insercoes SQL avulsas diretamente no banco.
3. Criar uma hierarquia especial para submodulos, nao identificada no schema atual.

Impacto:

- O curso passa a existir com 11 modulos e 61 aulas.
- Submodulos foram cadastrados como modulos sequenciais, porque o schema identificado possui apenas `Course -> Module -> Lesson`.
- Itens com URL diretamente abaixo do modulo/submodulo, sem linha `Aula`, foram gravados como aula unica com o mesmo titulo limpo do modulo/submodulo.

Arquivos afetados:

- `prisma/create-rudah-massagem-course.ts`
- `docs/TODO.md`
- `docs/REVIEW.md`
- `.codex/context/CURRENT_STATE.md`

## 2026-07-02 - Plataformas de video suportadas em aulas

Decisao:

Manter o campo legado `Lesson.youtubeUrl` como armazenamento da URL de video da aula, mas ampliar a semantica de validacao/renderizacao para aceitar YouTube, Google Drive e OneDrive. A compatibilidade com codigo existente foi preservada por meio de `youtube-service.ts` reexportando a nova camada `video-platform-service.ts`.

Motivo:

A solicitacao exige aceitar links de Google Drive e OneDrive sem introduzir uma migration ampla de rename de coluna em uma tabela ja usada em producao. A constraint de banco antiga aceitava apenas YouTube, entao foi criada migration pequena para substituir a regra por uma constraint de plataformas suportadas.

Alternativas consideradas:

1. Renomear `youtube_url` para `video_url` no banco e no Prisma nesta etapa.
2. Tratar Google Drive e OneDrive como materiais extras, sem player principal.
3. Remover a constraint de URL do banco e confiar apenas no Zod.

Impacto:

- O cadastro de aula passa a aceitar URLs de YouTube, Google Drive e OneDrive.
- Google Drive usa URL `/preview` no iframe da area do aluno.
- OneDrive usa o link HTTPS compartilhado de video em iframe.
- Marcacao automatica de conclusao ao finalizar video permanece restrita ao YouTube, porque Drive/OneDrive nao expoem a mesma API de estado no codigo atual.
- Migration aplicada no banco configurado apos aprovacao operacional.

Arquivos afetados:

- `src/server/services/video-platform-service.ts`
- `src/server/services/youtube-service.ts`
- `src/server/validators/admin.ts`
- `src/components/student/lesson-video-player.tsx`
- `src/server/services/student-service.ts`
- `prisma/migrations/20260702120000_expand_lesson_video_url_platforms/migration.sql`

## 2026-07-03 - Fallback de thumbnail para videos OneDrive

Decisao:

Nao gerar mais URL automatica de thumbnail para videos OneDrive a partir do link publico compartilhado. Quando a aula nao tiver `coverImageUrl`, a vitrine do curso exibira fallback visual com o provedor do video.

Motivo:

Consulta somente leitura encontrou 2 aulas OneDrive cadastradas e ambas sem capa manual. O endpoint publico anteriormente montado para thumbnail (`api.onedrive.com/v1.0/shares/.../root/thumbnails/0/large/content`) retornou `400 Bad Request` para link real cadastrado. O endpoint Microsoft Graph equivalente exige token de autenticacao (`401 Unauthorized`) em chamada sem credenciais. Portanto nao ha fonte publica confiavel identificada no repositorio para gerar thumbnail OneDrive automaticamente.

Alternativas consideradas:

1. Manter a URL automatica quebrada e deixar o card tentar carregar uma imagem invalida.
2. Integrar Microsoft Graph autenticado para buscar thumbnails.
3. Exigir/uploadar capa manual para aulas OneDrive quando o produtor quiser imagem especifica.

Impacto:

- Aulas YouTube continuam usando thumbnail automatica.
- Aulas Google Drive continuam usando thumbnail publica do Drive.
- Aulas OneDrive sem capa manual passam a mostrar fallback visual em vez de URL quebrada.
- Uma integracao futura com Microsoft Graph pode ser avaliada se houver requisito de thumbnail real automatica para OneDrive.

Arquivos afetados:

- `src/server/services/video-platform-service.ts`
- `src/app/app/courses/[courseId]/page.tsx`
- `src/tests/unit/youtube-service.test.ts`
- `docs/TODO.md`
- `docs/REVIEW.md`
- `.codex/context/CURRENT_STATE.md`

## 2026-07-08 - Posicoes temporarias positivas em reordenacao

Decisao:

Usar posicoes temporarias positivas altas durante a reordenacao transacional de modulos, aulas e materiais, em vez de posicoes negativas.

Motivo:

O banco possui constraints `modules_position_positive_check` e `lessons_position_positive_check`, exigindo `position > 0`. A estrategia anterior usava valores negativos temporarios para liberar a constraint unica de `(parent_id, position)`, o que falhava no banco real durante a edicao de posicao pelo modal.

Alternativas consideradas:

1. Remover as checks de posicao positiva do banco.
2. Fazer a reordenacao em multiplas etapas fora de transacao.
3. Manter a estrategia negativa e tratar erro de constraint como feedback.

Impacto:

A reordenacao preserva a transacao e continua evitando conflito de unicidade, mas agora respeita as constraints existentes do banco. Nao ha migration nova.

Arquivos afetados:

- `src/server/repositories/admin-repository.ts`
- `src/tests/integration/admin-repository.test.ts`

## 2026-07-08 - Sessoes separadas por audiencia

Decisao:

Separar a sessao Supabase em dois cookies: um para admin/produtor e outro para aluno. O middleware passa a escolher o cookie pela rota acessada e deixa a autorizacao completa para os guards server-side.

Motivo:

O cookie unico fazia o login de aluno substituir a sessao de produtor no mesmo navegador. Alem disso, o cliente SSR usava os metodos antigos `get/set/remove`, que a propria biblioteca aponta como fonte de logout aleatorio, expiracao precoce e refresh excessivo. O middleware tambem fazia chamada de Auth e consulta de usuario a cada troca de pagina protegida, aumentando latencia.

Alternativas consideradas:

1. Exigir navegadores/perfis diferentes para produtor e aluno.
2. Manter cookie unico e aceitar alternancia manual de conta.
3. Criar subdominios separados para admin e aluno.

Impacto:

- Produtor/admin e aluno podem ficar logados simultaneamente no mesmo navegador.
- Logout de uma area nao derruba a outra.
- O cookie de sessao fica configurado para 15 dias.
- O middleware faz apenas a verificacao de existencia da sessao da audiencia correta; role/status seguem validados nos guards server-side.
- Usuarios com cookie antigo precisarao fazer login novamente uma vez apos o deploy.

Arquivos afetados:

- `middleware.ts`
- `src/lib/supabase/session.ts`
- `src/lib/supabase/server.ts`
- `src/lib/supabase/middleware.ts`
- `src/server/auth/session.ts`
- `src/server/auth/guards.ts`
- `src/server/actions/auth-actions.ts`
- `src/app/app/layout.tsx`
- `src/server/services/student-service.ts`
- `src/components/admin/admin-shell.tsx`
- `src/components/student/student-shell.tsx`
- `src/tests/integration/auth-actions.test.ts`

## 2026-07-30 - Importação delimitada e fallback do curso Bíblia Comentada

Decisão:

Importar para `Bíblia Comentada` apenas os módulos contidos entre o marcador `CURSO: A Bíblia Comentada` e o marcador `CURSO:` seguinte. Itens sem URL compatível com a constraint de vídeo são mantidos como aulas, usando um marcador técnico e preservando a informação original na descrição.

Motivo:

O arquivo possui 16 blocos explicitamente identificados como cursos diferentes. Misturá-los criaria uma estrutura divergente da origem. O schema exige `youtube_url` em toda aula e aceita somente YouTube, Google Drive e OneDrive, enquanto 232 itens não fornecem URL, um item aponta para Spotify e outro para playlist do YouTube.

Impacto:

- O curso contém exatamente 67 módulos e 758 aulas do bloco correto.
- Nenhum link de mídia foi inventado.
- 234 itens permanecem identificáveis para complementação posterior.
- A gravação ocorre em transação para impedir estado parcial em caso de falha.

Arquivo afetado:

- `prisma/create-biblia-comentada-course.ts`

## 2026-07-30 - Cursos de biblia.txt mantidos como cursos independentes

Decisão:

Manter cada um dos 16 blocos `CURSO:` como um curso independente no banco e vincular todos ao produtor `douglaslundy@gmail.com`.

Motivo:

Após uma breve reconsideração sobre agrupar todo o conteúdo, o usuário confirmou que os demais cursos poderiam ser criados separadamente. Essa estrutura também corresponde aos delimitadores explícitos do arquivo e preserva os módulos de cada curso sem achatar a hierarquia.

Impacto:

- A decisão anterior de importar apenas o primeiro bloco fica superada pelo escopo final confirmado.
- O catálogo resultante possui 16 cursos, 127 módulos e 1.560 aulas.
- O script adicional grava os 15 cursos restantes em uma transação e valida integralmente a sequência persistida.

Arquivo afetado:

- `prisma/create-biblia-additional-courses.ts`


## 2026-07-30 - Restaurar o gateway Supabase existente para recuperar o login

Decisão:

Restaurar o serviço Kong pela composição oficial já instalada em `/opt/supabase-syscursos`, preservando as regras Traefik, redes e configurações existentes.

Motivo:

O Auth e os dados do usuário estavam íntegros; a falha pública era causada apenas pela ausência do gateway ao qual o domínio estava associado. Criar um acesso alternativo ou alterar a aplicação ampliaria o risco sem tratar a causa operacional.

Impacto:

- O domínio público voltou a alcançar os serviços Supabase pelo caminho previsto.
- Nenhuma rota, regra de autenticação, schema ou dado de curso foi alterado.
- O serviço restaurado usa política de reinício `unless-stopped`.


## 2026-08-19 - Corrigir gargalo de conexao (login falso e navegacao lenta) e headroom do banco

Decisao:

1. Aumentar `default_pool_size` (20->40) e `default_max_clients` (100->200) do tenant `your-tenant-id` no Supavisor da VPS (`_supavisor.tenants`/`_supavisor.users`), via UPDATE direto seguido de restart do container `supabase-syscursos-supavisor-1`.
2. Elevar `connection_limit` padrao do Prisma em producao de `1` para `5` (`src/lib/db/prisma.ts`), compativel com o novo pool.
3. Parar de tratar falha tecnica de banco/Auth como sessao invalida: `requireAnyRole` (`src/server/auth/guards.ts`) agora lanca erro em vez de redirecionar para `/login?error=server` quando `getCurrentUser` retorna `SERVER_ERROR`; o middleware (`middleware.ts`) deixa a requisicao seguir em vez de redirecionar ao login quando a checagem de sessao falha tecnicamente. Criado `src/app/admin/error.tsx` (mesma UX de "Tentar novamente" que ja existia em `/app`).

Motivo:

Investigacao (ver `docs/REVIEW.md`) confirmou que o app conecta ao Postgres pelo modo *session* do Supavisor (porta 55432) com pool pequeno (20). Sob varias mutacoes seguidas (ex.: cadastro de aulas em sequencia) ou varios alunos simultaneos, o pool estourava, o Prisma retornava erro de conexao, e como qualquer `SERVER_ERROR` em `getCurrentUser` redirecionava para a tela de login, o usuario parecia "deslogado" quando na verdade a sessao continuava valida - so o banco estava indisponivel por um instante. O `connection_limit=1` fixo tambem serializava toda consulta por instancia, contribuindo para navegacao lenta.

Alternativas consideradas:

- Migrar para o pooler em modo transacao (porta 6643) do Supavisor, que ja existe e esta saudavel na VPS. Nao aplicado ainda: a porta 6643 esta liberada no UFW/iptables do host, mas o teste TCP direto (`/dev/tcp`) trava, indicando bloqueio em uma camada externa ao SO (provavelmente firewall/security group do provedor da VPS, fora do alcance via SSH). Fica registrado como proxima etapa recomendada quando essa porta for liberada externamente.
- Aumentar `max_connections` do Postgres. Nao foi necessario nesta rodada (uso atual ~30 de 100; RAM/CPU da VPS com folga confirmada antes da mudanca).

Impacto:

- Verificado com `prisma db execute --url ... "SELECT 1"` que a conexao pela porta 55432 continua funcionando apos o restart do Supavisor.
- Nenhuma alteracao de schema, dado de curso/aluno ou variavel de ambiente foi feita nesta etapa; a mudanca no Supavisor foi apenas nas linhas de configuracao do proprio tenant (`_supavisor.tenants`/`_supavisor.users`).
- `npm run lint`, `npm run typecheck` (sem novos erros; erros preexistentes em `prisma/update-metodo-sub10-course.ts` continuam fora de escopo) e os testes de `auth-actions`, `rbac` e `admin-actions` (34 testes) aprovados apos a mudanca.

Arquivos afetados:

- `src/lib/db/prisma.ts`
- `src/server/auth/guards.ts`
- `middleware.ts`
- `src/app/admin/error.tsx`

Pendencia:

- Liberar a porta 6643/tcp no firewall externo (provedor da VPS) para permitir migrar `DATABASE_URL` de producao (Vercel) para o pooler em modo transacao com `pgbouncer=true`, que e a solucao definitiva para muitos alunos simultaneos numa aplicacao serverless.
- Corrigir o mesmo tipo de mascaramento de erro (`storage_error` generico) no upload de capa de curso/aula, e alinhar os limites de tipo/tamanho do bucket `course-covers` com o codigo (diagnostico ja feito, correcao ainda nao aplicada).

## 2026-09-10 - Atualizar vídeos de Resenhas Filosóficas por correspondência nominal

Decisão:

- Usar o slug estável do curso apenas para delimitar o conjunto e associar cada vídeo pelo nome normalizado da aula, sem usar posições ou números.
- Exigir exatamente uma correspondência para cada um dos 30 nomes antes de permitir qualquer gravação.
- Atualizar todos os registros correspondentes em uma única transação e comparar um snapshot dos materiais antes e depois.

Motivo:

- A lista recebida contém numeração duplicada, saltos e itens sem número; a posição não é uma chave confiável.
- Os PDFs já estavam corretos e precisavam permanecer fora da mutação.

Resultado:

- 29 URLs foram alteradas, 1 já estava correta, os 30 links foram validados e os 21 materiais existentes permaneceram idênticos.

## 2026-09-25 - Importar CURSOS LINKS com reconciliação de histórico

### Contexto

A pasta `CURSOS LINKS` contém um arquivo por curso e mistura aulas com Google Drive, itens sem mídia e materiais complementares. Dois cursos já existiam no banco e possuíam progresso e anotações.

### Decisão

- Usar o nome-base literal do arquivo como título do curso e gerar o slug por normalização.
- Considerar apenas cabeçalhos `MÓDULO` como módulos; `BLOCO` e `SUBMÓDULO` mantêm a ordem das aulas dentro do módulo principal.
- Remover o rótulo `Aula` e qualquer número inicial do título, recalculando posições consecutivas por módulo.
- Usar `https://www.youtube.com/watch?v=unavailable` nas aulas sem mídia compatível e guardar a observação de origem na descrição.
- Reconciliar aulas preexistentes por URL normalizada ou título compatível, reutilizando IDs e migrando progresso/anotações quando necessário.
- Executar todo o lote em uma transação e abortar diante de ownership incompatível, conflito de anotação ou histórico sem destino seguro.

### Consequências

- A importação é repetível e valida a estrutura persistida contra a origem.
- Progressos e anotações preexistentes não são descartados ao atualizar a estrutura.
- PDFs isolados não rotulados como aula ficam fora do escopo desta carga.

## 2026-09-25 - Separar ausência de sessão de falha técnica do Supabase

### Decisão

- Classificar como não autenticado somente erros reconhecidos de sessão/JWT/refresh token.
- Tratar respostas 5xx, timeout, rede e demais falhas do Supabase como erro de servidor, mantendo os cookies e sem redirecionar ao login.
- Validar a função `service_role` quando a chave administrativa tiver formato JWT e apresentar erro específico de configuração.

### Motivo

Os clientes Supabase retornam diversas falhas no campo `error` sem lançar exceção. Ignorar esse campo transformava indisponibilidade temporária em logout. Além disso, Storage administrativo e gestão de usuários compartilham a mesma chave server-side; uma chave divergente produzia mensagens diferentes para a mesma causa raiz.

### Consequências

- Erros temporários deixam de invalidar visualmente a sessão do usuário.
- Chave pública configurada no backend é detectada antes da chamada externa.
- Problemas de configuração deixam de ser mascarados como permissão de bucket ou senha do aluno.

## 2026-09-25 - Separar capacidade global do gateway e proteção de operações Auth

### Decisão

- Elevar o limite global de `/auth/v1/*` no Kong para 150 requisições por segundo e 1.200 por minuto.
- Preservar os rate limits específicos do GoTrue para token, login, OTP, e-mail e demais operações sensíveis.
- Desativar o prefetch dos links administrativos por padrão.

### Motivo

O limite anterior de 20/min era compartilhado por todas as validações de sessão e não distinguia navegação legítima de operações sensíveis. Uma única listagem com links pré-carregados conseguia bloquear todos os usuários. A nova capacidade comporta uma rajada de 50 usuários com margem, enquanto a redução de chamadas desnecessárias evita consumir recursos sem interação real.

### Consequências

- O gateway deixa de ser o gargalo imediato da autenticação em uso concorrente.
- Operações vulneráveis a abuso continuam protegidas pelo Auth.
- Links administrativos podem iniciar a navegação apenas quando acionados, com pequeno custo de latência em troca de previsibilidade e estabilidade.

## 2026-10-02 - Representar os PDFs do WISE UP como primeiras aulas

### Contexto

O arquivo `WISE UP.txt` declara três cursos e traz um PDF por módulo. O primeiro bloco de `TRAVEL` mistura duas trilhas, `Road Trip` e `Parques Temáticos`, e contém dois PDFs distintos.

### Decisão

- Cadastrar os três blocos como cursos independentes: `WISE UP - CITIES`, `WISE UP - TRAVEL` e `WISE UP - BUSINESS`.
- Separar o primeiro bloco de `TRAVEL` em dois módulos, usando os temas e PDFs explícitos da origem.
- Criar cada PDF como aula ativa na posição 1, usando o link Google Drive no visualizador e repetindo o mesmo arquivo como material `PDF` clicável.
- Deslocar as aulas de vídeo para as posições seguintes sem alterar sua ordem relativa.
- Considerar a validade solicitada inclusiva e encerrar as matrículas às 23:59:59 de 02/10/2027 no fuso de São Paulo.

### Consequências

- Cada um dos 24 módulos possui exatamente uma aula de PDF como primeiro item.
- O aluno pode visualizar o documento no player e também abri-lo pelo bloco de materiais.
- A importação é transacional, possui prévia e valida a persistência após a gravação.

## 2026-10-08 - Ordenar a importação da Polícia Rodoviária Federal por nomenclatura

### Contexto

O arquivo `POLICIA RODOVIARIA FEDERAL GRAN CURSOS.txt` contém 25 módulos e 1.253 aulas de vídeo do Google Drive. A solicitação exige que módulos e aulas sejam cadastrados do menor para o maior conforme a nomenclatura.

### Decisão

- Usar o nome-base do arquivo, sem a extensão `.txt`, como título literal do curso.
- Ordenar módulos e aulas com comparação natural `pt-BR`, sensível a números, antes de atribuir posições consecutivas.
- Aceitar somente URLs HTTPS de arquivos do Google Drive no formato `/file/d/.../view`.
- Executar a carga em uma transação e impedir substituição quando uma reimportação encontrar progresso ou anotações.
- Considerar 31/12/2027 inclusivo, encerrando a matrícula às 23:59:59.999 no fuso de São Paulo.

### Consequências

- A ordem persistida é determinística e independente da numeração visual já presente no arquivo.
- A importação pode ser repetida com segurança enquanto o curso não tiver histórico de aluno.
- O aluno recebe acesso ativo de 08/10/2026 até o fim de 31/12/2027.

## 2026-10-17 - Cursos publicos e solicitacao de matricula
- `courses.is_public` (default false) define se o curso aparece em `/cursos` (pagina publica) ou so recebe matricula manual.
- Nova tabela `enrollment_requests` (PENDING/APPROVED/REJECTED, unica por aluno+curso; novo pedido reabre o registro).
- Aprovacao (`/admin/requests`, so PRODUCER dono do curso) cria/renova a matricula, vincula aluno ao produtor e usa validade padrao de 12 meses, editavel.
- Busca de curso do aluno: filtro por nome em `/app?q=` (so aparece com mais de 1 curso).

## 2026-10-17 - Favoritos e ultimos cursos
- Tabelas `favorite_courses` e `favorite_lessons` (unicas por aluno+item). Alternar favorito valida matricula vigente (e aula ativa).
- Home do aluno mostra as 3 ultimas aulas assistidas, uma por curso (curso em destaque, aula abaixo, thumbnail); sem historico mantem o bloco "continuar".
- Menu "Favoritos" -> `/app/favorites/courses` e `/app/favorites/lessons` (agrupado por curso). Botao de favorito na pagina do curso e da aula.

## Planejador de estudos
- Aula ganhou `durationSeconds`; produtor le via botao "Ler duracoes" (YouTube: pagina publica; Drive: Drive API com `GOOGLE_API_KEY`, arquivo compartilhado). Lote de 120 aulas por clique.
- `StudyPlan` guarda so data alvo e minutos/dia; o calendario e recalculado a cada acesso sobre as aulas nao concluidas, a partir de hoje (America/Sao_Paulo). Aula nunca e dividida entre dias. Sem duracao: estimativa de 10 min.
- Preferencias do aluno (dias, inicio, fim) em `StudentProfile`, editadas em /app/me.

## Configuracoes e backup (admin)
- Chave Google salva criptografada (AES-256-GCM) em `app_settings`; chave de criptografia = `SETTINGS_ENCRYPTION_KEY` ou, se ausente, `SUPABASE_SERVICE_ROLE_KEY` (trocar a chave exige reinformar o segredo). Env `GOOGLE_API_KEY` segue como fallback.
- Backup: GET /admin/backup (so ADMIN) gera .json.gz com todas as tabelas em ordem de FK, sem `app_settings`. Restore: `npm run db:restore -- arquivo.json.gz [--wipe]` apos `prisma migrate deploy`. Senhas ficam no Supabase Auth, fora do backup. Limite: resposta serverless ~4,5 MB.

## Transcricao e duracao YouTube
- `Lesson.transcript` (texto, linhas de ~30s com tempo) gerado sob demanda por qualquer aluno matriculado a partir da legenda do YouTube (`youtube-transcript`), uma vez por aula. Drive nao tem legenda: sem STT pago nao ha transcricao. YouTube pode bloquear IPs de servidor (Vercel); nao verificado em producao.
- Duracao de aula YouTube usa YouTube Data API v3 com a mesma chave Google (precisa ativar a API no projeto); sem chave tenta a pagina publica.
- Plano de estudo: entrada em minutos/dia; gerar novo cronograma substitui o anterior (upsert por aluno+curso).

## Transcricao de aulas do Drive (browser ou Gemini)
- Dois metodos escolhidos pelo ADMIN em `/admin/settings/transcription` (`AppSetting` `transcription_method`; padrao `browser`). Chave do Gemini em `AppSetting` `gemini_api_key` (AES-256-GCM, mesmo `secret-box`). Sem chave, o metodo efetivo volta para `browser`.
- Gravacao no navegador: `getDisplayMedia` (audio da guia) + `MediaRecorder`, trechos de 60 s. `browser`: Whisper (`onnx-community/whisper-base`, transformers.js via CDN em `public/whisper-worker.js`). `gemini`: trecho vira WAV 16 kHz mono (~1,9 MB, cabe nos 4,5 MB da Vercel) e vai para `POST /app/transcribe/gemini`, que chama o Gemini. Audio nunca e guardado; so o texto vai para `Lesson.transcript`.
- Qualquer aluno com acesso grava a transcricao (so se estiver vazia). Risco aceito: texto errado/malicioso fica visivel a todos; o produtor nao tem tela para apagar.
- Nao verificado ponta a ponta: download/velocidade do Whisper, captura de audio da guia com o iframe do Drive, nome do modelo Gemini (`GEMINI_MODEL`) e limites do plano gratuito.
- Transcricao gravada: Pausar/Retomar, Finalizar abre conferencia (textarea editavel) e so salva ao confirmar; encerrar o compartilhamento tambem vai para conferencia. Tempo `[mm:ss]` conta so gravacao (pausa nao conta). "Apagar e refazer" na aula vale para qualquer aluno com acesso (mesma confianca de quem grava).
- `Lesson.transcriptAuthorId`: transcricao gravada so e apagada pelo aluno que a fez (ou pelo produtor/admin na lista de aulas). Sem autor (legenda do YouTube ou anterior a este campo) qualquer aluno com acesso apaga.

## Cronograma unico com ate 5 cursos
- Substitui o planejador por curso. `StudySchedule` (1 por aluno): ids dos cursos (max 5), data alvo, minutos/dia e o calendario em JSON (so ids de aula + horario); titulo e conclusao sao remontados a cada acesso. A tabela antiga `study_plans` ficou sem uso (nao foi apagada, para nao perder dados).
- Botao "Cronograma de estudos" na home do aluno -> `/app/schedule`. O aluno marca os cursos, depois informa minutos/dia OU data final.
- Divisao: a cada dia de estudo o tempo e repartido igualmente entre os cursos que ainda tem aula; a sobra de um dia vira credito do curso (aula nunca e dividida). Curso pequeno termina antes e sua parte passa aos demais. Data final: busca binaria do menor minuto/dia que termina no prazo (max 16 h).
- Curso concluido sai da grade ativa; com menos de 5 ativos e outros cursos disponiveis, a tela avisa que ainda cabem mais cursos. Validade: erro `after_expiry` se alguma aula de um curso cair depois do fim da matricula dele.
- Modo por curso (`StudySchedule.courseModes`): `sequential` (padrao) ou `modules`. Em `modules` o tempo do curso e dividido igualmente entre os modulos que ainda tem aula (cada modulo segue em ordem; modulo menor termina antes e libera sua parte). Perguntado por curso no formulario do cronograma e, na pagina do curso (se ele ja esta no cronograma e tem 2+ modulos), com botao que refaz o calendario mantendo os minutos por dia.


## IA nas aulas: resumo, flashcards, mapa mental, PDFs e consumo de tokens
- Conteudo gerado fica em `lesson_ai_contents`, unico por (aula, tipo, tecnica): o primeiro aluno que pede gera; os demais recebem o salvo, sem chamar a IA. A pagina da aula ja carrega tudo que existe (abre na hora). Apagar/refazer a transcricao apaga esses conteudos (derivam do texto antigo).
- Provedores (OpenAI `gpt-4o-mini`, Gemini `gemini-2.5-flash`) em `src/server/services/ai/providers.ts` via `fetch`, sem SDK. Chaves em `app_settings` criptografadas (`openai_api_key`; a do Gemini e a mesma `gemini_api_key` da transcricao). Admin escolhe o provedor ativo; sem escolha e com um so configurado, ele e usado.
- Tecnicas de resumo (`src/lib/ai/techniques.ts`): 80/20 (Pareto), Cornell, Feynman, topicos hierarquicos e recuperacao ativa. Admin marca quais ficam ativas (varias); com mais de uma o aluno escolhe, e cada tecnica tem seu resumo salvo. Base: Pareto e heuristica (nao experimental); Cornell/Feynman/recuperacao ativa citam Pauk, Dunlosky et al. (2013) e Roediger & Karpicke (2006).
- Mapa mental e gerado a partir do resumo da tecnica escolhida (exige o resumo antes). Arvore ate 3 niveis, exibida em SVG; no PDF vira pagina vetorial do tamanho do mapa.
- Flashcards: a IA decide a quantidade; modal estilo Anki (mostrar resposta, "Errei" devolve o cartao 3 posicoes adiante, "Acertei" remove). Sem repeticao espacada entre dias.
- PDFs gerados no servidor (`jspdf`, rota `/app/courses/[courseId]/lessons/[lessonId]/pdf/[kind]`), sempre com curso, modulo e aula no topo e no rodape. Tipos: transcript, notes, summary, flashcards, mindmap. Acesso exige matricula disponivel. Fonte Helvetica (WinAnsi): caracteres fora disso viram "?".
- Consumo: `ai_usage_logs` guarda uma linha por chamada (provedor, modelo, tipo, tokens de entrada/saida, aluno, curso), gravada mesmo se a resposta vier inutilizavel. Painel `/admin/settings/ai-usage` filtra por mes (America/Sao_Paulo), IA, curso e aluno. Gemini: tokens de raciocinio contam como saida. Sem conversao para dinheiro.
- Transcricao enviada a IA e cortada em 300 mil caracteres. Qualquer aluno com acesso e transcricao pode disparar a geracao (uma vez por conteudo): limite natural de custo.

## Transcricao: legenda bloqueada, modelo em cache, rascunho local e fim automatico
- Legenda do YouTube: a biblioteca funciona em IP residencial (testado) e falha na Vercel porque o YouTube recusa IP de nuvem; o erro da biblioteca nao distingue "sem legenda" de "bloqueado" (so captcha/429 e inequivoco). Sem proxy pago, a saida e o Gemini ler o video publico pelos servidores do Google (`/app/transcribe/youtube-gemini`, trechos de 5 min para caber em 60 s). Aparece quando ha chave do Gemini; o texto vai para conferencia como na gravacao. Nao foi testado com chave real (a chave de `google_api_key` do banco e recusada pela API generativa).
- Whisper: o transformers.js ja guarda o modelo no Cache API (verificado no Chrome: 1a carga 180 s, 2a 9 s sem rede). O que parecia download era o progresso reemitido ao ler do cache. O worker agora avisa se esta em cache e a tela so mostra percentual quando baixa de fato; `navigator.storage.persist()` evita despejo; falha de WebGPU e lembrada para nao baixar duas variantes.
- Permissao de captura de tela/aba nao pode ser concedida de forma definitiva (o navegador exige o seletor a cada `getDisplayMedia`); so politica empresarial do Chrome muda isso. Para YouTube o botao do Gemini evita a captura.
- Aula nao avanca sozinha durante transcricao ou com texto nao salvo: estado em `lib/transcription/guard.ts` lido pelo painel da aula.
- Fim automatico: YouTube pelo evento de fim do player; Drive so quando a duracao da aula e conhecida (tempo gravado >= duracao e 6 s de silencio, ou +90 s). Sem duracao nao encerra sozinho.
- Rascunho no `localStorage` por aula, gravado a cada trecho e durante a conferencia; sai so depois de salvo no banco. O trecho de ate 1 min em gravacao no momento da troca de pagina se perde.

## Analise geral: dependencias, cabecalhos e cache de configuracao (2026-10-21)

- `jspdf` 2.5.2 -> 4.2.1 (avisos criticos) e `npm audit fix` sem mudanca de versao maior. Next 14.2.35 segue com avisos que so a linha 15.5.24+ corrige; migracao fica para branch propria.
- Cabecalhos de seguranca basicos em `next.config.mjs`. CSP completa adiada: precisa de lista de origens testada no navegador.
- `AppSetting` lido via `src/server/services/app-settings.ts` (cache em memoria de 30 s por instancia, limpo em toda escrita) para tirar 5 a 7 consultas de cada visita a aula.
- Relatorio completo e lista de recursos em `docs/ANALISE-SISTEMA.md`.
## Recursos de estudo, prova/certificado e endurecimento (2026-10-22)

- **Quiz compartilhado:** o quiz de aula e `LessonAiContent` kind `QUIZ` (uma linha por aula, tecnica vazia): a primeira geracao gasta tokens e todos os outros alunos leem a linha salva. A prova final fica em `CourseExam` (uma por curso). Pedidos simultaneos do mesmo conteudo dividem uma chamada (mapa `inFlight`) e a corrida entre instancias cai no unique do banco (P2002 -> usa o salvo).
- **Correcao no servidor:** `submitQuiz`/`submitExam` corrigem contra o conteudo salvo e gravam `QuizAttempt`; questoes erradas entram na fila de revisao (`FlashcardReview`, chave `quiz:<hash>`).
- **Limite de IA:** 5 geracoes por minuto por aluno e instancia (`allowAiCall`), chat limitado a 30/dia (consulta em `AiUsage`). Contador em memoria: nao e global entre instancias.
- **Repeticao espacada:** SM-2 simplificado em `src/lib/study/srs.ts`; chave do cartao e hash FNV-1a do enunciado.
- **Certificado:** exige 100% das aulas e, com IA ativa (ou prova ja gerada), nota >= 70% na prova. Pagina publica `/verificar/<codigo>` expoe so nome, curso e data.
- **Tempo de estudo:** batimentos de 30 s enquanto a aba esta visivel (maximo 60 s por chamada), um registro por dia (`StudyDay`, fuso de Sao Paulo). Sequencia e meta semanal derivam dele.
- **Ordem de deploy:** o codigo le colunas novas (`lesson_progress.position_seconds`, `student_profiles.weekly_goal_minutes`) e tabelas novas; aplicar a migration antes. Dados extras da pagina da aula/curso usam `.catch` para nao derrubar o essencial se uma tabela faltar.
- **Next 15:** `params`/`searchParams`/`cookies()` assincronos; o codemod oficial nao rodou (pacote do registro quebrado), a conversao foi feita a mao e validada com tsc, build e testes.
- **Seguranca:** limite de tentativas em memoria por IP/e-mail, honeypot no cadastro, interruptor de cadastro aberto, auditoria (`AuditLog`) das acoes sensiveis, CSP so em Report-Only ate testar no navegador. Confirmacao de e-mail depende de SMTP no Supabase.
- **PWA:** service worker nao guarda paginas privadas; so tela offline e estaticos. Notificacoes sao dentro do sistema (sem e-mail/push: nao ha provedor).
- **Player proprio (Drive):** video continua no Drive; a plataforma o serve em `/app/video/[lessonId]` por proxy com `Range` usando a Google API Key (arquivo compartilhado por link). Escolha global no admin (`app_settings.player_mode`), com fallback automatico para o iframe do Drive. Risco aceito: o Drive nao e CDN (cota de downloads e limite de acessos simultaneos); se o uso crescer, copiar os videos para R2/Bunny/Supabase Storage e trocar so a origem da rota.
- **Reprogramar cronograma:** periodos sem estudo ficam em `study_schedules.blocked_ranges` (JSON `{start,end}`); o planejador (`buildSchedule`) pula esses dias. Todo recalculo (reprogramar, trocar modo, adicionar curso) refaz o calendario a partir de hoje com as aulas nao assistidas e mantem as reservas ainda nao vencidas. Reserva: inicio >= hoje, 5 a 365 dias.

## Claude como provedor de IA e OpenAI como motor de transcricao (2026-10-24)
- `anthropic` entra em `AiProviderId` (`claude-haiku-5-5`, API Messages, sem modo JSON: o pedido reforca o formato e a resposta e reduzida ao objeto). Chave em `app_settings.anthropic_api_key`, criptografada como as demais.
- Metodo de transcricao `openai`: reusa a chave `openai_api_key` ja cadastrada em Configuracoes > IA (leitura movida para `settings-service`, sem duplicar chave). Transcreve os trechos WAV (`gpt-4o-mini-transcribe`, pt). Remover a chave da OpenAI volta o metodo para o navegador.
- Claude e OpenAI nao leem video do YouTube pelo link (so o Gemini faz isso), e o Claude nao aceita audio: nao ha motor deles para o botao "Transcrever pelo Gemini (sem gravar)".

## API do agente (MCP) para OpenClaw/WhatsApp (2026-10-24)
- Formato: servidor MCP remoto (Streamable HTTP, stateless, so JSON) em `POST /api/mcp`, escrito a mao (sem `@modelcontextprotocol/sdk`: so `initialize`, `ping`, `tools/list`, `tools/call`). O OpenClaw registra com `openclaw mcp set ... transport: streamable-http` e header `Authorization: Bearer ${VAR}`. Prompt de criacao do agente: `docs/OPENCLAW-AGENT-PROMPT.md`.
- Auth em duas camadas: (1) a gateway do OpenClaw chama com `AGENT_API_TOKEN` (>= 32 caracteres, hash em tempo constante; sem ele 503; 300 chamadas/min); (2) o aluno e identificado pelo **telefone do WhatsApp** que a gateway informa em cada tool (`phone`), vinculado antes em Meus dados > WhatsApp. Sem vinculo a tool devolve `not_linked`.
- Vinculo: o aluno gera no site um codigo de 8 caracteres (valido 10 min, uso unico, so o hash fica em `student_profiles.whatsapp_code_hash`) e manda "vincular CODIGO" ao agente, que chama `link_whatsapp`. Isso prova que quem controla o numero e dono da conta; sem o codigo ninguem declara o numero de outro. Maximo 5 tentativas por telefone a cada 10 min. Telefone e normalizado (E.164, 9o digito BR) e e unico por aluno. Migration `20261024120000_whatsapp_link` (3 colunas em `student_profiles`).
- Risco aceito: o telefone chega como argumento da tool, entao um aluno mal-intencionado poderia tentar induzir o LLM do agente a passar o numero de outro. O prompt manda usar so o numero do canal; a mitigacao forte seria a gateway injetar o telefone fora do LLM (ou um servidor MCP por aluno). Dados em jogo: estudo e gasto de IA do aluno.
- Reuso: `requireStudentProfileId()` ganhou um contexto (`AsyncLocalStorage` em `server/auth/agent-context.ts`) que so o handler autenticado ativa; assim todos os services de estudo (revisao, quiz, progresso, IA, transcricao) rodam como o aluno sem duplicar regra nem checagem de matricula.
- Gabarito nunca sai em `start_session`: a correcao e no servidor (`submit_quiz`, `answer_card`). `answer_card` compara por palavras (Dice, sem IA, `lib/study/answer-match.ts`); parafrase pode pontuar baixo.
- Notas do baralho sao as 4 do SM-2 (again/hard/good/easy = Errei/Dificil/Bom/Facil); nao existem "muito facil/muito dificil".
- `startCourseQuiz/startCourseDeck` ganharam `{ onlyDue }` (so vencidos/novos; erro `none_pending`). Sem ele (scope "all") o sorteio ja prioriza vencidos e completa com os ja respondidos.
- Token da gateway unico: revogar = trocar a variavel (e atualizar no OpenClaw).

## Cadernos de cursos externos (2026-10-26)
- Modelos proprios (`ExternalNotebook`, `ExternalLesson`, `ExternalAiContent`, `ExternalCardReview`) em vez de reaproveitar `Course/Lesson`: `LessonAiContent`, `FlashcardReview` e `QuizAttempt` tem FK para `Lesson`, e curso externo nao tem matricula, video nem cronograma. O material de IA e por aluno (nao compartilhado) porque o texto e do proprio aluno.
- Fonte da IA: transcricao; sem ela, o resumo. Ao mudar o texto-fonte, material gerado e cartoes da aula sao apagados (ficariam desatualizados).
- Reuso: `callAndRecord` (extraido de `runGenerate`) aplica provedor ativo, limite de 5 chamadas/min por aluno e registro em `AiUsage` (courseId nulo); `LessonStudyTools` e `ReviewSession` ganharam a prop `external`. PDF nao existe para aula externa.
- Autorizacao no servidor: toda aula e lida via `notebook.studentId = aluno logado`; entradas validadas com zod (titulo 2-150/200, texto ate 150 mil caracteres, 50 cadernos por aluno, 300 aulas por caderno).
- Feature flag: nenhuma nova; as rotas ficam sob `/app/notebooks` e herdam `requireFeature("notebooks")`.
- Quiz externo agenda as questoes na revisao externa, mas nao guarda tentativas (sem historico de notas). Revisao externa e uma fila separada de `/app/review`.
- Overflow horizontal no celular: html/body com overflow-x clip, viewport explicito (device-width, sem travar zoom), min-width:0 em main/inputs, max-width em midia/pre; largura fixa da trilha de aulas (360px) so em lg; tooltip de tecnicas fora do layout quando oculto; grid de cadernos com minmax(0,1fr).

## 2026-12-11 - Acesso pela Alexa

- Token separado (`ALEXA_AGENT_TOKEN`) que so aceita `access` por aluno: nunca telefone, `link_whatsapp` ou `due_reminders`.
- O codigo de 6 digitos e guardado so como HMAC (`ALEXA_CODE_SECRET`); renovar ou excluir derruba o acesso.
- Limite total de codigos errados no banco porque o identificador do aparelho muda ao reativar a skill. Custo aceito: erros de proposito podem travar o login de todos por ate 1 hora.
