import Link from "next/link";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { DeleteAccount } from "./delete-account";

export default async function SettingsPage() {
  const session = await auth();
  const userId = session!.user.id;
  const [user, sub, gmail] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { email: true, name: true, createdAt: true } }),
    db.subscription.findUnique({ where: { userId } }),
    db.gmailConnection.findUnique({ where: { userId }, select: { email: true } }),
  ]);

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <section className="space-y-2 rounded-lg border border-current/10 p-6 text-sm">
        <h2 className="text-lg font-medium">Account</h2>
        <p>
          <span className="opacity-60">Email:</span> {user?.email}
        </p>
        <p>
          <span className="opacity-60">Plan:</span> {sub?.plan ?? "FREE"} ·{" "}
          <Link href="/dashboard/billing" className="underline">
            Manage plan
          </Link>
        </p>
        <p>
          <span className="opacity-60">Gmail:</span> {gmail ? `connected (${gmail.email})` : "not connected"} ·{" "}
          <Link href="/dashboard/jobs/sources#gmail" className="underline">
            Manage
          </Link>
        </p>
        <p className="opacity-60">Member since {user?.createdAt.toLocaleDateString()}</p>
      </section>

      <section className="space-y-3 rounded-lg border border-current/10 p-6">
        <h2 className="text-lg font-medium">Your data</h2>
        <p className="text-sm opacity-70">
          Download a copy of everything ApplyPilot stores about you: resumes, analyses, jobs, applications
          and settings. Passwords and Gmail tokens are never included.
        </p>
        <a href="/api/account/export" className="inline-block rounded-md border border-current/30 px-4 py-2 text-sm hover:bg-current/10">
          Download my data (JSON)
        </a>
      </section>

      <section className="space-y-3 rounded-lg border border-red-500/20 p-6">
        <h2 className="text-lg font-medium">Delete account</h2>
        <DeleteAccount />
      </section>
    </div>
  );
}
