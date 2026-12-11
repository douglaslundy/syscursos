import { createHash, timingSafeEqual } from "node:crypto";

import { hitGlobal } from "@/server/security/rate-limit";

export type AgentChannel = "whatsapp" | "alexa";
export type GatewayAuth = { ok: true; channel: AgentChannel } | { ok: false; status: 401 | 429 | 503; error: string };

const MIN_TOKEN_LENGTH = 32;
const MAX_CALLS_PER_MINUTE = 300;
const digest = (value: string) => createHash("sha256").update(value).digest();

// Quem chama /api/mcp: a gateway do OpenClaw (AGENT_API_TOKEN, aluno identificado pelo telefone) ou a skill da Alexa
// (ALEXA_AGENT_TOKEN, aluno identificado pelo access do codigo de 6 digitos). O token define o canal.
export async function authenticateGateway(request: Request): Promise<GatewayAuth> {
  const tokens: Array<[AgentChannel, string]> = [
    ["whatsapp", process.env.AGENT_API_TOKEN ?? ""],
    ["alexa", process.env.ALEXA_AGENT_TOKEN ?? ""],
  ];
  const configured = tokens.filter(([, token]) => token.length >= MIN_TOKEN_LENGTH);

  if (!configured.length) return { ok: false, status: 503, error: "Agent API not configured" };

  const sent = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1] ?? "";
  const channel = configured.find(([, token]) => timingSafeEqual(digest(sent), digest(token)))?.[0];

  if (!channel) return { ok: false, status: 401, error: "Unauthorized" };

  const bucket = channel === "alexa" ? "agent-mcp:alexa" : "agent-mcp";

  if (!(await hitGlobal(bucket, MAX_CALLS_PER_MINUTE, 60_000))) return { ok: false, status: 429, error: "Too many requests" };

  return { ok: true, channel };
}
