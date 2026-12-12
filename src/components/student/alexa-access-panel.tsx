"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { deleteAlexaCodeAction, generateAlexaCodeAction, setAlexaCourseReviewAction } from "@/server/actions/alexa-actions";

type AlexaAccessPanelProps = { active: boolean; createdAt: string | null; courses?: Array<{ courseId: string; title: string; enabled: boolean }> };

const buttonClass = "rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60";

export function AlexaAccessPanel({ active, createdAt, courses = [] }: AlexaAccessPanelProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [code, setCode] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const hasCode = active || code !== null;

  const run = (task: () => Promise<void>) =>
    startTransition(async () => {
      try {
        setFailed(false);
        await task();
        router.refresh();
      } catch {
        setFailed(true);
      }
    });

  return (
    <div className="mt-6 grid max-w-2xl gap-3 rounded-md border bg-background p-4">
      <h2 className="text-base font-semibold">Estudar pela Alexa</h2>
      <p className="text-sm text-muted-foreground">
        Gere um codigo de 6 numeros e diga &quot;Alexa, abrir hora de estudar&quot;. A Alexa pede o codigo no primeiro uso de cada dia. Renovar ou excluir desconecta a Alexa na hora.
      </p>
      {code ? (
        <>
          <p className="rounded-md border px-3 py-2 text-center font-mono text-2xl tracking-widest" data-testid="alexa-code">
            {code}
          </p>
          <p className="text-sm font-medium">Anote: ele nao sera mostrado de novo.</p>
        </>
      ) : active && createdAt ? (
        <p className="text-sm text-muted-foreground">Codigo ativo desde {new Date(createdAt).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}.</p>
      ) : null}
      <button className={buttonClass} disabled={pending} onClick={() => run(async () => setCode((await generateAlexaCodeAction()).code))} type="button">
        {hasCode ? "Renovar codigo" : "Gerar codigo"}
      </button>
      {hasCode ? (
        <button
          className="rounded-md border px-4 py-2 text-sm font-medium disabled:opacity-60"
          disabled={pending}
          onClick={() =>
            run(async () => {
              await deleteAlexaCodeAction();
              setCode(null);
            })
          }
          type="button"
        >
          Excluir
        </button>
      ) : null}
      {courses.length > 0 ? (
        <fieldset className="grid gap-2 border-t pt-3" disabled={pending}>
          <legend className="text-sm font-medium">Cursos na revisão da Alexa</legend>
          <p className="text-sm text-muted-foreground">Desmarque os cursos que a Alexa não deve oferecer em quiz e revisão.</p>
          {courses.map((course) => (
            <label className="flex items-center gap-2 text-sm" key={course.courseId}>
              <input defaultChecked={course.enabled} onChange={(event) => run(() => setAlexaCourseReviewAction(course.courseId, event.target.checked))} type="checkbox" />
              {course.title}
            </label>
          ))}
        </fieldset>
      ) : null}
      {failed ? <p className="text-sm text-danger">Nao foi possivel concluir. Tente novamente.</p> : null}
    </div>
  );
}
