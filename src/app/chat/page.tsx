"use client";

import { useState, useRef, useEffect, useCallback, Suspense } from "react";
import ReactMarkdown from "react-markdown";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import MonkCharacter, { MonkMood } from "@/components/monk/MonkCharacter";
import ChatInput from "@/components/ChatInput";
import DailyWisdom from "@/components/DailyWisdom";
import AuthGate from "@/components/auth/AuthGate";
import { useChatNavRightSlot } from "@/components/ChatLayoutShell";

interface Message {
  role: "user" | "assistant";
  content: string;
}

interface ServerChatSession {
  _id: string;
  character: "buddha" | "avalokiteshvara" | "bodhidharma" | null;
  messages: { role: string; content: string; timestamp?: string }[];
  createdAt?: string;
  updatedAt?: string;
}

const GREETING =
  "Welcome. I'm Bodhi, your companion on the path. Ask me anything about Buddhist teachings, meditation, or finding peace in daily life.";

function getMood(
  isLoading: boolean,
  isStreaming: boolean,
  hasMessages: boolean,
  isNewSession: boolean
): MonkMood {
  if (isNewSession) return "greeting";
  if (isLoading && !isStreaming) return "thinking";
  if (isStreaming) return "speaking";
  if (!hasMessages) return "curious";
  return "happy";
}

function previewFromMessages(messages: ServerChatSession["messages"]) {
  const firstUser = messages.find((m) => m.role === "user");
  if (firstUser?.content) {
    return firstUser.content.length > 80
      ? `${firstUser.content.slice(0, 80)}…`
      : firstUser.content;
  }
  return "New conversation";
}

function ChatSuspenseFallback() {
  return (
    <div
      className="flex-1 flex flex-col items-center justify-center gap-2 min-h-[40vh]"
      style={{ color: "#8F8A81" }}
    >
      <p className="animate-pulse">Loading…</p>
    </div>
  );
}

export default function ChatPage() {
  return (
    <AuthGate message="Sign in with Google to converse with Bodhi and save your conversation history.">
      <Suspense fallback={<ChatSuspenseFallback />}>
        <ChatPageInner />
      </Suspense>
    </AuthGate>
  );
}

