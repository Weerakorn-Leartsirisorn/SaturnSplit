import { useRef } from "react";

export default function JsonEditor({
  value,
  original,
  onChange,
}: {
  value: string;
  original: string;
  onChange: (value: string) => void;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const highlightRef = useRef<HTMLDivElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const lines = (value || "").split("\n");
  const originalLines = original.split("\n");
  function syncScroll() {
    const textarea = textareaRef.current;
    if (!textarea) return;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = textarea.scrollTop;
      highlightRef.current.scrollLeft = textarea.scrollLeft;
    }
    if (gutterRef.current) gutterRef.current.scrollTop = textarea.scrollTop;
  }

  return (
    <div className="json-shell">
      <div className="json-gutter" ref={gutterRef} aria-hidden="true">
        {lines.map((line, index) => (
          <div key={index} className={original && line !== originalLines[index] ? "edited" : ""}>
            {String(index + 1).padStart(2, "0")}
          </div>
        ))}
      </div>
      <div className="json-body">
        <div className="json-highlight" ref={highlightRef} aria-hidden="true">
          {lines.map((line, index) => {
            const edited = Boolean(original) && line !== originalLines[index];
            return (
              <div key={index} className={edited ? "edited" : ""}>
                <span>{line || " "}</span>
                {edited ? <span className="edited-badge">EDITED</span> : null}
              </div>
            );
          })}
        </div>
        <textarea
          ref={textareaRef}
          className="json-editor overlay"
          value={value}
          spellCheck={false}
          onScroll={syncScroll}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    </div>
  );
}
