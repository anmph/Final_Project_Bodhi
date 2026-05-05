"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import NavBar from "@/components/NavBar";
import ChatSubNav from "@/components/ChatSubNav";

type ChatNavCtx = { setRightSlot: (node: ReactNode | null) => void };

const ChatNavSlotContext = createContext<ChatNavCtx | null>(null);

export function useChatNavRightSlot() {
  return useContext(ChatNavSlotContext);
}

export default function ChatLayoutShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [rightSlot, setRightSlotState] = useState<ReactNode>(null);
  const setRightSlot = useCallback((node: ReactNode | null) => {
    setRightSlotState(node);
  }, []);

  const value = useMemo(() => ({ setRightSlot }), [setRightSlot]);

  const showConverseExtras = pathname === "/chat";

  return (
    <ChatNavSlotContext.Provider value={value}>
      <div
        className="relative z-10 max-w-[680px] mx-auto px-4 sm:px-6 min-h-screen flex flex-col"
        style={{ paddingTop: 24, paddingBottom: 24 }}
      >
        <NavBar rightSlot={showConverseExtras ? rightSlot : undefined} />
        <ChatSubNav />
        <div className="flex-1 flex flex-col min-h-0">{children}</div>
      </div>
    </ChatNavSlotContext.Provider>
  );
}
