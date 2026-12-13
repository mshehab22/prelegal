"use client";

import { useMemo, useRef, useState } from "react";
import { fieldPrompt, GREETING, sendChat, switchMessage, type ChatMessage } from "@/lib/chat";
import {
  buildCoverPage,
  buildDocumentMarkdown,
  documentFileName,
  standardTermsBody,
} from "@/lib/documents/coverPage";
import { loadTerms } from "@/lib/documents/loadTerms";
import {
  countFilledFields,
  NDA_ID,
  requiredFields,
  type DocumentDef,
  type FieldValues,
} from "@/lib/documents/types";
import { buildNdaMarkdown, fillCoverPage, ndaFileName } from "@/lib/nda/fillCoverPage";
import {
  countFilled,
  defaultFormValues,
  REQUIRED_FIELDS,
  type NdaTemplates,
} from "@/lib/nda/types";
import { ChatPanel } from "./ChatPanel";
import { DocumentPreview } from "./DocumentPreview";

type MobileView = "chat" | "preview";

interface DocumentCreatorProps {
  documents: DocumentDef[];
  ndaTemplates: NdaTemplates;
}

/**
 * The document creator: a sticky toolbar, the chat with the assistant on the
 * left and the live document on the right (tabs on small screens).
 *
 * The user can draft any document in `documents`. The Mutual NDA, the
 * default, has its own cover page (lib/nda); every other document gets a
 * generated one (lib/documents) and its Standard Terms are fetched when first
 * opened. Each document keeps its own values, so switching back and forth
 * loses nothing. The preview and the download are built by the same
 * functions, so what the user sees is what they get.
 */
