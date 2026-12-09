// Ordena os subcursos do ChessFlix do iniciante ao avancado.
// A listagem do aluno ordena por createdAt asc, entao gravamos createdAt = base + posicao (segundos).
// Uso: node --env-file=.env node_modules/tsx/dist/cli.mjs prisma/order-chessflix.ts [--run]
import { PrismaClient } from "@prisma/client";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

// Ordem editorial: fundamentos -> tatica/finais/estrategia -> repertorios -> avancado/mestres.
const ORDER = [
  // Iniciante
  "Comece Aqui", "Programas e Aplicativos de Xadrez", "Xadrez Essencial", "Partindo do Zero", "Chessflix Kids",
  "Acelerador de 21 dias", "Curso de finais básicos - MI Roberto Molina", "Como melhorar no xadrez - GM Evandro Barbosa",
  "Dominando os elementos da tática - GM Evandro Barbosa", "Como jogar a abertura - GM Evandro Barbosa", "Abertura do Bispo",
  "As aberturas mais agressivas do xadrez!", "Até 1500 de rating!",
  // Intermediario: fundamentos de meio-jogo e finais
  "Os 100 Finais que você precisa conhecer", "Curso de finais - GM Yago Santiago", "Estruturas de peões - MI Roberto Molina",
  "Entendendo as Estruturas de Peões - GM Evandro Barbosa", "Manobras, a arte de melhorar as peças - GM Evandro Barbosa",
  "Vantagem de espaço - GM Yago Santiago", "Incrementando a vantagem com troca de peças - GM Yago Santiago",
  "Squeeze - GM Yago Santiago", "Como atacar no xadrez - GM Yago Santiago", "Curso de jogo dinâmico - GM Yago Santiago",
  "Sacrifício dos bispos para ataque ao Rei - GM Yago Santiago", "Entendendo finais com especialistas - MI Roberto Molina",
  "Maestria em Meio-Jogo", "Entendendo o meio-jogo com o GM Axel Bachmann", "Estratégia Moderna do xadrez - GM Evandro Barbosa",
  "O Método das 3 Perguntas - GM Luis Paulo Supi", "Como eu melhorei no blitz - GM Luis Paulo Supi",
  "Método WMI Julia Alboredo", "Chessmaster", "Promove", "De 1500 a 2000 de Rating",
  // Intermediario: repertorios de aberturas
  "Abertura Inglesa - GM Yago Santiago", "Abertura Inglesa - GM Luis Paulo Supi", "Abertura Escocesa - GM Yago Santiago",
  "Abertura Catalã - GM Yago Santiago", "Abertura Ruy Lopez - GM Luis Paulo Supi", "Como enfrentar a abertura Ruy Lopez - GM Luis Paulo Supi",
  "Ataque Torre - GM Luis Paulo Supi", "Sistema London - GM Evandro Barbosa", "Defesa Francesa - GM Yago Santiago",
  "Defesa Caro-Kann - MI Roberto Molina", "Defesa Pirc", "Defesa Holandesa - GM Yago Santiago", "Defesa Índia da Dama",
  "Enfrentando Antisicilianas", "Gambito Benko", "Destruindo ...e5 com a Abertura Italiana - GM Luis Paulo Supi",
  "Defesa Índia - Variante Petrosian - WMI Maria Florencia Fernández", "Repertório agressivo de pretas",
  "Siciliana Taimanov", "Defesa Siciliana Paulsen - GM Luis Paulo Supi", "Defesa Siciliana Dragão Hiperacelerado",
  "Curso completo de aberturas",
  // Cultura e historia do xadrez
  "Os 10 Livros que todo jogador deve conhecer", "Clube do Livro", "Partidas que todo jogador deve conhecer",
  "Aprendendo com os clássicos - GM Yago Santiago", "Meus Grandes Predecessores - GM Yago Santiago",
  "Minha história nas Olimpíadas - WMI Maria Fernandez Florencia",
  // Avancado
  "A Trilha dos 2000+", "Maestria em cálculo - GM Yago Santiago", "Intensivão - Método Cálculo Perfeito",
  "Dominando os segredos da estratégia - MI Roberto Molina", "Método de Treinamento Evandro Barbosa", "Sistema Supi",
  "Como destruir o Sistema London", "Desmontando a Siciliana - Repertório com 1.e4 - GM Evandro Barbosa",
  "Defesa Grunfeld - GM Evandro Barbosa", "Defesa Nimzoindia - GM Luis Paulo Supi", "Defesa Índia do Rei - GM Luis Paulo Supi",
  "Defesa Siciliana Najdorf - GM Luis Paulo Supi", "Defesa Siciliana Sveshnikov - GM Evandro Barbosa", "Siciliana Erigabava - GM Yago Santiago",
  "O método Dorfman - GM Luis Paulo Supi", "A iniciativa - GM Yago Santiago", "Os melhores finais de Magnus Carlsen - GM Yago Santiago",
  "As partidas que me tornaram GM - GM Yago Santiago", "Partidas imortais brasileiras - GM Yago Santiago",
  "Como ganhei o campeonato Brasileiro de 2019 - MI Roberto Molina", "A lenda do Xadrez Brasileiro - GM Henrique Mecking",
  "Torneio de Candidatos - GM Yago Santiago", "Acervo de Aulas ao Vivo", "Área Livre",
];

(async () => {
  const apply = process.argv.includes("--run");
  const prisma = new PrismaClient();
  const root = await prisma.course.findUniqueOrThrow({ where: { slug: "chessflix" }, select: { id: true } });
  const kids = await prisma.course.findMany({ where: { parentId: root.id }, select: { id: true, title: true } });
  const byTitle = new Map(kids.map((k) => [norm(k.title), k]));
  const ordered: { id: string; title: string }[] = [];
  const missing: string[] = [];

  for (const t of ORDER) {
    const k = byTitle.get(norm(t));
    if (!k) { missing.push(t); continue; }
    ordered.push(k);
    byTitle.delete(norm(t));
  }

  const rest = [...byTitle.values()].sort((a, b) => a.title.localeCompare(b.title));
  console.log(`ordenados ${ordered.length}, nao listados ${rest.length}: ${rest.map((r) => r.title).join(" | ")}`);
  console.log(`titulos da lista sem curso: ${missing.join(" | ") || "nenhum"}`);

  const base = Date.now() - 86_400_000;
  const all = [...ordered, ...rest];

  if (apply) for (const [i, k] of all.entries()) await prisma.course.update({ where: { id: k.id }, data: { createdAt: new Date(base + i * 1000) } });

  console.log(apply ? `FEITO: ${all.length} subcursos ordenados` : "SIMULACAO");
  await prisma.$disconnect();
})();
