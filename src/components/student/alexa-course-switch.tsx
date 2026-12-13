"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { setAlexaCourseReviewAction } from "@/server/actions/alexa-actions";
import { cn } from "@/lib/utils";

type AlexaCourseSwitchProps = { courseId: string; enabled: boolean };

export function AlexaCourseSwitch({ courseId, enabled }: AlexaCourseSwitchProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [checked, setChecked] = useState(enabled);
  const [failed, setFailed] = useState(false);

  const toggle = () => {
    const next = !checked;

    setChecked(next);
    setFailed(false);
    startTransition(async () => {
      try {
        await setAlexaCourseReviewAction(courseId, next);
        router.refresh();
      } catch {
        setChecked(!next);
        setFailed(true);
      }
    });
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-3 rounded-md border border-stroke-subtle px-3 py-2">
        <button
          aria-checked={checked}
          aria-label="Aparecer na Alexa"
          className={cn(
            "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-60",
            checked ? "bg-brand-primary" : "bg-surface-hover",
          )}
          disabled={pending}
          onClick={toggle}
          role="switch"
          type="button"
        >
          <span className={cn("inline-block h-5 w-5 rounded-full bg-white transition-transform", checked ? "translate-x-5" : "translate-x-0.5")} />
        </button>
        <span className="text-sm font-medium text-copy-secondary">Aparecer na Alexa</span>
      </div>
      {failed ? <p className="text-sm text-danger">Nao foi possivel salvar. Tente novamente.</p> : null}
    </div>
  );
}
