import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/auth";
import { SignOutButton } from "./sign-out-button";
import { isOwnerEmail } from "@/modules/plans/entitlements";

/**
 * Protected dashboard shell. Middleware already guards `/dashboard/*`; this is a
 * defense-in-depth check and also gives us the session for the header.
 */
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  return (
    <div className="min-h-screen">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-current/10 px-4 py-3 sm:px-6 sm:py-4 print:hidden">
        <div className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-2">
          <Link href="/dashboard" className="font-semibold">
            ApplyPilot&nbsp;AI
          </Link>
          <nav className="-mx-1 flex items-center gap-4 overflow-x-auto px-1 text-sm whitespace-nowrap opacity-80">
            <Link href="/dashboard/assistant" className="hover:opacity-100">
              Assistant
            </Link>
            <Link href="/dashboard/resumes" className="hover:opacity-100">
              Resumes
            </Link>
            <Link href="/dashboard/jobs" className="hover:opacity-100">
              Jobs
            </Link>
            <Link href="/dashboard/applications" className="hover:opacity-100">
              Applications
            </Link>
            <Link href="/dashboard/settings" className="hover:opacity-100">
              Settings
            </Link>
            {isOwnerEmail(session.user.email) && (
              <Link href="/dashboard/admin" className="hover:opacity-100">
                Owner
              </Link>
            )}
          </nav>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <span className="hidden opacity-70 sm:inline">{session.user.email}</span>
          <SignOutButton />
        </div>
      </header>
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">{children}</div>
    </div>
  );
}
