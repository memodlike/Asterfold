import { FileUp } from "lucide-react";
import "./import.css";

/** Shown while a file is dragged over the tab. It never takes pointer events, so the drop reaches the window. */
export function DropOverlay({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="drop-overlay" role="status">
      <div className="drop-overlay__card"><FileUp size={26} aria-hidden="true" /><strong>{title}</strong><span>{hint}</span></div>
    </div>
  );
}
