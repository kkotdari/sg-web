import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { parseRoute } from "../utils/route";
import { createPortal } from "react-dom";
import { Menu as MenuIcon } from "lucide-react";
import { cx } from "../utils/format";
import { NAV_MENU_ITEMS, type NavMenuItem } from "../constants/menuVersions";
import { smoothScrollRootToTop } from "../utils/scrollRoot";
import type { ScreenKey } from "../types";

interface MobileTabBarProps {
  screen: ScreenKey;
  menuOpen: boolean;
  hidden: boolean;
  mini: boolean;
  onNavigate: (screen: ScreenKey) => void;
  onOpenMenu?: () => void;
  items?: NavMenuItem[];
  action?: { label: string; onClick: () => void };
  /** 서랍 단추 바로 앞에 끼우는 칸(2026-11-24 · PC 떠 있는 줄의 운영 메뉴 — AdminMenu variant "mobile"). */
  extra?: ReactNode;
  /** 서랍 단추에 마우스가 들고 날 때(2026-12-01 · PC 서랍 마우스오버 — Header 가 PC 에서만 넘긴다). */
  onMenuHover?: (on: boolean) => void;
  /** 창이 없는 보통 탭에 마우스가 들고 날 때(2026-12-23 · PC) — 떠 있던 운영 · 서랍을 바로 걷는다(useBarPops ★). */
  onTabHover?: (on: boolean) => void;
}

const INDICATOR_VERTICAL_INSET = -1;
const INDICATOR_HORIZONTAL_PAD = 8;

function useActiveTabIndicator(navRef: { current: HTMLElement | null }, deps: unknown[]) {
  const [indicator, setIndicator] = useState<{ left: number; top: number; width: number; height: number } | null>(null);

  const measure = () => {
    const matches = navRef.current?.querySelectorAll<HTMLElement>(".scr-mobile-tab-active");
    const active = matches && matches.length > 0 ? matches[matches.length - 1] : null;
    if (!active) { setIndicator(null); return; }
    const label = active.querySelector<HTMLElement>("span");
    const labelWidth = label?.offsetWidth ?? active.offsetWidth;
    const labelLeft = active.offsetLeft + (active.offsetWidth - labelWidth) / 2;
    setIndicator({
      left: labelLeft - INDICATOR_HORIZONTAL_PAD,
      width: labelWidth + INDICATOR_HORIZONTAL_PAD * 2,
      top: active.offsetTop + INDICATOR_VERTICAL_INSET,
      height: active.offsetHeight - INDICATOR_VERTICAL_INSET * 2,
    });
  };

  useLayoutEffect(() => {
    measure();
  }, deps);

  useEffect(() => {
    window.addEventListener("resize", measure);
    document.fonts?.ready.then(measure);
    return () => window.removeEventListener("resize", measure);
  }, [navRef]);

  useEffect(() => {
    const root = navRef.current;
    if (!root) return;
    const observer = new MutationObserver(measure);
    observer.observe(root, { attributes: true, attributeFilter: ["class"], subtree: true });
    return () => observer.disconnect();
  }, [navRef]);

  return indicator;
}

export default function MobileTabBar({ screen, menuOpen, hidden, mini, onNavigate, onOpenMenu, items, action, extra, onMenuHover, onTabHover }: MobileTabBarProps) {
  const navRef = useRef<HTMLElement>(null);
  const visibleItems = items ?? NAV_MENU_ITEMS;

  const activate = (key: ScreenKey) => {
    const hasSub = parseRoute().group !== null;
    if (screen === key && !hasSub) smoothScrollRootToTop();
    else onNavigate(key);
  };
  const pointerHandledRef = useRef(false);
  const onTabPointerDown = (e: React.PointerEvent, run: () => void) => {
    if (e.button !== 0) return;
    pointerHandledRef.current = true;
    run();
  };
  const onTabClick = (run: () => void) => {
    if (pointerHandledRef.current) { pointerHandledRef.current = false; return; }
    run();
  };
  const indicator = useActiveTabIndicator(navRef, [screen, menuOpen]);

  const shrunk = !hidden && mini;
  useEffect(() => {
    document.documentElement.classList.toggle("scr-tabbar-mini", shrunk);
    return () => document.documentElement.classList.remove("scr-tabbar-mini");
  }, [shrunk]);

  return createPortal(
    <nav
      ref={navRef}
      className={cx("scr-mobile-tabbar", hidden && "scr-mobile-tabbar-hidden", shrunk && "scr-mobile-tabbar-mini")}
      aria-label="하단 메뉴"
    >
      {indicator && (
        <span
          className="scr-mobile-tab-glow"
          style={{
            transform: `translateX(${indicator.left}px)`,
            width: indicator.width, top: indicator.top, height: indicator.height,
          }}
        />
      )}
      {visibleItems.map((item) => (
        <button
          key={item.key}
          type="button"
          className={cx("scr-mobile-tab", screen === item.key && "scr-mobile-tab-active")}
          onPointerEnter={(e) => { if (e.pointerType === "mouse") onTabHover?.(true); }}
          onPointerLeave={(e) => { if (e.pointerType === "mouse") onTabHover?.(false); }}
          onPointerDown={(e) => onTabPointerDown(e, () => activate(item.key))}
          onClick={() => onTabClick(() => activate(item.key))}
        >
          <span>{item.label}</span>
        </button>
      ))}
      {action && (
        <button
          type="button"
          className="scr-mobile-tab"
          onPointerDown={(e) => onTabPointerDown(e, action.onClick)}
          onClick={() => onTabClick(action.onClick)}
        >
          <span>{action.label}</span>
        </button>
      )}
      {extra}
      {onOpenMenu && (
        <button
          type="button"
          className="scr-mobile-tab scr-mobile-tab-menu"
          onPointerEnter={(e) => { if (e.pointerType === "mouse") onMenuHover?.(true); }}
          onPointerLeave={(e) => { if (e.pointerType === "mouse") onMenuHover?.(false); }}
          onPointerDown={(e) => { if (onMenuHover && e.pointerType === "mouse") return; onTabPointerDown(e, onOpenMenu); }}
          onClick={() => { if (onMenuHover) { onOpenMenu(); return; } onTabClick(onOpenMenu); }}
          aria-label="메뉴 열기"
          aria-expanded={menuOpen}
        >
          <MenuIcon size={19} aria-hidden />
        </button>
      )}
    </nav>,
    document.getElementById("scr-tabbar-slot") ?? document.body,
  );
}
