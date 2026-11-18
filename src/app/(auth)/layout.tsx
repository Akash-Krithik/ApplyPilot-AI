import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-16">
      <div className="mb-8 text-center">
        <Link href="/" className="text-2xl font-bold tracking-tight">
          ApplyPilot&nbsp;AI
        </Link>
      </div>
      {children}
    </main>
  );
}
