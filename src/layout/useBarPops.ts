import { useEffect, useRef, useState } from "react";

/* ★ 탭바(떠 있는 줄)에서 여는 창은 한 번에 하나(2026-12-23, 요청: "탭바 메뉴 전환시 팝오버 열려있는거 바로 닫히게(겹침 최소화)") — 운영 펼침(AdminMenu)과 서랍(Header).
   · 다른 탭에 마우스가 들면 앞 창을 사라지는 움직임 없이 걷고, 그 탭에 창이 있으면 그 순간 연다 — 상태가 하나(open · out)라 둘이 함께 보일 수 없다.
   · 메뉴를 골라 화면을 바꾸면 곧장 걷는다(cut).
   · 탭바 밖으로 떠날 때만 옛처럼 잠깐 기다렸다가(단추 ↔ 창 사이 틈을 건너는 몫) 부드럽게 사라진다(hide).
   옛: 두 창이 제 타이머를 따로 돌려, 다른 탭으로 옮긴 뒤에도 0.3초쯤 더 남아 서로 겹쳤다. */
export type BarPop = "admin" | "drawer";

/** 단추 · 창을 떠난 뒤 닫기 시작까지(ms). */
const LEAVE_MS = 180;
/** 다른 탭에 들어선 뒤 앞 창을 걷기까지(ms) — 단추에서 제 창으로 비스듬히 갈 때 옆 탭 귀퉁이를 스치는 동안(수십 ms)만 참는다. */
const SWITCH_MS = 80;
/** 사라지는 움직임 길이(ms) — global.css 의 scr-menu-pop-bar-out · .scr-drawer transition 보다 짧으면 도중에 끊긴다. */
const OUT_MS: Record<BarPop, number> = { admin: 140, drawer: 380 };

interface Pops {
  /** 떠 있는 창. */
  open: BarPop | null;
  /** 부드럽게 사라지는 중인 창. */
  out: BarPop | null;
  /** 마우스를 얹어 연 것인가(아니면 누름 · 터치). */
  byMouse: boolean;
}
const NONE: Pops = { open: null, out: null, byMouse: false };

export function useBarPops() {
  const [pops, setPops] = useState<Pops>(NONE);
  const now = useRef<Pops>(NONE);        // 이벤트 안에서 곧장 읽는 지금 값(렌더를 기다리지 않는다)
  const brushed = useRef(false);         // 앞 창을 둔 채 다른 탭을 이미 하나 스쳤나 — 또 다른 탭에 들면 제 창으로 가는 길이 아니다
  const intent = useRef<number | undefined>(undefined);
  const fade = useRef<number | undefined>(undefined);
  useEffect(() => () => { window.clearTimeout(intent.current); window.clearTimeout(fade.current); }, []);

  const put = (next: Pops): void => {
    window.clearTimeout(intent.current);
    window.clearTimeout(fade.current);
    brushed.current = false;
    now.current = next;
    setPops(next);
  };
  const soon = (ms: number, run: () => void): void => {
    window.clearTimeout(intent.current);
    intent.current = window.setTimeout(run, ms);
  };

  /** 연다(다른 창은 그 순간 걷힌다). */
  const show = (k: BarPop, byMouse = false): void => put({ open: k, out: null, byMouse });
  /** 움직임 없이 바로 걷는다 — k 를 주면 그 창이 떠 있을 때만. */
  const cut = (k?: BarPop): void => { if (!k || now.current.open === k) put(NONE); };
  /** 부드럽게 닫는다. */
  const hide = (): void => {
    const k = now.current.open;
    if (!k) return;
    put({ ...NONE, out: k });
    fade.current = window.setTimeout(() => put(NONE), OUT_MS[k]);
  };
  /** 마우스가 탭에 들었다 — k = 그 탭이 여는 창(여는 창이 없는 탭은 null). */
  const enter = (k: BarPop | null): void => {
    const on = now.current.open;
    const go = (): void => (k ? show(k, true) : put(NONE));
    if (!on || on === k || brushed.current) { go(); return; }
    brushed.current = true;
    soon(SWITCH_MS, go);
  };
  /** 마우스가 창 안으로 들었다 — 닫으려던 것을 거둔다. */
  const hold = (k: BarPop): void => show(k, true);
  /** 마우스가 탭이나 창을 떠났다. */
  const leave = (): void => soon(LEAVE_MS, hide);

  return { ...pops, show, cut, hide, enter, hold, leave };
}
