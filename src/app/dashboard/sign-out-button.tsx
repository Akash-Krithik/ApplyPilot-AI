import { signOut } from "@/auth";

/** Server-action sign-out button. */
export function SignOutButton() {
  return (
    <form
      action={async () => {
        "use server";
        await signOut({ redirectTo: "/login" });
      }}
    >
      <button type="submit" className="text-sm underline opacity-70 hover:opacity-100">
        Sign out
      </button>
    </form>
  );
}
