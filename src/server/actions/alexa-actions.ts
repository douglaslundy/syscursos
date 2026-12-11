"use server";

import { revalidatePath } from "next/cache";

import { deleteAlexaCode, generateAlexaCode } from "@/server/services/alexa-access-service";

export async function generateAlexaCodeAction() {
  const result = await generateAlexaCode();
  revalidatePath("/app/me");

  return result;
}

export async function deleteAlexaCodeAction() {
  await deleteAlexaCode();
  revalidatePath("/app/me");
}
