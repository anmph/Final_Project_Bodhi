import ChatLayoutShell from "@/components/ChatLayoutShell";

export default function ChatLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ChatLayoutShell>{children}</ChatLayoutShell>;
}
