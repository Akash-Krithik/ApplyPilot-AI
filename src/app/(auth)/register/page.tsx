"use client";

import { useActionState } from "react";
import Link from "next/link";
import { registerAction, type FormState } from "../actions";

export default function RegisterPage() {
  const [state, action, pending] = useActionState<FormState, FormData>(
    registerAction,
    {},
  );

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">Create your account</h1>
        <p className="text-sm opacity-70">Start analyzing your resume in minutes.</p>
      </div>

      {state.error && (
        <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
          {state.error}
        </p>
      )}

      <form action={action} className="space-y-4">
        <Field label="Name" name="name" type="text" autoComplete="name" />
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
        />
        <p className="text-xs opacity-60">
          At least 8 characters, with upper- and lower-case letters and a number.
        </p>
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-md px-4 py-2 text-sm font-medium disabled:opacity-50"
          style={{ background: "var(--foreground)", color: "var(--background)" }}
        >
          {pending ? "Creating account…" : "Create account"}
        </button>
      </form>

      <p className="text-center text-sm opacity-70">
        Already have an account?{" "}
        <Link href="/login" className="underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}

function Field(props: {
  label: string;
  name: string;
  type: string;
  required?: boolean;
  autoComplete?: string;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium">{props.label}</span>
      <input
        name={props.name}
        type={props.type}
        required={props.required}
        autoComplete={props.autoComplete}
        className="w-full rounded-md border border-current/20 bg-transparent px-3 py-2 text-sm outline-none focus:border-current/50"
      />
    </label>
  );
}