function ChatPageInner() {
  const searchParams = useSearchParams();
  const { status: authStatus } = useSession();
  const chatNav = useChatNavRightSlot();

  // serverSessionIdRef tracks the MongoDB _id for the active chat so subsequent
  // turns keep updating the same ChatSession document.
  const serverSessionIdRef = useRef<string | null>(null);

  const [sessions, setSessions] = useState<ServerChatSession[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(true);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [history, setHistory] = useState<Message[]>([]);
  const [currentResponse, setCurrentResponse] = useState<string>(GREETING);
  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isNewSession, setIsNewSession] = useState(true);
  const historyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timeoutId = setTimeout(() => setIsNewSession(false), 2000);
    return () => clearTimeout(timeoutId);
  }, []);

  const scrollHistoryToBottom = useCallback(() => {
    if (historyRef.current) {
      historyRef.current.scrollTop = historyRef.current.scrollHeight;
    }
  }, []);

  useEffect(() => {
    scrollHistoryToBottom();
  }, [history, currentResponse, isLoading, isStreaming, scrollHistoryToBottom]);

  const mood = getMood(
    isLoading,
    isStreaming,
    history.length > 0,
    isNewSession
  );

  const refreshSessions = useCallback(async () => {
    if (authStatus !== "authenticated") return;
    try {
      const res = await fetch("/api/chat/history", { cache: "no-store" });
      if (!res.ok) return;
      const data: { sessions: ServerChatSession[] } = await res.json();
      setSessions(data.sessions ?? []);
    } catch {
      // Silent fail — chat still works, just the drawer may be stale.
    } finally {
      setIsHistoryLoading(false);
    }
  }, [authStatus]);

  useEffect(() => {
    void refreshSessions();
  }, [refreshSessions]);

  useEffect(() => {
    if (!chatNav) return;
    chatNav.setRightSlot(
      <button
        type="button"
        onClick={() => setIsHistoryOpen(true)}
        className="px-3 py-1.5 rounded-full text-[0.78rem]"
        style={{
          backgroundColor: "#242424",
          border: "1px solid #3A3A3A",
          color: "#D4CFC7",
        }}
      >
        History
      </button>
    );
    return () => chatNav.setRightSlot(null);
  }, [chatNav]);

  // Shared streaming helper: POSTs to /api/chat, consumes the stream, and
  // captures the returned X-Session-Id so follow-up turns update the same
  // ChatSession record in Mongo.
  //
  // Includes a 25-second timeout on the initial fetch and one automatic
  // retry so transient network blips or cold-start delays don't surface
  // as permanent failures.
  const streamChatResponse = useCallback(
    async (
      payloadMessages: Message[],
      options: {
        systemPrompt?: string;
        character?: ServerChatSession["character"];
        onStreamStart?: () => void;
        onDelta?: (assistantSoFar: string) => void;
      }
    ): Promise<string> => {
      const MAX_ATTEMPTS = 2;
      const FETCH_TIMEOUT_MS = 25_000;
      const RETRY_DELAY_MS = 1_500;

      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        const abortController = new AbortController();
        const timeoutId = setTimeout(
          () => abortController.abort(),
          FETCH_TIMEOUT_MS
        );

        try {
          const res = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              messages: payloadMessages,
              systemPrompt: options.systemPrompt,
              sessionId: serverSessionIdRef.current ?? undefined,
              character: options.character ?? null,
            }),
            signal: abortController.signal,
          });

          clearTimeout(timeoutId);

          if (!res.ok) {
            if (attempt < MAX_ATTEMPTS) {
              await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
              options.onDelta?.("");
              continue;
            }
            throw new Error("API error");
          }

          const sessionIdHeader = res.headers.get("x-session-id");
          if (sessionIdHeader) {
            serverSessionIdRef.current = sessionIdHeader;
          }

          const reader = res.body?.getReader();
          if (!reader) throw new Error("No reader");

          const decoder = new TextDecoder();
          let buffer = "";
          let preambleParsed = false;
          let assistantContent = "";

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });

            if (!preambleParsed) {
              const sep = buffer.indexOf("---STREAM---\n");
              if (sep !== -1) {
                buffer = buffer.slice(sep + "---STREAM---\n".length);
                preambleParsed = true;
                options.onStreamStart?.();
              } else {
                continue;
              }
            }

            assistantContent += buffer;
            buffer = "";
            options.onDelta?.(assistantContent);
          }

          return assistantContent;
        } catch (error) {
          clearTimeout(timeoutId);

          // On last attempt, throw so the caller shows the fallback message.
          if (attempt >= MAX_ATTEMPTS) throw error;

          // Otherwise wait briefly and retry.
          await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
          options.onDelta?.("");
        }
      }

      // Should never reach here, but satisfies TypeScript.
      throw new Error("All retry attempts failed");
    },
    []
  );

  const handleSend = async (content: string) => {
    const newHistory: Message[] = [...history, { role: "user", content }];
    setHistory(newHistory);
    setCurrentResponse("");
    setIsLoading(true);
    setIsStreaming(false);

    try {
      const assistantContent = await streamChatResponse(newHistory, {
        character: null,
        onStreamStart: () => setIsStreaming(true),
        onDelta: (soFar) => setCurrentResponse(soFar),
      });

      const finalized: Message[] = [
        ...newHistory,
        { role: "assistant", content: assistantContent },
      ];
      setHistory(finalized);
      setCurrentResponse("");
      void refreshSessions();
    } catch {
      const fallback =
        "I'm sorry, I wasn't able to respond just now. Please try again.";
      setCurrentResponse(fallback);
      setHistory([
        ...newHistory,
        { role: "assistant", content: fallback },
      ]);
      // Don't refresh on error — the server didn't persist a finished session.
    } finally {
      setIsLoading(false);
      setIsStreaming(false);
    }
  };

  const startNewChat = useCallback(() => {
    serverSessionIdRef.current = null;
    setHistory([]);
    setCurrentResponse(GREETING);
    setIsLoading(false);
    setIsStreaming(false);
    setIsHistoryOpen(false);
  }, []);

  const loadConversation = useCallback((serverSession: ServerChatSession) => {
    serverSessionIdRef.current = serverSession._id;
    const normalized: Message[] = serverSession.messages.map((m) => ({
      role: m.role === "user" ? "user" : "assistant",
      content: m.content,
    }));
    setHistory(normalized);
    setCurrentResponse(GREETING);
    setIsHistoryOpen(false);
    setIsLoading(false);
    setIsStreaming(false);
  }, []);

  const hasUserMessages = history.some((message) => message.role === "user");
  const isConversationState = hasUserMessages;
  const prefillQuestion = searchParams.get("question") ?? "";

  const displayedMessages: Array<
    Message & { key: string; isStreaming?: boolean; isThinking?: boolean }
  > = [
    { role: "assistant", content: GREETING, key: "greeting" },
    ...history.map((message, index) => ({
      ...message,
      key: `history-${index}`,
    })),
  ];

  if (isConversationState && isLoading && !isStreaming) {
    displayedMessages.push({
      role: "assistant",
      content: "",
      key: "assistant-thinking",
      isThinking: true,
    });
  }

  if (isConversationState && isStreaming) {
    displayedMessages.push({
      role: "assistant",
      content: currentResponse,
      key: "assistant-streaming",
      isStreaming: true,
    });
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 w-full">
      {isHistoryOpen && (
        <>
          <button
            type="button"
            aria-label="Close history drawer"
            className="fixed inset-0 z-20"
            style={{ backgroundColor: "rgba(0, 0, 0, 0.45)" }}
            onClick={() => setIsHistoryOpen(false)}
          />
          <aside
            className="fixed top-0 right-0 z-30 h-full w-[min(90vw,360px)] p-4"
            style={{
              backgroundColor: "#1F1F1F",
              borderLeft: "1px solid #303030",
              boxShadow: "-8px 0 26px rgba(0,0,0,0.35)",
            }}
          >
            <div className="flex items-center justify-between mb-4">
              <h2
                style={{
                  color: "#F0EDE6",
                  fontSize: "0.95rem",
                  fontWeight: 600,
                }}
              >
                History
              </h2>
              <button
                type="button"
                onClick={() => setIsHistoryOpen(false)}
                className="px-2 py-1 rounded-md"
                style={{ color: "#A8A49C", border: "1px solid #3A3A3A" }}
              >
                Close
              </button>
            </div>
            <button
              type="button"
              onClick={startNewChat}
              className="w-full rounded-[12px] py-2.5 mb-4"
              style={{
                backgroundColor: "#C8A96E",
                color: "#1A1A1A",
                fontWeight: 600,
              }}
            >
              New conversation
            </button>
            <div className="space-y-2 max-h-[calc(100vh-170px)] overflow-y-auto pr-1">
              {isHistoryLoading ? (
                <p
                  className="animate-pulse"
                  style={{ color: "#8F8A81", fontSize: "0.82rem" }}
                >
                  Loading your conversations…
                </p>
              ) : sessions.length === 0 ? (
                <p
                  style={{
                    color: "#8F8A81",
                    fontSize: "0.82rem",
                    lineHeight: 1.55,
                  }}
                >
                  No saved conversations yet. Send a message to start one — it
                  will appear here next time.
                </p>
              ) : (
                sessions.map((session) => {
                  const isActive =
                    session._id === serverSessionIdRef.current;
                  const stamp = new Date(
                    session.updatedAt ?? session.createdAt ?? Date.now()
                  );
                  return (
                    <button
                      key={session._id}
                      type="button"
                      onClick={() => loadConversation(session)}
                      className="w-full text-left rounded-[12px] px-3 py-2.5 transition-colors"
                      style={{
                        backgroundColor: isActive ? "#2A2A2A" : "#242424",
                        border: `1px solid ${isActive ? "#C8A96E" : "#313131"}`,
                      }}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span
                          style={{
                            color: "#F0EDE6",
                            fontSize: "0.78rem",
                            fontWeight: 600,
                          }}
                        >
                          Converse
                        </span>
                        <span
                          style={{ color: "#8F8A81", fontSize: "0.7rem" }}
                        >
                          {stamp.toLocaleDateString()}
                        </span>
                      </div>
                      <p
                        style={{
                          color: "#C9C3B9",
                          fontSize: "0.75rem",
                          lineHeight: 1.45,
                        }}
                      >
                        {previewFromMessages(session.messages)}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        </>
      )}

      <div ref={historyRef} className="flex-1 overflow-y-auto pr-1">
        <DailyWisdom />
        {!isConversationState ? (
            <div className="flex flex-col items-center justify-center gap-6 py-6">
              <div
                className="w-full max-w-[75%] px-4 py-3 rounded-[16px]"
                style={{
                  backgroundColor: "#242424",
                  border: "1px solid #2A2A2A",
                  color: "#D4CFC7",
                  borderTopLeftRadius: 4,
                  fontFamily: '"DM Sans", sans-serif',
                  fontSize: "0.9375rem",
                  lineHeight: 1.7,
                }}
              >
                <ReactMarkdown
                  components={{
                    p: ({ children }) => (
                      <p
                        style={{
                          margin: 0,
                          marginBottom: "0.45em",
                          whiteSpace: "pre-wrap",
                        }}
                      >
                        {children}
                      </p>
                    ),
                    strong: ({ children }) => (
                      <strong
                        style={{ color: "#F0EDE6", fontWeight: 600 }}
                      >
                        {children}
                      </strong>
                    ),
                    em: ({ children }) => (
                      <em style={{ color: "#D4CFC7", fontStyle: "italic" }}>
                        {children}
                      </em>
                    ),
                  }}
                >
                  {GREETING}
                </ReactMarkdown>
              </div>
            </div>
          ) : (
            <div className="pb-3">
              {displayedMessages.map((msg, index) => {
                const previousRole =
                  index > 0 ? displayedMessages[index - 1].role : null;
                const rowMarginTop =
                  index === 0
                    ? 0
                    : previousRole === "user" && msg.role === "assistant"
                      ? 16
                      : 8;
                const isUser = msg.role === "user";

                return (
                  <div
                    key={msg.key}
                    className={`w-full ${isUser ? "flex justify-end" : "flex items-start gap-2.5"} animate-fade-in`}
                    style={{ marginTop: rowMarginTop }}
                  >
                    {!isUser && (
                      <div
                        className="shrink-0 rounded-full flex items-center justify-center"
                        style={{
                          width: 34,
                          height: 34,
                          backgroundColor: "#2A2A2A",
                          border: "1px solid #3A3A3A",
                        }}
                      >
                        <MonkCharacter mood={msg.isThinking ? "thinking" : "idle"} size={24} headOnly />
                      </div>
                    )}
                    <div
                      className="max-w-[75%] px-4 py-3 rounded-[16px]"
                      style={{
                        backgroundColor: isUser
                          ? "rgba(200, 169, 110, 0.1)"
                          : "#242424",
                        border: isUser
                          ? "1px solid rgba(200, 169, 110, 0.2)"
                          : "1px solid #2A2A2A",
                        color: isUser ? "#F0EDE6" : "#D4CFC7",
                        borderTopRightRadius: isUser ? 4 : 16,
                        borderTopLeftRadius: isUser ? 16 : 4,
                        fontFamily: '"DM Sans", sans-serif',
                        fontSize: "0.9375rem",
                        lineHeight: 1.7,
                        whiteSpace: "pre-wrap",
                      }}
                    >
                      {msg.isThinking ? (
                        <div className="flex items-center gap-2.5">
                          <div className="flex items-center gap-[5px]">
                            {[0, 150, 300].map((delay) => (
                              <span
                                key={delay}
                                className="inline-block rounded-full animate-bounce"
                                style={{
                                  width: 7,
                                  height: 7,
                                  backgroundColor: "#C8A96E",
                                  animationDelay: `${delay}ms`,
                                  animationDuration: "0.8s",
                                }}
                              />
                            ))}
                          </div>
                          <span
                            className="font-display italic animate-pulse"
                            style={{
                              color: "#8F8A81",
                              fontSize: "0.8rem",
                            }}
                          >
                            Bodhi is reflecting…
                          </span>
                        </div>
                      ) : isUser ? (
                        <span>{msg.content}</span>
                      ) : (
                        <>
                          <ReactMarkdown
                            components={{
                              p: ({ children }) => (
                                <p
                                  style={{
                                    margin: 0,
                                    marginBottom: "0.45em",
                                    whiteSpace: "pre-wrap",
                                  }}
                                >
                                  {children}
                                </p>
                              ),
                              strong: ({ children }) => (
                                <strong
                                  style={{
                                    color: "#F0EDE6",
                                    fontWeight: 600,
                                  }}
                                >
                                  {children}
                                </strong>
                              ),
                              em: ({ children }) => (
                                <em
                                  style={{
                                    color: "#D4CFC7",
                                    fontStyle: "italic",
                                  }}
                                >
                                  {children}
                                </em>
                              ),
                              a: ({ href, children }) => (
                                <a
                                  href={href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style={{
                                    color: "#C8A96E",
                                    textDecoration: "underline",
                                    textUnderlineOffset: "2px",
                                  }}
                                >
                                  {children}
                                </a>
                              ),
                              ol: ({ children }) => (
                                <ol
                                  style={{
                                    paddingLeft: "1.2em",
                                    marginBottom: "0.5em",
                                    listStyleType: "decimal",
                                  }}
                                >
                                  {children}
                                </ol>
                              ),
                              ul: ({ children }) => (
                                <ul
                                  style={{
                                    paddingLeft: "1.2em",
                                    marginBottom: "0.5em",
                                    listStyleType: "disc",
                                  }}
                                >
                                  {children}
                                </ul>
                              ),
                              li: ({ children }) => (
                                <li style={{ marginBottom: "0.2em" }}>
                                  {children}
                                </li>
                              ),
                              br: () => <br />,
                            }}
                          >
                            {msg.content}
                          </ReactMarkdown>
                          {msg.isStreaming && (
                            <span
                              className="inline-block w-[2px] h-[1em] ml-[2px] animate-pulse align-middle"
                              style={{
                                backgroundColor: "#C8A96E",
                                verticalAlign: "middle",
                              }}
                            />
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        }
      </div>

      {history.length > 0 && (
        <div
          className="font-display italic text-[0.72rem] opacity-0 transition-opacity"
          style={{
            color: "#6E6A62",
            marginTop: -8,
          }}
        >
          {mood === "thinking"
            ? "reflecting..."
            : mood === "speaking"
              ? "speaking..."
              : ""}
        </div>
      )}

      <div
        className="sticky bottom-0 pt-3 pb-1 backdrop-blur-sm"
        style={{ backgroundColor: "rgba(26, 26, 26, 0.9)" }}
      >
        <ChatInput
          onSend={handleSend}
          isLoading={isLoading}
          initialValue={prefillQuestion}
        />
      </div>
    </div>
  );
}
