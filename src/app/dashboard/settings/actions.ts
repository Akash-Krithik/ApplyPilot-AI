"use server";

import { signOut } from "@/auth";
import { requireUserId } from "@/modules/auth/session";
import { deleteAccount } from "@/modules/account/account.service";
import { logger } from "@/lib/logger";

export async function deleteAccountAction(confirmText: string): Promise<{ error: string } | void> {
  if (confirmText.trim() !== "DELETE") return { error: 'Type DELETE to confirm.' };
  try {
    const userId = await requireUserId();
    await deleteAccount(userId);
  } catch (err) {
    logger.error("deleteAccountAction failed", { error: String(err) });
    return { error: err instanceof Error ? err.message : "Couldn't delete the account." };
  }
  await signOut({ redirectTo: "/?deleted=1" }); // throws a redirect; must be outside try
}
