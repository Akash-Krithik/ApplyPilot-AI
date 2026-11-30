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
  | { kind: "working"; percent: number } // percent < 100 = uploading; 100 = analyzing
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
      setState({ kind: "working", percent: 0 });
      try {
        const body = new FormData();
        body.append("file", file);
        // XHR (not fetch) so we can report upload progress.
        const { ok, data } = await new Promise<{ ok: boolean; data: { error?: string; resumeId: string; analysis: ResumeAnalysisResult } }>(
          (resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open("POST", "/api/resume/analyze");
            xhr.upload.onprogress = (e) => {
              if (e.lengthComputable) {
                setState({ kind: "working", percent: Math.min(99, Math.round((e.loaded / e.total) * 100)) });
              }
            };
            xhr.upload.onload = () => setState({ kind: "working", percent: 100 });
            xhr.onload = () => {
              try {
                resolve({ ok: xhr.status >= 200 && xhr.status < 300, data: JSON.parse(xhr.responseText) });
              } catch {
                reject(new Error("Unexpected server response."));
              }
            };
            xhr.onerror = () => reject(new Error("Network error. Check your connection and try again."));
            xhr.send(body);
          },
        );
        if (!ok) throw new Error(data.error ?? "Analysis failed");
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
        {state.kind === "working" ? (
          <div className="w-full max-w-sm space-y-2">
            <p className="text-sm">
              {state.percent < 100 ? `Uploading ${fileName}… ${state.percent}%` : `Analyzing ${fileName}…`}
            </p>
            <div className="h-1.5 overflow-hidden rounded-full bg-current/10" role="progressbar" aria-valuenow={state.percent} aria-valuemin={0} aria-valuemax={100}>
              <div
                className={`h-full rounded-full bg-current/70 transition-all ${state.percent === 100 ? "animate-pulse" : ""}`}
                style={{ width: `${state.percent}%` }}
              />
            </div>
          </div>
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