export function DocumentCreator({ documents, ndaTemplates }: DocumentCreatorProps) {
  const [docId, setDocId] = useState(NDA_ID);
  const [ndaValues, setNdaValues] = useState(defaultFormValues);
  const [fieldValues, setFieldValues] = useState<Record<string, FieldValues>>({});
  const [terms, setTerms] = useState<Record<string, string>>({});
  const [termsFailed, setTermsFailed] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([{ role: "assistant", content: GREETING }]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const [mobileView, setMobileView] = useState<MobileView>("chat");
  const [downloaded, setDownloaded] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const byId = (id: string) => documents.find((d) => d.id === id)!;
  const doc = byId(docId);
  const isNda = docId === NDA_ID;
  const fields = useMemo(() => fieldValues[docId] ?? {}, [fieldValues, docId]);

  // Values change once per reply, not per keystroke.
  const coverPage = useMemo(
    () =>
      isNda
        ? fillCoverPage(ndaTemplates.coverPage, ndaValues, { highlight: true })
        : buildCoverPage(doc, fields, { highlight: true }),
    [isNda, ndaTemplates.coverPage, ndaValues, doc, fields],
  );
  const rawTerms = isNda ? ndaTemplates.standardTerms : terms[docId];
  const standardTerms = useMemo(
    () => (rawTerms === undefined ? null : isNda ? rawTerms : standardTermsBody(rawTerms)),
    [rawTerms, isNda],
  );

  const filled = isNda ? countFilled(ndaValues) : countFilledFields(doc, fields);
  const total = isNda ? REQUIRED_FIELDS.length : requiredFields(doc).length;

  /** Shows a document, fetching its Standard Terms the first time. */
  const openDocument = (id: string) => {
    setDocId(id);
    setSuggestion(null);
    setTermsFailed(null);
    if (id === NDA_ID || terms[id]) return;
    loadTerms(byId(id)).then(
      (text) => setTerms((current) => ({ ...current, [id]: text })),
      () => setTermsFailed(id),
    );
  };

  /** The user picked a document: the assistant asks its first question. */
  const pickDocument = (id: string) => {
    if (id === docId) return;
    openDocument(id);
    setMessages((current) => [...current, { role: "assistant", content: switchMessage(byId(id)) }]);
  };

  const send = async () => {
    const text = draft.trim();
    if (!text || pending) return;

    const before = messages;
    const next: ChatMessage[] = [...before, { role: "user", content: text }];
    const sentDoc = docId;
    setMessages(next);
    setDraft("");
    setError(null);
    setSuggestion(null);
    setPending(true);
    try {
      const result = await sendChat(next, { docType: sentDoc, values: ndaValues, fields });
      setMessages([...next, { role: "assistant", content: result.reply }]);
      if (result.docType !== sentDoc) {
        openDocument(result.docType); // A switch fills nothing in.
      } else {
        if (sentDoc === NDA_ID) setNdaValues(result.values);
        else setFieldValues((current) => ({ ...current, [sentDoc]: result.fields }));
        setSuggestion(result.suggestion);
      }
    } catch (e) {
      // Take the message back out and return it to the box, so nothing is
      // lost, unless the user has already typed something new there.
      setMessages(before);
      setDraft((current) => (current.trim() ? current : text));
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPending(false);
    }
  };

  const download = () => {
    if (standardTerms === null) return;
    const markdown = isNda
      ? buildNdaMarkdown(ndaTemplates, ndaValues)
      : buildDocumentMarkdown(doc, fields, terms[docId]);
    const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = isNda ? ndaFileName(ndaValues) : documentFileName(doc, fields);
    document.body.append(link);
    link.click();
    link.remove();
    // Some browsers start the download after click() returns.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2000);
  };

  /** Clicking a value in the preview starts a message asking to change it. */
  const askToChange = (field: string) => {
    const prompt = fieldPrompt(field, isNda ? undefined : doc);
    if (!prompt) return;
    setDraft(prompt);
    setMobileView("chat");
    // Wait a frame so the chat is visible on small screens before focusing.
    requestAnimationFrame(() => {
      const input = inputRef.current;
      input?.focus();
      input?.setSelectionRange(prompt.length, prompt.length);
    });
  };

  const suggested = suggestion ? documents.find((d) => d.id === suggestion) : undefined;

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-stone-200/80 bg-white/85 backdrop-blur-md print:hidden">
        <div className="mx-auto flex h-16 max-w-[90rem] items-center gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Logo />
            <div className="min-w-0">
              <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-stone-500">
                Prelegal
              </p>
              <h1 className="truncate text-[0.9375rem] font-semibold leading-tight text-stone-900">
                {doc.name}
              </h1>
            </div>
          </div>

          <Progress filled={filled} total={total} />

          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-stone-300 bg-white px-3 text-sm font-medium text-stone-800 shadow-xs transition-colors hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <PrintIcon />
              <span className="hidden sm:inline">Print / PDF</span>
              <span className="sr-only sm:hidden">Print or save as PDF</span>
            </button>
            <button
              type="button"
              onClick={download}
              disabled={standardTerms === null}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-indigo-700 px-3.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <DownloadIcon />
              <span aria-live="polite" className="sr-only sm:not-sr-only">
                {downloaded ? "Downloaded" : "Download"}
              </span>
              <span className="sr-only"> as Markdown</span>
            </button>
          </div>
        </div>

        {/* Small screens show one pane at a time. */}
        <div className="border-t border-stone-200/80 px-4 py-2 lg:hidden" role="tablist" aria-label="View">
          <div className="grid grid-cols-2 rounded-lg bg-stone-100 p-1">
            {(["chat", "preview"] as const).map((view) => (
              <button
                key={view}
                type="button"
                role="tab"
                aria-selected={mobileView === view}
                aria-controls={`pane-${view}`}
                onClick={() => setMobileView(view)}
                className={
                  "rounded-md py-1.5 text-sm font-medium transition-colors " +
                  (mobileView === view
                    ? "bg-white text-stone-900 shadow-xs"
                    : "text-stone-600 hover:text-stone-900")
                }
              >
                {view === "chat" ? `Chat · ${filled}/${total}` : "Preview"}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[90rem] flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] lg:gap-8 print:block print:max-w-none print:p-0">
        <section
          id="pane-chat"
          aria-labelledby="chat-heading"
          className={`${mobileView === "chat" ? "flex" : "hidden"} flex-col lg:sticky lg:top-[5.5rem] lg:flex lg:h-[calc(100dvh-7rem)] print:hidden`}
        >
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <h2 id="chat-heading" className="text-xl font-semibold tracking-tight text-[#032147]">
              Chat with the assistant
            </h2>
            <label className="flex items-center gap-2 text-sm text-stone-600">
              <span>Document</span>
              <select
                id="document-select"
                value={docId}
                disabled={pending}
                onChange={(e) => pickDocument(e.target.value)}
                className="h-8 max-w-[14rem] rounded-lg border border-stone-300 bg-white px-2 text-sm text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-600 disabled:opacity-50"
              >
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="mb-4 mt-1 text-sm leading-relaxed text-stone-600">
            Answer in your own words and the agreement fills in as you go.{" "}
            <span className="nda-legend-blank">Amber</span> marks what is still blank; click any
            highlighted text in the agreement to ask for a change.
          </p>
          <div className="min-h-0 flex-1">
            <ChatPanel
              messages={messages}
              pending={pending}
              error={error}
              draft={draft}
              onDraftChange={setDraft}
              onSend={() => void send()}
              inputRef={inputRef}
              action={
                suggested && (
                  <button
                    type="button"
                    onClick={() => pickDocument(suggested.id)}
                    className="self-start rounded-lg border border-[#209dd7] bg-white px-3 py-1.5 text-sm font-medium text-[#032147] transition-colors hover:bg-sky-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#209dd7]"
                  >
                    Switch to the {suggested.name}
                  </button>
                )
              }
            />
          </div>
        </section>

        <section
          id="pane-preview"
          aria-label="Agreement preview"
          className={`${mobileView === "preview" ? "block" : "hidden"} min-w-0 lg:block print:block`}
        >
          <div className="lg:sticky lg:top-[5.5rem] lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:rounded-xl print:static print:max-h-none print:overflow-visible">
            <div className="mx-auto max-w-[52rem] rounded-xl border border-stone-200 bg-white px-6 py-10 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_8px_24px_-8px_rgb(0_0_0/0.08)] sm:px-12 sm:py-14 print:max-w-none print:border-0 print:p-0 print:shadow-none">
              {termsFailed === docId && (
                <p role="alert" className="mb-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
                  Couldn&apos;t load the Standard Terms.{" "}
                  <button type="button" className="font-medium underline" onClick={() => openDocument(docId)}>
                    Try again
                  </button>
                </p>
              )}
              <DocumentPreview
                coverPage={coverPage}
                standardTerms={standardTerms}
                onFieldClick={askToChange}
              />
            </div>
          </div>
        </section>
      </main>
    </>
  );
}

function Progress({ filled, total }: { filled: number; total: number }) {
  const done = filled === total;
  return (
    <div className="hidden min-w-0 items-center gap-3 md:flex">
      <div
        role="progressbar"
        aria-label="Required fields filled"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={filled}
        className="h-1.5 w-28 overflow-hidden rounded-full bg-stone-200"
      >
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${done ? "bg-emerald-600" : "bg-indigo-600"}`}
          style={{ width: `${(filled / total) * 100}%` }}
        />
      </div>
      <span className="whitespace-nowrap text-xs font-medium text-stone-600 tabular-nums">
        {done ? "All key terms filled" : `${filled} of ${total} filled`}
      </span>
    </div>
  );
}

function Logo() {
  return (
    <span
      aria-hidden="true"
      className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-stone-900 text-white"
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M7 3h7l5 5v13H7z" />
        <path d="M14 3v5h5" />
        <path d="M10 13h6M10 17h4" />
      </svg>
    </span>
  );
}

function PrintIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5.5 7V3h9v4" />
      <rect x="2.5" y="7" width="15" height="7" rx="1.5" />
      <path d="M5.5 12h9v5h-9z" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 3v10M6 9l4 4 4-4" />
      <path d="M3.5 14.5v1A1.5 1.5 0 0 0 5 17h10a1.5 1.5 0 0 0 1.5-1.5v-1" />
    </svg>
  );
}
