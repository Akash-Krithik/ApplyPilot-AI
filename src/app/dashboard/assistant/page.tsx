import { auth } from "@/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { whatsappConfigured } from "@/modules/whatsapp/whatsapp.service";
import { Chat, type ChatItem } from "./chat";
import { WhatsAppCard } from "./whatsapp-card";

export default async function AssistantPage() {
  const session = await auth();
  const userId = session!.user.id;
  const [rows, contact] = await Promise.all([
    db.chatMessage.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 40 }),
    db.whatsAppContact.findUnique({ where: { userId }, select: { phone: true, verifiedAt: true } }),
  ]);
  const initial: ChatItem[] = rows.reverse().map((r) => ({
    id: r.id,
    role: r.role === "assistant" ? "assistant" : "user",
    body: r.body,
    channel: r.channel,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Assistant</h1>
        <p className="mt-1 text-sm opacity-70">
          Ask in plain words. It can search your companies, show jobs you qualify for, tailor your resume and
          track applications. It never applies on your behalf.
        </p>
      </div>
      <Chat initial={initial} />
      <WhatsAppCard
        configured={whatsappConfigured()}
        linkedPhone={contact?.verifiedAt ? contact.phone : null}
        businessNumber={env.WHATSAPP_BUSINESS_NUMBER?.replace(/\D/g, "") || null}
      />
    </div>
  );
}
