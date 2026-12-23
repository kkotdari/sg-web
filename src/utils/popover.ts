import { computePosition, autoUpdate, flip, shift, size, offset, type Placement } from "@floating-ui/dom";

interface PopoverOpts {
  matchAnchor?: boolean;
  growFromAnchor?: boolean;
  growToContent?: boolean;
  maxWidth?: number;
  placement?: Placement;
  /** 플로팅 UI 의 잘림 셈(flip·shift·size) 대신 **창 기준 단순 자리**(2026-10-26, 지적: 아이폰 홈 화면 앱에서 통계 달 고르기 창이 단추 위로 뒤집혀
   *  화면 맨 위에 붙던 것 — 크로뮴에선 안 난다) — 단추 바로 아래 · 좌우는 창 안으로 죄고 · 아래가 모자랄 때만 위로. 창 크기는 innerWidth/innerHeight. */
  simple?: boolean;
  /** simple 과 함께 — **안에서 구르는 목록**(2026-12-23 · Select roomyWidth). 아래가 모자라면 넓은 쪽에 붙이고 높이를 그 자리만큼 줄인다
   *  (simple 만으로는 높이를 안 줄여, 위아래 다 모자란 낮은 화면에서 목록 끝이 화면 밖으로 나간다). */
  scrolls?: boolean;
  /** 단추와 창 사이 틈(px · 기본 4) — PC 떠 있는 줄의 운영(2026-11-24)은 줄 윗변 위로 띄운다. */
  gap?: number;
}

const MARGIN = 8;

export function attachPopover(
  anchorEl: HTMLElement,
  floatingEl: HTMLElement,
  opts: PopoverOpts,
): () => void {
  const boundaryEl = (anchorEl.closest(".scr-modal-body") ?? anchorEl.closest(".scr-modal")) as HTMLElement | null;
  const boundary = boundaryEl ?? "clippingAncestors";

  if (opts.simple) {
    const cssMaxH = opts.scrolls ? parseFloat(getComputedStyle(floatingEl).maxHeight) || Infinity : 0;   // 우리가 줄이기 전의 제 상한
    const place = (): void => {
      const r = anchorEl.getBoundingClientRect();
      /* 폭은 스크롤바를 뺀 창(2026-11-24 — innerWidth 면 오른 끝 단추의 창이 스크롤바 밑으로 15px 잘렸다). 앱은 문서가 아니라 #scroll-root 가 스크롤하니
         그 상자의 스크롤바 앞까지(left + clientWidth) · 없으면 문서 clientWidth. */
      const sr = document.getElementById("scroll-root");
      const vw = Math.min(document.documentElement.clientWidth || window.innerWidth, sr ? sr.getBoundingClientRect().left + sr.clientWidth : Infinity);
      const w = Math.min(opts.maxWidth ?? 280, vw - MARGIN * 2);
      floatingEl.style.position = "fixed";
      floatingEl.style.width = `${w}px`;
      const h = floatingEl.offsetHeight;
      const ow = floatingEl.offsetWidth || w;   // 실제 폭(안 여백 · 테두리까지 — 상자 셈이 content-box 면 w 보다 넓다)
      const left = Math.max(MARGIN, Math.min(r.left, vw - MARGIN - ow));
      const below = r.bottom + 4;
      let top: number;
      if (opts.scrolls) {
        const want = Math.min(floatingEl.scrollHeight, cssMaxH);
        const roomDown = window.innerHeight - MARGIN - below;
        const roomUp = r.top - 4 - MARGIN;
        const up = want > roomDown && roomUp > roomDown;
        const maxH = Math.max(80, Math.min(want, up ? roomUp : roomDown));
        floatingEl.style.maxHeight = `${maxH}px`;
        top = up ? r.top - 4 - maxH : below;
      } else top = below + h <= window.innerHeight - MARGIN || r.top - 4 - h < MARGIN ? below : r.top - 4 - h;
      floatingEl.style.left = `${left}px`;
      floatingEl.style.top = `${top}px`;
    };
    const onScroll = (e: Event): void => { if (!(e.target instanceof Node && floatingEl.contains(e.target))) place(); };   // 창 안의 굴림은 자리와 무관
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", onScroll, true); };
  }

  const update = () => {
    computePosition(anchorEl, floatingEl, {
      strategy: "fixed",
      placement: opts.placement ?? "bottom-start",
      middleware: [
        offset(opts.gap ?? 4),
        flip({ boundary, padding: MARGIN }),
        shift({ boundary, padding: MARGIN }),
        size({
          boundary,
          padding: MARGIN,
          apply({ availableHeight, availableWidth, rects }) {
            floatingEl.style.maxHeight = `${Math.max(80, availableHeight)}px`;

            if (opts.matchAnchor) {
              floatingEl.style.width = `${rects.reference.width}px`;
              return;
            }
            const capped = Math.min(opts.maxWidth ?? 280, availableWidth);
            if (opts.growToContent) {
              floatingEl.style.width = "max-content";
              floatingEl.style.minWidth = `${rects.reference.width}px`;
              floatingEl.style.maxWidth = `${capped}px`;
              return;
            }
            floatingEl.style.width = opts.growFromAnchor
              ? `${Math.max(rects.reference.width, capped)}px`
              : `${capped}px`;
          },
        }),
      ],
    }).then(({ x, y }) => {
      floatingEl.style.position = "fixed";
      floatingEl.style.left = `${x}px`;
      floatingEl.style.top = `${y}px`;
    });
  };

  return autoUpdate(anchorEl, floatingEl, update);
}
