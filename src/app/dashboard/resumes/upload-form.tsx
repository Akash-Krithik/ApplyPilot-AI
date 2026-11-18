"use client";

import { useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { ResumeAnalysisResult } from "@/modules/resume/resume.types";
import { AnalysisView } from "./analysis-view";

const ACCEPT = ".pdf,.docx,.txt";
const ACCEPT_MIME = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
]);
const MAX_BYTES = 8 * 1024 * 1024; // 8 MB

type State =
  | { kind: "idle" }
  | { kind: "working" }
  | { kind: "done"; resumeId: string; analysis: ResumeAnalysisResult }
  | { kind: "error"; message: string };

export function UploadForm() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<State>({ kind: "idle" });
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);

  const submit = useCallback(
    async (file: File) => {
      if (!ACCEPT_MIME.has(file.type)) {
        setState({ kind: "error", message: "Unsupported file. Use PDF, DOCX, or TXT." });
        return;
      }
      if (file.size > MAX_BYTES) {
        setState({ kind: "error", message: "File too large (max 8 MB)." });
        return;
      }
      setFileName(file.name);
      setState({ kind: "working" });
      try {
        const body = new FormData();
        body.append("file", file);
        const res = await fetch("/api/resume/analyze", { method: "POST", body });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Analysis failed");
        setState({ kind: "done", resumeId: data.resumeId, analysis: data.analysis });
        router.refresh(); // update the resume list
      } catch (err) {
        setState({
          kind: "error",
          message: err instanceof Error ? err.message : "Analysis failed",
        });
      }
    },
    [router],
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file) void submit(file);
    },
    [submit],
  );

  const working = state.kind === "working";

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => !working && inputRef.current?.click()}
        role="button"
        tabIndex={0}
        aria-disabled={working}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-10 text-center transition ${
          dragging ? "border-current/60 bg-current/5" : "border-current/20"
        } ${working ? "pointer-events-none opacity-60" : "hover:border-current/40"}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="hidden"
          disabled={working}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void submit(file);
          }}
        />
        {working ? (
          <p className="text-sm">Analyzing {fileName}…</p>
        ) : (
          <>
            <p className="text-sm font-medium">Drop your resume here, or click to browse</p>
            <p className="mt-1 text-xs opacity-60">PDF, DOCX, or TXT · up to 8 MB</p>
          </>
        )}
      </div>

      {state.kind === "error" && (
        <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">
          {state.message}
        </p>
      )}

      {state.kind === "done" && (
        <div className="space-y-4 rounded-lg border border-current/10 p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium">Analysis complete</h2>
            <Link
              href={`/dashboard/resumes/${state.resumeId}`}
              className="text-sm underline opacity-70 hover:opacity-100"
            >
              Open full view
            </Link>
          </div>
          <AnalysisView analysis={state.analysis} />
        </div>
      )}
    </div>
  );
}
