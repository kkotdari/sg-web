import { useState, useRef, useEffect, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";
import { cx } from "../utils/format";
import { attachPopover } from "../utils/popover";
import type { Placement } from "@floating-ui/dom";
import type { ScreenKey } from "../types";

export interface AdminItem {
  key: string;
  label: string;
  isActive: boolean;
  onSelect: () => void;
}

interface AdminMenuProps {
  title?: string;
  menuItems?: AdminItem[];
  screen: ScreenKey;
  onNavigate: (screen: ScreenKey) => void;
  variant: "nav" | "drawer" | "mobile";
  onOpenChange?: (open: boolean) => void;
  /** 펼침 창 자리(mobile 꼴만 · 기본 아래 — 2026-11-24 PC 떠 있는 줄의 운영은 "top": 단추 바로 위). */
  placement?: Placement;
  /** ★ 펼침을 탭바가 쥔다(2026-12-23 · useBarPops ★ — 운영 · 서랍은 한 번에 하나). 없으면 제 단추가 여닫는다(nav · drawer 꼴). */
  bar?: AdminBarCtl;
}
/** 탭바 운영의 여닫기(useBarPops 를 Header 가 이어 준다). 마우스를 얹으면 열리고 떠나면 닫힌다(2026-12-01, 요청: "피시에서 탭바의 운영 마우스오버 시 메뉴 자동 노출 ·
 *  부드럽게 애니메이션 · 이동 시 사라짐") · 터치는 눌러서. */
export interface AdminBarCtl {
  open: boolean;
  /** 부드럽게 사라지는 중(그리기만 하고 못 누른다). */
  out: boolean;
  onEnter: () => void;
  onHold: () => void;
  onLeave: () => void;
  onOpen: () => void;
  onClose: () => void;
}

export default function AdminMenu({
  screen, onNavigate, variant, onOpenChange, title = "운영", menuItems, placement, bar,
}: AdminMenuProps) {
  const items: AdminItem[] = menuItems ?? [
    { key: "members", label: "회원", isActive: screen === "members", onSelect: () => onNavigate("members") },
    { key: "gameManage", label: "게임", isActive: screen === "gameManage", onSelect: () => onNavigate("gameManage") },
    { key: "minimaps", label: "대표맵", isActive: screen === "minimaps", onSelect: () => onNavigate("minimaps") },
    { key: "control", label: "제어판", isActive: screen === "control", onSelect: () => onNavigate("control") },
  ];
  const activeInAdmin = items.some((i) => i.isActive);
  const [ownOpen, setOwnOpen] = useState(false);
  const open = bar ? bar.open : ownOpen;
  const setOpen = (v: boolean): void => { if (!bar) setOwnOpen(v); else if (v) bar.onOpen(); else bar.onClose(); };
  useEffect(() => { onOpenChange?.(open); }, [open, onOpenChange]);
  const onMouse = (run?: () => void) => (e: React.PointerEvent): void => { if (e.pointerType === "mouse") run?.(); };
  const anchorRef = useRef<HTMLButtonElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (variant !== "mobile" || !open || !anchorRef.current || !dropRef.current) return;
    return attachPopover(anchorRef.current, dropRef.current, { growToContent: true, maxWidth: 200, placement, ...(placement ? { gap: 26 } : {}) });
  }, [open, variant, placement]);

  useEffect(() => {
    if (variant === "drawer" || !open) return;
    const onDoc = (e: PointerEvent) => {
      const t = e.target as Node;
      if (anchorRef.current?.contains(t)) return;
      if (dropRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onDoc);
    return () => document.removeEventListener("pointerdown", onDoc);
  }, [open, variant]);

  useEffect(() => {
    if (variant === "drawer" || !open) return;
    const onFocusIn = (e: FocusEvent) => {
      const t = e.target as Node;
      if (anchorRef.current?.contains(t)) return;
      if (dropRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, [open, variant]);

  const optionButtons = items.map((item) => (
    <button
      type="button"
      key={item.key}
      className={cx("scr-menu-pop-opt", item.isActive && "scr-menu-pop-opt-active")}
      onClick={() => { item.onSelect(); setOpen(false); }}
    >
      <span className="scr-menu-pop-opt-label">{item.label}</span>
    </button>
  ));

  if (variant === "drawer") {
    return (
      <div className="scr-menu-pop scr-menu-pop-drawer">
        <div className="scr-nav-tab scr-menu-pop-drawer-title"><span>{title}</span></div>
        <div className="scr-menu-pop-drop-inline">{optionButtons}</div>
      </div>
    );
  }

  const triggerClass = variant === "mobile"
    ? cx("scr-mobile-tab", activeInAdmin && "scr-mobile-tab-active")
    : cx("scr-nav-tab", (open || activeInAdmin) && "scr-nav-tab-active");

  if (variant === "nav") {
    return (
      <div className="scr-menu-pop-rail">
        <button type="button" className={triggerClass} ref={anchorRef} onClick={() => setOpen(!open)}>
          <span>{title}</span>
          <ChevronDown size={14} className={cx("scr-menu-pop-caret", open && "scr-menu-pop-caret-open")} />
        </button>
        {open && <div className="scr-menu-pop-drop-inline" ref={dropRef}>{optionButtons}</div>}
      </div>
    );
  }

  return (
    <div className={cx("scr-menu-pop", `scr-menu-pop-${variant}`)}>
      <button type="button" className={triggerClass} ref={anchorRef}
        onPointerEnter={onMouse(bar?.onEnter)} onPointerLeave={onMouse(bar?.onLeave)}
        onClick={(e) => setOpen((!!bar && (e.nativeEvent as PointerEvent).pointerType === "mouse") || !open)}>
        <span>{title}</span>
        {variant !== "mobile" && <ChevronDown size={14} className={cx("scr-menu-pop-caret", open && "scr-menu-pop-caret-open")} />}
      </button>

      {(open || bar?.out) && createPortal(
        <div
          className={cx("scr-menu-pop-drop scr-scroll", variant === "mobile" && "scr-menu-pop-drop-mobile", placement && "scr-menu-pop-drop-bar", !open && "is-out")}
          ref={dropRef} onPointerEnter={onMouse(bar?.onHold)} onPointerLeave={onMouse(bar?.onLeave)}
        >
          {optionButtons}
        </div>,
        document.body,
      )}
    </div>
  );
}
