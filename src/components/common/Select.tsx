import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Check } from "lucide-react";
import { cx } from "../../utils/format";
import { attachPopover } from "../../utils/popover";

export interface SelectOption {
  value: string;
  label: string;
  shortLabel?: string;
  avatar?: React.ReactNode;
}

interface SelectProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  size?: "md" | "sm";
  minDropWidth?: number;
  /** ★ 넉넉한 목록(2026-12-23, 요청: "스크롤로 유연하고 시원스럽게 목록 조회해서 선택하게" · 통계 필터의 달 · 맵) — 목록 폭(px)을 주면 줄을 키우고(.scr-cselect-roomy) ·
   *  긴 목록은 고른 줄이 가운데 오게 열고 · 단추 바로 아래에 붙인다(popover simple ★ — 아이폰 홈 화면 앱에서 이 자리의 달 창이 위로 뒤집혔다). */
  roomyWidth?: number;
  disabled?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export default function Select({
  value, options, onChange, placeholder = "선택", className, size = "md", minDropWidth, roomyWidth, disabled = false,
  defaultOpen = false, onOpenChange,
}: SelectProps) {
  const [open, setOpen] = useState(defaultOpen && !disabled);
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  useEffect(() => { onOpenChangeRef.current?.(open); }, [open]);
  const [activeIdx, setActiveIdx] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);

  /** i 번째 줄이 목록 안에 보이게 굴린다 — center 면 가운데로. 목록 상자만 굴린다(scrollIntoView 는 뒤 화면까지 굴린다). */
  const showRow = (i: number, center = false) => {
    const drop = dropRef.current;
    const row = drop?.children[i];
    if (!drop || !(row instanceof HTMLElement)) return;
    const top = row.offsetTop;
    const bottom = top + row.offsetHeight;
    if (center) drop.scrollTop = (top + bottom - drop.clientHeight) / 2;
    else if (top < drop.scrollTop) drop.scrollTop = top;
    else if (bottom > drop.scrollTop + drop.clientHeight) drop.scrollTop = bottom - drop.clientHeight;
  };

  useEffect(() => {
    if (!open || !ref.current || !dropRef.current) return;
    if (roomyWidth) {
      const off = attachPopover(ref.current, dropRef.current, { simple: true, scrolls: true, maxWidth: roomyWidth });
      showRow(options.findIndex((o) => o.value === value), true);
      return off;
    }
    return minDropWidth
      ? attachPopover(ref.current, dropRef.current, { growToContent: true, maxWidth: minDropWidth })
      : attachPopover(ref.current, dropRef.current, { matchAnchor: true });
    // 고른 줄로 굴리는 것은 열 때 한 번이다(열어 둔 사이 값 · 목록이 바뀌어도 손님이 굴린 자리를 지킨다).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, minDropWidth, roomyWidth]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (ref.current?.contains(t)) return;
      if (dropRef.current?.contains(t)) return;
      setOpen(false);
      e.preventDefault();
      e.stopPropagation();
      const swallowClick = (ev: Event) => {
        ev.preventDefault();
        ev.stopPropagation();
        document.removeEventListener("click", swallowClick, true);
      };
      document.addEventListener("click", swallowClick, true);
      window.setTimeout(() => document.removeEventListener("click", swallowClick, true), 400);
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [open]);

  useEffect(() => {
    if (open) {
      const idx = options.findIndex((o) => o.value === value);
      setActiveIdx(idx >= 0 ? idx : 0);
    }
  }, [open, value, options]);

  const commit = (v: string) => { onChange(v); setOpen(false); };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open && (e.key === "Enter" || e.key === " " || e.key === "ArrowDown")) {
      e.preventDefault(); setOpen(true); return;
    }
    if (!open) return;
    if (e.key === "Escape") { setOpen(false); return; }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = Math.min(Math.max(activeIdx + (e.key === "ArrowDown" ? 1 : -1), 0), options.length - 1);
      setActiveIdx(next);
      showRow(next);   // 긴 목록에서 글쇠로 옮긴 줄이 화면 밖에 남지 않게(2026-12-23)
    }
    if (e.key === "Enter") { e.preventDefault(); const o = options[activeIdx]; if (o) commit(o.value); }
  };

  return (
    <div className={cx("scr-cselect", size === "sm" && "scr-cselect-sm", className)} ref={ref}>
      <button
        type="button"
        className={cx("scr-cselect-trigger", open && "scr-cselect-open")}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={onKeyDown}
        disabled={disabled}
      >
        <span className={cx("scr-cselect-value", !selected && "scr-cselect-placeholder")}>
          {selected ? (
            <>
              {selected.avatar}
              <span className="scr-cselect-value-full">{selected.label}</span>
              {selected.shortLabel && (
                <span className="scr-cselect-value-short">{selected.shortLabel}</span>
              )}
            </>
          ) : (
            placeholder
          )}
        </span>
        <ChevronDown size={14} className="scr-cselect-caret" />
      </button>

      {open && createPortal(
        <div className={cx("scr-cselect-drop", "scr-scroll", roomyWidth !== undefined && "scr-cselect-roomy", className)} ref={dropRef}>
          {options.map((o, i) => (
            <button
              type="button"
              key={o.value}
              className={cx(
                "scr-cselect-opt",
                o.value === value && "scr-cselect-opt-selected",
                i === activeIdx && "scr-cselect-opt-active",
              )}
              onMouseEnter={() => setActiveIdx(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => commit(o.value)}
            >
              {o.avatar}
              <span className="scr-cselect-opt-label">{o.label}</span>
              {o.value === value && <Check size={13} />}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}
