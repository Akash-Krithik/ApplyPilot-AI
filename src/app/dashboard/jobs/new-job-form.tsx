"use client";

import { useActionState } from "react";
import { createJobAction, type FormState } from "./actions";

const SAMPLE = `Senior Backend Engineer — Payments
We're hiring a backend engineer to build and scale our payments platform.

Requirements:
- 4+ years building production services in Java or Kotlin
- Strong PostgreSQL and SQL skills
- Docker and CI/CD experience
- Designing REST APIs

Nice to have:
- Kubernetes, Terraform, Kafka`;

export function NewJobForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createJobAction, {
    error: null,
  });

  const field =
    "w-full rounded-md border border-current/20 bg-transparent px-3 py-2 text-sm focus:border-current/50 focus:outline-none";

  return (
    <form action={action} className="space-y-4 rounded-lg border border-current/10 p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="opacity-70">Job title (optional)</span>
          <input id="job-title" name="title" className={field} placeholder="Read from the posting if empty" />
        </label>
        <label className="space-y-1 text-sm">
          <span className="opacity-70">Company (optional)</span>
          <input id="job-company" name="company" className={field} />
        </label>
      </div>
      <label className="block space-y-1 text-sm">
        <span className="flex items-center justify-between">
          <span className="opacity-70">Job description</span>
          <button
            type="button"
            className="text-xs underline opacity-60 hover:opacity-100"
            onClick={(e) => {
              const ta = e.currentTarget.closest("form")?.querySelector("textarea");
              if (ta) ta.value = SAMPLE;
            }}
          >
            Use a sample posting
          </button>
        </span>
        <textarea
          id="job-description"
          name="description"
          required
          rows={10}
          className={`${field} font-mono text-xs leading-relaxed`}
          placeholder="Paste the full job posting here…"
        />
      </label>

      {state.error && (
        <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded-md px-4 py-2 text-sm font-medium disabled:opacity-60"
        style={{ background: "var(--foreground)", color: "var(--background)" }}
      >
        {pending ? "Reading the posting…" : "Check my match"}
      </button>
    </form>
  );
}
