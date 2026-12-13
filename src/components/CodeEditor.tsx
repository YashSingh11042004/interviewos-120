"use client";
import dynamic from "next/dynamic";
import { useImperativeHandle, useRef, useState, type Ref } from "react";

export type EditorHandle = { focus: () => void };
type Lang = "python" | "sql" | "markdown" | "plaintext";

type Props = {
  id: string;
  value: string;
  onChange: (v: string) => void;
  readOnly?: boolean;
  height?: number;
  placeholder?: string;
  editorRef?: Ref<EditorHandle>;
  defaultLanguage?: Lang;
};

const cls =
  "w-full resize-y rounded-md border border-line bg-panel2 p-3 font-mono text-[13px] leading-relaxed text-fg outline-none focus:border-accent";

const Monaco = dynamic(() => import("@monaco-editor/react"), { ssr: false });

export default function CodeEditor({ id, value, onChange, readOnly, height = 240, placeholder, editorRef, defaultLanguage = "plaintext" }: Props) {
  const [lang, setLang] = useState<Lang>(defaultLanguage);
  const [ready, setReady] = useState(false);
  const inst = useRef<{ focus: () => void } | null>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(editorRef, () => ({ focus: () => (inst.current ?? taRef.current)?.focus() }), []);

  const textarea = (
    <textarea
      ref={taRef}
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      readOnly={readOnly}
      spellCheck={false}
      placeholder={placeholder}
      style={{ height }}
      className={cls}
    />
  );

  return (
    <div className="mt-1">
      <div className="mb-1 flex items-center gap-2 text-xs text-muted">
        <label htmlFor={`${id}-lang`}>Language</label>
        <select
          id={`${id}-lang`}
          value={lang}
          onChange={(e) => setLang(e.target.value as Lang)}
          className="rounded border border-line bg-panel2 px-1 py-0.5 text-fg"
        >
          <option value="python">Python</option>
          <option value="sql">SQL</option>
          <option value="markdown">Markdown</option>
          <option value="plaintext">Plain text</option>
        </select>
        <span>Ctrl+M toggles Tab key focus movement</span>
      </div>
      {(
        <div className="relative overflow-hidden rounded-md border border-line" style={{ height }}>
          {!ready && <div className="absolute inset-0 z-10">{textarea}</div>}
          <Monaco
            height={height}
            language={lang}
            theme="vs-dark"
            value={value}
            onChange={(v) => onChange(v ?? "")}
            loading={null}
            onMount={(editor) => {
              setReady(true);
              inst.current = editor;
            }}
            options={{
              readOnly,
              minimap: { enabled: false },
              fontSize: 13,
              scrollBeyondLastLine: false,
              wordWrap: "on",
              automaticLayout: true,
              ariaLabel: id,
            }}
            beforeMount={() => undefined}
          />
        </div>
      )}
    </div>
  );
}
