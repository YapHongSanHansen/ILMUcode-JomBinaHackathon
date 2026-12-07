import { Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import { type ChatMessage, api } from "../api.ts";
import { useApp } from "../app-context.tsx";
import { MicIcon, SendIcon, SparkIcon, StopIcon, TrashIcon } from "../components/icons.tsx";
import { Eyebrow, IconButton, Notice, Spinner, cx } from "../components/ui.tsx";

const SUGGESTIONS = [
  "Can I still have teh tarik during my fast?",
  "I have a wedding dinner on Saturday. What should I do?",
  "Why is my eating window shorter today?",
  "Is nasi lemak okay if I eat it early?",
];

/** Renders **bold** and line breaks; everything else stays plain text. */
function Rich({ text }: { text: string }) {
  const parts: ReactNode[] = text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>,
  );
  return <>{parts}</>;
}

function pickMimeType(): { mimeType: string; ext: string } {
  const options = [
    { mimeType: "audio/webm;codecs=opus", ext: "webm" },
    { mimeType: "audio/webm", ext: "webm" },
    { mimeType: "audio/mp4", ext: "m4a" },
  ];
  return options.find((o) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(o.mimeType)) ?? { mimeType: "", ext: "webm" };
}

export function Chat() {
  const { userId, profile, pendingAsk, clearPendingAsk } = useApp();
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);

  useEffect(() => {
    api
      .getChat(userId)
      .then((r) => setMessages(r.messages))
      .catch((e) => {
        setMessages([]);
        setError(e.message);
      });
    return () => {
      abortRef.current?.abort();
      recorderRef.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, [userId]);

  // A question handed over from elsewhere in the app ("Ask ILMU"): send it once the history has loaded.
  useEffect(() => {
    if (pendingAsk && messages !== null && !streaming) {
      const message = pendingAsk;
      clearPendingAsk();
      void send(message);
    }
    // send is recreated each render; this should only react to the handover and the history loading.
  }, [pendingAsk, messages === null]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [draft]);

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || streaming) return;
    setDraft("");
    setError(null);
    setStreaming(true);
    setMessages((m) => [...(m ?? []), { role: "user", content: message }, { role: "assistant", content: "" }]);
    const controller = new AbortController();
    abortRef.current = controller;
    const setLast = (update: (content: string) => string) =>
      setMessages((m) => {
        if (!m) return m;
        const copy = m.slice();
        copy[copy.length - 1] = { role: "assistant", content: update(copy[copy.length - 1].content) };
        return copy;
      });
    try {
      const reply = await api.chat(userId, message, (delta) => setLast((c) => c + delta), controller.signal);
      setLast(() => reply);
    } catch (e) {
      if (!controller.signal.aborted) {
        setError(e instanceof Error ? e.message : "ILMU could not reply.");
        // Drop the empty bubble if nothing arrived.
        setMessages((m) => (m && m[m.length - 1]?.content === "" ? m.slice(0, -1) : m));
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const toggleRecording = async () => {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const { mimeType, ext } = pickMimeType();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const audio = new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/webm" });
        if (audio.size === 0) return;
        setTranscribing(true);
        try {
          const { text } = await api.transcribe(userId, audio, `speech.${ext}`);
          setDraft((d) => (d ? `${d} ${text}` : text));
          inputRef.current?.focus();
        } catch (e) {
          setError(e instanceof Error ? e.message : "Could not transcribe.");
        } finally {
          setTranscribing(false);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError("Microphone not available. Allow microphone access, or type instead.");
    }
  };

  const clear = async () => {
    abortRef.current?.abort();
    setMessages([]);
    await api.clearChat(userId).catch(() => {});
  };

  return (
    <div className="flex h-full flex-col">
      <header className="flex shrink-0 items-center justify-between border-b border-foreground px-5 pt-3 pb-2">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center bg-primary text-primary-foreground">
            <SparkIcon size={20} />
          </span>
          <div>
            <h1 className="font-serif text-2xl leading-none">ILMU</h1>
            <Eyebrow className="mt-1">{streaming ? "Typing…" : "Your eating coach"}</Eyebrow>
          </div>
        </div>
        {messages && messages.length > 0 && (
          <IconButton label="Clear conversation" onClick={clear} className="-mr-3 text-muted-foreground">
            <TrashIcon size={18} />
          </IconButton>
        )}
      </header>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-x-clip overflow-y-auto no-scrollbar px-4 py-4">
        {!messages && (
          <div className="flex justify-center py-12">
            <Spinner />
          </div>
        )}
        {messages?.length === 0 && (
          <div className="px-1 pt-6 animate-rise">
            <p className="font-serif text-[28px] leading-tight">
              Hi {profile.user.name}. Ask me anything about your routine, your meals or what's coming up.
            </p>
            <p className="mt-2 text-sm text-muted-foreground">I know your plan, your logged meals and your waist readings. Type or tap the mic to talk.</p>
            <div className="mt-6 space-y-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => send(s)} className="block w-full border border-border px-3 py-2.5 text-left text-sm hover:border-foreground">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="space-y-3">
          {messages?.map((m, i) => (
            <div key={i} className={cx("flex animate-rise", m.role === "user" ? "justify-end" : "justify-start")}>
              <div
                className={cx(
                  "max-w-[84%] px-3.5 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap",
                  m.role === "user" ? "bg-primary text-primary-foreground" : "border border-border bg-card",
                )}
              >
                {m.content ? <Rich text={m.content} /> : <TypingDots />}
                {streaming && i === messages.length - 1 && m.role === "assistant" && m.content && (
                  <span className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 bg-current animate-blink" />
                )}
              </div>
            </div>
          ))}
        </div>
        {error && (
          <div className="mt-3">
            <Notice tone="error">{error}</Notice>
          </div>
        )}
      </div>

      <form
        className="flex shrink-0 items-end gap-1 border-t border-border bg-background px-2 py-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft);
        }}
      >
        <IconButton
          type="button"
          label={recording ? "Stop recording" : "Speak"}
          onClick={toggleRecording}
          disabled={transcribing || streaming}
          className={cx(recording && "bg-destructive text-destructive-foreground hover:bg-destructive")}
        >
          {transcribing ? <Spinner /> : recording ? <StopIcon size={18} /> : <MicIcon />}
        </IconButton>
        <div className="flex min-h-11 flex-1 items-center border border-border bg-card px-3 focus-within:border-foreground">
          <textarea
            ref={inputRef}
            rows={1}
            value={draft}
            maxLength={2000}
            placeholder={recording ? "Listening… tap stop when done" : "Message ILMU"}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send(draft);
              }
            }}
            className="max-h-[120px] w-full resize-none bg-transparent py-2.5 text-[15px] leading-snug outline-none placeholder:text-muted-foreground"
          />
        </div>
        {streaming ? (
          <IconButton type="button" label="Stop reply" onClick={() => abortRef.current?.abort()}>
            <StopIcon size={18} />
          </IconButton>
        ) : (
          <IconButton type="submit" label="Send" disabled={!draft.trim()} className="bg-primary text-primary-foreground hover:bg-primary/90">
            <SendIcon />
          </IconButton>
        )}
      </form>
    </div>
  );
}

function TypingDots() {
  return (
    <span className="flex gap-1 py-1.5" role="status" aria-label="ILMU is typing">
      {[0, 1, 2].map((i) => (
        <span key={i} className="size-1.5 bg-current animate-[float_900ms_ease-in-out_infinite]" style={{ animationDelay: `${i * 150}ms` }} />
      ))}
    </span>
  );
}
