"use client";

import {
  useEffect,
  useRef,
  type Dispatch,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  type SetStateAction,
} from "react";
import { MAX_MESSAGE_LENGTH, type ChatMessage } from "@/lib/chat";

interface ChatPanelProps {
  messages: ChatMessage[];
  pending: boolean;
  error: string | null;
  /** The message being typed. DocumentCreator owns it so a click in the agreement can fill it. */
  draft: string;
  onDraftChange: Dispatch<SetStateAction<string>>;
  onSend: () => void;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  /** Shown under the conversation, e.g. a button to switch to a suggested document. */
  action?: ReactNode;
}

/** The conversation with the assistant. DocumentCreator sends the messages. */
export function ChatPanel({
  messages,
  pending,
  error,
  draft,
  onDraftChange,
  onSend,
  inputRef,
  action,
}: ChatPanelProps) {
  const logRef = useRef<HTMLDivElement>(null);

  // Keep the newest message in view.
  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, pending, error, action]);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSend();
  };

  // Enter sends; Shift+Enter starts a new line.
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      onSend();
    }
  };

  return (
    // On phones the panel fits under the header, tabs and intro text.
    <div className="flex h-[calc(100dvh-19rem)] min-h-[16rem] flex-col overflow-hidden rounded-xl border border-stone-200 bg-white shadow-xs lg:h-full">
      <div
        ref={logRef}
        role="log"
        aria-live="polite"
        aria-label="Conversation"
        tabIndex={0}
        className="flex flex-1 flex-col gap-3 overflow-y-auto p-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-indigo-600"
      >
        {messages.map((message, i) => (
          <Bubble key={i} message={message} />
        ))}
        {pending && (
          <p className="self-start rounded-2xl rounded-bl-sm bg-stone-100 px-3.5 py-2 text-sm text-stone-600">
            <span className="sr-only">Assistant: </span>Thinking…
          </p>
        )}
        {!pending && action}
      </div>

      {error && (
        <p role="alert" className="border-t border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">
          {error}
        </p>
      )}

      <form onSubmit={onSubmit} className="flex items-end gap-2 border-t border-stone-200 p-3">
        <label htmlFor="chat-input" className="sr-only">
          Message to the assistant
        </label>
        <textarea
          id="chat-input"
          ref={inputRef}
          rows={2}
          maxLength={MAX_MESSAGE_LENGTH}
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Type your answer…"
          className="min-h-11 flex-1 resize-none rounded-lg border border-stone-300 px-3 py-2 text-sm leading-relaxed text-stone-900 placeholder:text-stone-500 focus:border-indigo-600 focus:outline-2 focus:outline-indigo-600/30"
        />
        <button
          type="submit"
          disabled={pending || !draft.trim()}
          className="h-11 rounded-lg bg-[#753991] px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#5f2d76] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#753991] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  );
}

/** One message, shown as plain text: nothing in it is ever treated as HTML. */
function Bubble({ message }: { message: ChatMessage }) {
  const mine = message.role === "user";
  return (
    <p
      className={
        "max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2 text-sm leading-relaxed " +
        (mine
          ? "self-end rounded-br-sm bg-stone-900 text-white"
          : "self-start rounded-bl-sm bg-stone-100 text-stone-900")
      }
    >
      <span className="sr-only">{mine ? "You: " : "Assistant: "}</span>
      {message.content}
    </p>
  );
}
