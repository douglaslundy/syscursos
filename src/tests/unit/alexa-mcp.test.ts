import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ authenticateGateway: vi.fn() }));
const tools = vi.hoisted(() => ({ callAgentTool: vi.fn(), AGENT_TOOLS: [{ name: "list_courses", description: "d", inputSchema: { type: "object", properties: {} } }] }));
const whatsapp = vi.hoisted(() => ({ findStudentByPhone: vi.fn(), linkWhatsappByCode: vi.fn() }));
const alexa = vi.hoisted(() => ({ findStudentByAccess: vi.fn(), loginByAlexaCode: vi.fn(), listAlexaHiddenCourseIds: vi.fn() }));
const rate = vi.hoisted(() => ({ hitGlobal: vi.fn() }));
const run = vi.hoisted(() => ({ runAsAgentStudent: vi.fn() }));

vi.mock("@/server/agent/agent-auth", () => auth);
vi.mock("@/server/agent/agent-tools", () => tools);
vi.mock("@/server/services/whatsapp-link-service", () => whatsapp);
vi.mock("@/server/services/alexa-access-service", () => alexa);
vi.mock("@/server/security/rate-limit", () => rate);
vi.mock("@/server/auth/agent-context", () => run);

import { handleMcpPost } from "@/server/agent/mcp-handler";

const post = (method: string, params?: unknown) => new Request("http://x/api/mcp", { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
const call = async (name: string, args: unknown) => {
  const body = await (await handleMcpPost(post("tools/call", { name, arguments: args }))).json();

  return { isError: body.result.isError, data: JSON.parse(body.result.content[0].text) };
};

beforeEach(() => {
  vi.resetAllMocks();
  auth.authenticateGateway.mockResolvedValue({ ok: true, channel: "alexa" });
  rate.hitGlobal.mockResolvedValue(true);
  alexa.findStudentByAccess.mockResolvedValue("stu-1");
  alexa.listAlexaHiddenCourseIds.mockResolvedValue([]);
  run.runAsAgentStudent.mockImplementation((_id: string, task: () => unknown) => task());
  tools.callAgentTool.mockResolvedValue({ ok: true, data: { courses: [] } });
});

describe("mcp pelo canal da Alexa", () => {
  it("tools/list oferece alexa_login e pede access, sem link_whatsapp nem due_reminders", async () => {
    const { result } = await (await handleMcpPost(post("tools/list"))).json();

    expect(result.tools.map((tool: { name: string }) => tool.name)).toEqual(["alexa_login", "list_courses"]);
    expect(result.tools[1].inputSchema.required).toEqual(["access"]);
  });

  it("tools/list manda perguntar o curso primeiro e não manda perguntar escopo antes do curso", async () => {
    const { result } = await (await handleMcpPost(post("tools/list"))).json();
    const text = result.tools[1].description as string;

    expect(text).toMatch(/PRIMEIRA AÇÃO OBRIGATÓRIA/);
    expect(text).not.toMatch(/ANTES de escolher curso/);
  });

  it("passa à tool os cursos que o aluno tirou da revisão da Alexa", async () => {
    alexa.listAlexaHiddenCourseIds.mockResolvedValue(["c2"]);

    await call("list_courses", { access: "acc" });

    expect(run.runAsAgentStudent).toHaveBeenCalledWith("stu-1", expect.any(Function), ["c2"]);
  });

  it("alexa_login devolve access e nome", async () => {
    alexa.loginByAlexaCode.mockResolvedValue({ ok: true, access: "acc", name: "Douglas" });

    expect(await call("alexa_login", { code: "134792", client: "echo-1" })).toEqual({ isError: false, data: { access: "acc", name: "Douglas" } });
    expect(alexa.loginByAlexaCode).toHaveBeenCalledWith("134792", "echo-1");
  });

  it("alexa_login repassa o erro e valida os campos", async () => {
    alexa.loginByAlexaCode.mockResolvedValue({ ok: false, error: "invalid_code" });

    expect(await call("alexa_login", { code: "000000", client: "echo-1" })).toEqual({ isError: true, data: { error: "invalid_code" } });
    expect((await call("alexa_login", { code: "000000" })).data).toEqual({ error: "invalid_input" });
  });

  it("roda a tool como o aluno do access, ignorando e removendo phone", async () => {
    await call("list_courses", { access: "acc", phone: "5511999998888", includeFinished: true });

    expect(alexa.findStudentByAccess).toHaveBeenCalledWith("acc");
    expect(whatsapp.findStudentByPhone).not.toHaveBeenCalled();
    expect(run.runAsAgentStudent).toHaveBeenCalledWith("stu-1", expect.any(Function), []);
    expect(tools.callAgentTool).toHaveBeenCalledWith("list_courses", { includeFinished: true });
  });

  it("sem access válido dá not_linked, mesmo com telefone", async () => {
    alexa.findStudentByAccess.mockResolvedValue(null);

    for (const args of [{}, { access: "velho" }, { phone: "5511999998888" }]) {
      expect((await call("list_courses", args)).data.error).toBe("not_linked");
    }

    expect(tools.callAgentTool).not.toHaveBeenCalled();
  });

  it("recusa as ferramentas do WhatsApp", async () => {
    for (const name of ["link_whatsapp", "due_reminders"]) {
      expect(await call(name, { access: "acc", phone: "5511999998888", code: "ABCD2345" })).toEqual({ isError: true, data: { error: "forbidden" } });
    }

    expect(whatsapp.linkWhatsappByCode).not.toHaveBeenCalled();
    expect(tools.callAgentTool).not.toHaveBeenCalled();
  });

  it("o canal do WhatsApp não aceita alexa_login nem access", async () => {
    auth.authenticateGateway.mockResolvedValue({ ok: true, channel: "whatsapp" });

    expect((await call("alexa_login", { code: "134792", client: "x" })).data.error).toBe("not_linked");
    expect((await call("list_courses", { access: "acc" })).data.error).toBe("not_linked");
    expect(alexa.loginByAlexaCode).not.toHaveBeenCalled();
    expect(alexa.findStudentByAccess).not.toHaveBeenCalled();
  });
});
