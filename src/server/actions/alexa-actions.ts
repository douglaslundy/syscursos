"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import { deleteAlexaCode, generateAlexaCode, setAlexaCourseReview } from "@/server/services/alexa-access-service";

export async function generateAlexaCodeAction() {
  const result = await generateAlexaCode();
  revalidatePath("/app/me");

  return result;
}

export async function deleteAlexaCodeAction() {
  await deleteAlexaCode();
  revalidatePath("/app/me");
}

export async function setAlexaCourseReviewAction(courseId: string, enabled: boolean) {
  await setAlexaCourseReview(z.string().uuid().parse(courseId), z.boolean().parse(enabled));
  revalidatePath("/app/me");
}
