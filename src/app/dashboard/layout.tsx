import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/auth";
import { SignOutButton } from "./sign-out-button";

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
      <header className="flex items-center justify-between border-b border-current/10 px-6 py-4 print:hidden">
        <div className="flex items-center gap-6">
          <Link href="/dashboard" className="font-semibold">
            ApplyPilot&nbsp;AI
          </Link>
          <nav className="flex items-center gap-4 text-sm opacity-80">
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
          </nav>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <span className="opacity-70">{session.user.email}</span>
          <SignOutButton />
        </div>
      </header>
      <div className="mx-auto max-w-4xl px-6 py-10">{children}</div>
    </div>
  );
}
