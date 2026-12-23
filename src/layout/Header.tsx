import { useState, useEffect, useRef, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import NavTab from "./NavTab";
import AdminMenu from "./AdminMenu";
import MobileTabBar from "./MobileTabBar";
import { useBarPops } from "./useBarPops";
import Avatar from "../components/common/Avatar";
import BrandLogo from "../components/common/BrandLogo";
import UploaderInstallModal from "../components/common/UploaderInstallModal";
import AppSettingsModal from "../modals/AppSettingsModal";
import { cx } from "../utils/format";
import { attachPopover } from "../utils/popover";
import { useIsNarrow } from "../utils/useIsNarrow";
import { useHideOnScrollDown } from "../hooks/useHideOnScrollDown";
import { swallowNextClick } from "../utils/bodyScrollLock";
import { useEditableFocused } from "../hooks/useEditableFocused";
import { isAdminRole } from "../constants/roles";
import { useLightTheme } from "../utils/theme";
import { HOME_SCREEN, NAV_MENU_ITEMS, RAIL_MENU_ITEMS } from "../constants/menuVersions";
import type { Member, ScreenKey } from "../types";

interface HeaderProps {
  user: Member;
  screen: ScreenKey;
  onNavigate: (screen: ScreenKey) => void;
  onOpenProfile: () => void;
  onLogout: () => void;
}

/** 서랍 단추를 뺀 탭(운영 포함) 위의 누름인가. */
const onOtherTab = (t: EventTarget | null): boolean => t instanceof Element && !!t.closest(".scr-mobile-tab:not(.scr-mobile-tab-menu)");

export default function Header({
  user, screen, onNavigate, onOpenProfile, onLogout,
}: HeaderProps) {
  /* 서랍 · 탭바 운영은 한 번에 하나(useBarPops ★) — 서랍은 그중 "drawer". */
  const pops = useBarPops();
  const menuOpen = pops.open === "drawer";
  const setMenuOpen = (v: boolean): void => { if (v) pops.show("drawer"); else pops.hide(); };
  const isAdmin = isAdminRole(user.roles);
  const scrollHidden = useHideOnScrollDown(screen);
  const editing = useEditableFocused();
  const isNarrowHeader = useIsNarrow(960);
  const tabBarHidden = editing;
  const tabBarMini = isNarrowHeader && scrollHidden && !editing;   // 폰만 줄어든다 — PC 는 내려 읽어도 늘 제 크기(2026-12-23, 요청: "피시에서 탭바 축소 안하기")

  const [lightTheme, setLightTheme] = useLightTheme();

  /* 메뉴의 "앱 설치"(PWA)는 걷고 그 자리에 업로더 설치(2026-10-21, 요청) — 내려받기 창을 연다. */
  const [uploaderOpen, setUploaderOpen] = useState(false);
  const [appSettingsOpen, setAppSettingsOpen] = useState(false);


  const drawerRendered = menuOpen || pops.out === "drawer";
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerOpenedAtRef = useRef(0);
  const [drawerInteractive, setDrawerInteractive] = useState(false);
  /* ★ PC 서랍 마우스오버(2026-12-01, 요청: "피시 서랍메뉴도 마우스오버로") — 운영 메뉴와 같은 꼴: 서랍 단추에 올리면 열리고, 단추 · 서랍 둘 다에서 떠나면 닫힌다
     (여닫는 때는 useBarPops ★). 마우스로 연 서랍은 곧장 누를 수 있다(450ms 막음은 손가락 겹누름 몫). */
  const byMouse = pops.byMouse;
  useEffect(() => {
    if (!menuOpen) { setDrawerOpen(false); return undefined; }
    drawerOpenedAtRef.current = Date.now();
    const raf = requestAnimationFrame(() => setDrawerOpen(true));
    setDrawerInteractive(byMouse);
    const t = byMouse ? undefined : setTimeout(() => setDrawerInteractive(true), 450);
    return () => { cancelAnimationFrame(raf); clearTimeout(t); };
  }, [menuOpen]);   // eslint-disable-line react-hooks/exhaustive-deps

  const drawerPanelRef = useRef<HTMLDivElement>(null);
  const drawerDragRef = useRef<{ startX: number; startY: number; dragging: boolean } | null>(null);
  const DRAWER_CLOSE_RATIO = 0.35;
  const onDrawerPointerDown = (e: React.PointerEvent) => {
    drawerDragRef.current = { startX: e.clientX, startY: e.clientY, dragging: false };
  };
  const onDrawerPointerMove = (e: React.PointerEvent) => {
    const st = drawerDragRef.current;
    if (!st) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (!st.dragging) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      st.dragging = true;
      drawerPanelRef.current?.setPointerCapture?.(e.pointerId);
    }
    if (dx <= 0) return;
    const panel = drawerPanelRef.current;
    if (!panel) return;
    panel.style.transition = "none";
    panel.style.transform = `translateX(${dx}px)`;
  };
  const onDrawerPointerEnd = (e: React.PointerEvent) => {
    const st = drawerDragRef.current;
    drawerDragRef.current = null;
    const panel = drawerPanelRef.current;
    if (!st?.dragging || !panel) return;
    const dx = e.clientX - st.startX;
    const width = panel.getBoundingClientRect().width;
    panel.style.transition = "";
    panel.style.transform = "";
    if (dx > width * DRAWER_CLOSE_RATIO) setMenuOpen(false);
  };

  useEffect(() => {
    if (!drawerRendered) return;
    const closeIfOutside = (e: PointerEvent) => {
      if (drawerPanelRef.current?.contains(e.target as Node)) return;
      const early = Date.now() - drawerOpenedAtRef.current < 450;
      /* 다른 탭을 누른 것이면 서랍만 걷고 누름은 그 탭으로 보낸다(2026-12-23, 요청: "탭바 메뉴 전환시 … 바로 닫히게") — 옛: 첫 누름은 닫기만 하고 삼켜져 두 번 눌러야 바뀌었다. */
      if (onOtherTab(e.target) && (e.pointerType === "mouse" || !early)) { pops.cut(); return; }
      e.preventDefault();
      e.stopPropagation();
      swallowNextClick();
      if (early) return;
      setMenuOpen(false);
    };
    const blockTouch = (e: TouchEvent) => {
      if (drawerPanelRef.current?.contains(e.target as Node) || onOtherTab(e.target)) return;
      e.preventDefault();
    };
    document.addEventListener("pointerdown", closeIfOutside, true);
    document.addEventListener("touchstart", blockTouch, { passive: false, capture: true });
    document.addEventListener("touchmove", blockTouch, { passive: false });
    return () => {
      document.removeEventListener("pointerdown", closeIfOutside, true);
      document.removeEventListener("touchstart", blockTouch, { capture: true } as EventListenerOptions);
      document.removeEventListener("touchmove", blockTouch);
    };
  }, [drawerRendered]);   // eslint-disable-line react-hooks/exhaustive-deps

  /* 메뉴를 고르면 PC 는 떠 있던 창(운영 · 서랍)을 움직임 없이 바로 걷는다(useBarPops ★ — 새 화면 위에 옛 창이 겹쳐 남지 않게) · 폰 서랍은 옛처럼 옆으로 미끄러져 닫힌다. */
  const go = (s: ScreenKey) => { onNavigate(s); if (pcBar) pops.cut(); else pops.hide(); };

  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const profileAnchorRef = useRef<HTMLButtonElement>(null);
  const profileDropRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!profileMenuOpen || !profileAnchorRef.current || !profileDropRef.current) return;
    return attachPopover(profileAnchorRef.current, profileDropRef.current, { growToContent: true, maxWidth: 200 });
  }, [profileMenuOpen]);
  useEffect(() => {
    if (!profileMenuOpen) return;
    const closeIfOutside = (e: Event) => {
      const t = e.target as Node;
      if (profileAnchorRef.current?.contains(t)) return;
      if (profileDropRef.current?.contains(t)) return;
      setProfileMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeIfOutside);
    document.addEventListener("focusin", closeIfOutside);
    return () => {
      document.removeEventListener("pointerdown", closeIfOutside);
      document.removeEventListener("focusin", closeIfOutside);
    };
  }, [profileMenuOpen]);

  const visibleItems = NAV_MENU_ITEMS;
  const railOnlyItems = RAIL_MENU_ITEMS.filter((item) => !(item.pcOnly && isNarrowHeader)).map((item) => (
    <NavTab key={item.key} label={item.label} active={screen === item.key} onClick={() => go(item.key)} />
  ));
  const commonNavItems = (
    <>
      {visibleItems.map((item) => (
        <NavTab key={item.key} label={item.label} active={screen === item.key} onClick={() => go(item.key)} />
      ))}
      {railOnlyItems}
    </>
  );

  /* ★ PC 도 떠 있는 메뉴(2026-11-24, 요청: "피시에서 레일 메뉴를 폐기하고 플로팅 메뉴 · 형태와 액션은 폰과 같게 · 너비를 좀 넓게 해서 메뉴를 다 넣고 · 마지막에 서랍 메뉴 ·
     서랍은 그 자리에서 오버레이로 버튼 옆에") — PC(961 이상)는 아래 떠 있는 줄에 탭 메뉴 + 서랍 메뉴(리그 · 연습실)까지 다 넣고 끝에 서랍 단추. 서랍은 단추 위에 붙어 뜬다(global.css).
     옛: 왼쪽 레일(가장자리에 머물면 미끄러져 나옴 · useRail) — 걷었다. 머리띠(로고 · 테마 · 업로더 · 프로필)는 폰처럼 숨고 그 몫은 서랍이 진다. */
  const pcBar = !isNarrowHeader;
  return (
    <>
    <header className="scr-header">
      <div className="scr-header-inner">
        <button
          type="button" className="scr-brand"
          onClick={() => go(HOME_SCREEN)}
          aria-label="홈으로"
        >
          <BrandLogo light={lightTheme} />
          <span className="scr-brand-text"></span>
        </button>

        <nav className="scr-nav scr-nav-desktop">
          {commonNavItems}
          {isAdmin && <AdminMenu screen={screen} onNavigate={go} variant="nav" />}
        </nav>

        <div className="scr-user">
          <button
            type="button"
            className={cx("scr-text-btn", lightTheme && "is-on")}
            onClick={() => setLightTheme((v) => !v)}
          >
            테마
          </button>
          <button type="button" className="scr-text-btn" onClick={() => setUploaderOpen(true)}>
            업로더 설치
          </button>
          <button
            className="scr-user-chip" ref={profileAnchorRef}
            onClick={() => setProfileMenuOpen((v) => !v)}
          >
            <Avatar member={user} size={30} />
            <span className="scr-user-name">{user.nickname}</span>
          </button>
          {profileMenuOpen && createPortal(
            <div
              className={cx("scr-menu-pop-drop scr-scroll", isNarrowHeader && "scr-menu-pop-drop-mobile")}
              ref={profileDropRef}
            >
              <button
                type="button" className="scr-menu-pop-opt"
                onClick={() => { onOpenProfile(); setProfileMenuOpen(false); }}
              >
                <span className="scr-menu-pop-opt-label">내 정보</span>
              </button>
              <button
                type="button" className="scr-menu-pop-opt"
                onClick={() => { setAppSettingsOpen(true); setProfileMenuOpen(false); }}
              >
                <span className="scr-menu-pop-opt-label">앱 설정</span>
              </button>
              <button
                type="button" className="scr-menu-pop-opt"
                onClick={() => { onLogout(); setProfileMenuOpen(false); }}
              >
                <span className="scr-menu-pop-opt-label">로그아웃</span>
              </button>
            </div>,
            document.body,
          )}
        </div>
      </div>

      {drawerRendered && createPortal(
          <div
            className={cx("scr-drawer", drawerOpen && "scr-drawer-open")} ref={drawerPanelRef}
            style={{ pointerEvents: drawerInteractive ? undefined : "none" }}
            onClickCapture={(e) => {
              if (Date.now() - drawerOpenedAtRef.current < 400) { e.preventDefault(); e.stopPropagation(); }
            }}
            onPointerEnter={(e) => { if (pcBar && e.pointerType === "mouse") pops.hold("drawer"); }}
            onPointerLeave={(e) => { if (pcBar && e.pointerType === "mouse") pops.leave(); }}
            onPointerDown={onDrawerPointerDown}
            onPointerMove={onDrawerPointerMove}
            onPointerUp={onDrawerPointerEnd}
            onPointerCancel={onDrawerPointerEnd}
          >
            {/* 로고 — 모바일 머리띠의 로고 자리를 걷고(2026-10-09, 요청) 서랍 머리로 옮겼다. 누르면 홈. */}
            <button
              type="button" className="scr-drawer-brand"
              onClick={() => go(HOME_SCREEN)}
              aria-label="홈으로"
            >
              <BrandLogo light={lightTheme} />
            </button>
            {/* 내 정보 · 로그아웃은 아바타 아래 작은 글자 단추(2026-10-26, 요청: "내정보 로그아웃을 좀 작게해서 아바타 아래로") ·
                서랍의 업로더 설치는 걷었다(같은 요청 — PC 머리띠에는 그대로). */}
            <div className="scr-drawer-user">
              <Avatar member={user} size={48} />
              <div className="scr-drawer-user-name">{user.nickname}</div>
              <div className="scr-drawer-user-acts">
                <button type="button" className="scr-drawer-user-act" onClick={() => { onOpenProfile(); setMenuOpen(false); }}>내 정보</button>
                <span className="scr-drawer-user-sep" aria-hidden>·</span>
                <button type="button" className="scr-drawer-user-act" onClick={() => { setAppSettingsOpen(true); setMenuOpen(false); }}>앱 설정</button>
                <span className="scr-drawer-user-sep" aria-hidden>·</span>
                <button type="button" className="scr-drawer-user-act" onClick={() => { onLogout(); setMenuOpen(false); }}>로그아웃</button>
              </div>
            </div>
            <nav className="scr-drawer-nav">
              {/* PC 는 리그 · 연습실 · 운영이 떠 있는 줄에 있다(운영은 2026-11-24, 요청: "운영 메뉴도 탭바에 넣고 클릭시 옆에 오버레이로 오픈") — 서랍 메뉴 칸은 폰만. */}
              {!pcBar && railOnlyItems}
              {!pcBar && isAdmin && <AdminMenu screen={screen} onNavigate={go} variant="drawer" />}
            </nav>

            <div className="scr-drawer-actions">
              {/* 테마는 메뉴가 아니라 작은 글자 단추(2026-10-26, 요청: "테마변경은 좀 작게 · 메뉴는 아니니까") — 아바타 아래 단추와 같은 꼴. */}
              <button type="button" className="scr-drawer-user-act scr-drawer-theme" onClick={() => setLightTheme((v) => !v)}>
                테마 변경
              </button>
              {/* 업로더 설치 — PC 만(옛 PC 머리띠 자리 · 폰 서랍엔 2026-10-26 걷음 그대로). */}
              {pcBar && (
                <button type="button" className="scr-drawer-user-act scr-drawer-theme" onClick={() => { setUploaderOpen(true); setMenuOpen(false); }}>
                  업로더 설치
                </button>
              )}
              {/* 메뉴 닫기 — 폰만(PC 는 2026-11-24, 요청: "피시 서랍메뉴 - 메뉴 닫기 버튼 제거" · 서랍 단추 · 바깥 누름으로 닫힌다). */}
              {!pcBar && (
                <button className="scr-rect-btn is-secondary" onClick={() => setMenuOpen(false)}>
                  메뉴 닫기
                </button>
              )}
            </div>
          </div>,
        document.body,
      )}

      {appSettingsOpen && <AppSettingsModal onClose={() => setAppSettingsOpen(false)} />}

      {uploaderOpen && (
        <UploaderInstallModal onClose={() => { setUploaderOpen(false); setMenuOpen(false); }} />
      )}

      <MobileTabBar
        screen={screen}
        menuOpen={menuOpen}
        hidden={tabBarHidden}
        mini={tabBarMini}
        onNavigate={go}
        onOpenMenu={() => setMenuOpen(true)}
        items={pcBar ? [...NAV_MENU_ITEMS, ...RAIL_MENU_ITEMS] : undefined}
        extra={pcBar && isAdmin ? (
          <AdminMenu screen={screen} onNavigate={go} variant="mobile" placement="top" bar={{
            open: pops.open === "admin", out: pops.out === "admin",
            onEnter: () => pops.enter("admin"), onHold: () => pops.hold("admin"), onLeave: pops.leave,
            onOpen: () => pops.show("admin"), onClose: () => pops.cut("admin"),
          }} />
        ) : undefined}
        onMenuHover={pcBar ? (on) => (on ? pops.enter("drawer") : pops.leave()) : undefined}
        onTabHover={pcBar ? (on) => (on ? pops.enter(null) : pops.leave()) : undefined}
      />
    </header>
    </>
  );
}
