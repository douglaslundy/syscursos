import { AsyncLocalStorage } from "node:async_hooks";

// Aluno em nome de quem o agente (MCP) opera, e os cursos que ele tirou da revisão da Alexa. Só o handler autenticado de /api/mcp chama runAsAgentStudent.
type AgentContext = { studentId: string; hidden: ReadonlySet<string> };

const store = new AsyncLocalStorage<AgentContext>();

export const runAsAgentStudent = <T>(studentId: string, run: () => Promise<T>, hiddenCourseIds: string[] = []) => store.run({ studentId, hidden: new Set(hiddenCourseIds) }, run);
export const getAgentStudentId = () => store.getStore()?.studentId ?? null;
export const getAgentHiddenCourseIds = (): ReadonlySet<string> => store.getStore()?.hidden ?? new Set();
