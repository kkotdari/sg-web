import { toCanvas } from "html-to-image";

/* ★ 화면 조각을 그림으로(2026-11-30, 요청: "스샷 버튼 넣어줘 화면의 표나 차트를 그림파일로 복사 — 회원 참여현황 · 통계(필터 조건과 그리드만) · 일대일 실력 순위 · 역대 퀸").
   조각(요소)과 글줄(조건 요약)을 위에서 아래로 한 장에 잇는다 · 바탕은 지금 테마 바탕 · 2배 화소(큰 표는 MAX_PX 안으로 줄임).
   복사는 클립보드 그림(ClipboardItem — 사파리는 누름 안에서 약속을 넘겨야 해서 Promise 를 그대로 건넨다) · 안 되면 PNG 내려받기. */

export type SnapPart = HTMLElement | string;

const PAD = 16;
const GAP = 10;
/** 한 장 화소 상한 — iOS 사파리 캔버스 한도(약 16.7M 화소)보다 넉넉히 아래(큰 표를 2배로 그리면 넘어 실패했다 · 2026-12-01). */
const MAX_PX = 12_000_000;
/** 그림(아바타 등) 받기 시간 상한 — 하나가 늦으면 전체가 기다렸다. 넘으면 빈 그림으로(2026-12-01). */
const FETCH_MS = 4000;
/** 1×1 투명 — 다른 출처 그림(아바타)을 못 받으면 이것으로(그림 하나 때문에 통째로 실패하지 않게). */
const BLANK = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

function themeColor(name: string, fallback: string): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

/** 그릴 크기(CSS px) — 일부러 잘라 둔 상자(접힌 통계 표 · overflow clip/hidden)는 보이는 폭 그대로 · 스크롤 상자는 펼친다. */
function partSize(el: HTMLElement): { w: number; h: number; clipX: boolean; overflow: string } {
  const cs = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  const clipX = /clip|hidden/.test(cs.overflowX);
  return {
    w: Math.ceil(clipX ? r.width : Math.max(el.scrollWidth, r.width)),
    h: Math.ceil(Math.max(el.scrollHeight, r.height)),
    clipX, overflow: cs.overflow,
  };
}

async function partCanvas(el: HTMLElement, bg: string, ratio: number): Promise<HTMLCanvasElement> {
  const { w, h, clipX, overflow } = partSize(el);
  const signal = typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(FETCH_MS) : undefined;
  const opts = {
    pixelRatio: ratio, backgroundColor: bg, width: w, height: h, imagePlaceholder: BLANK, cacheBust: false,
    /* ★ 글꼴은 안 심는다(2026-12-01, 지적: "스샷 기능이 불안정 · 실패도 많고 엄청 느려") — 웹 글꼴(Noto Sans KR 조각 수십 개 · Pretendard)을 매번 받아 심느라 느리고
       다른 출처 CSS 에서 자주 실패했다. 그림 속 글은 기기 글꼴(맑은 고딕 · Apple SD 산돌고딕 …)로 — 같은 글꼴 이름 줄의 다음 후보. */
    skipFonts: true,
    fetchRequestInit: signal ? { signal } : undefined,
    /* 스크롤 상자(창 몸 · 표 감싸개)는 펼쳐서 다 담는다 · 담지 않을 것(이 단추 등)은 data-snap-skip. */
    style: { maxHeight: "none", height: `${h}px`, width: `${w}px`, overflow: clipX ? overflow : "visible", margin: "0" },
    filter: (n: Node) => !(n instanceof HTMLElement && n.dataset.snapSkip !== undefined),
  };
  /* 사파리(웹킷)는 첫 그리기에서 글꼴 · 그림이 빠지곤 한다 — 한 번 더 그린다. */
  if (/AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Android/.test(navigator.userAgent)) await toCanvas(el, opts).catch(() => undefined);
  return toCanvas(el, opts);
}

export async function snapToBlob(parts: SnapPart[]): Promise<Blob> {
  const bg = getComputedStyle(document.body).backgroundColor || themeColor("--void", "#ffffff");
  const fg = themeColor("--text", "#111111");
  const font = getComputedStyle(document.body).fontFamily || "sans-serif";
  /* 배율 — 기본 2배 · 다 합친 넓이가 MAX_PX 를 넘으면 줄인다(최소 1배 · 그래도 넘으면 1배 아래로). */
  const sizes = parts.filter((p): p is HTMLElement => typeof p !== "string").map(partSize);
  const areaW = Math.max(320, ...sizes.map((z) => z.w)) + PAD * 2;
  const areaH = sizes.reduce((a, z) => a + z.h, 0) + parts.length * 40 + PAD * 2;
  const RATIO = Math.min(2, window.devicePixelRatio > 1 ? 2 : 1.5, Math.sqrt(MAX_PX / (areaW * areaH)));
  const pieces: ({ kind: "img"; c: HTMLCanvasElement } | { kind: "txt"; t: string })[] = [];
  for (const p of parts) {
    if (typeof p === "string") { if (p.trim()) pieces.push({ kind: "txt", t: p }); continue; }
    pieces.push({ kind: "img", c: await partCanvas(p, bg, RATIO) });
  }
  const TXT = 15 * RATIO;
  const LINE = Math.round(TXT * 1.5);
  const FONT = `700 ${TXT}px ${font}`;
  /* 글줄은 그림 폭에 맞춰 ' · ' 마디로 줄을 나눈다(폰처럼 표가 좁으면 조건 줄이 잘렸다) — 표가 아주 좁으면 글 폭(최대 600px)까지 그림을 넓힌다. */
  const meas = document.createElement("canvas").getContext("2d");
  if (meas) meas.font = FONT;
  const textW = (t: string): number => (meas ? meas.measureText(t).width : t.length * TXT * 0.6);
  const imgW = Math.max(0, ...pieces.map((x) => (x.kind === "img" ? x.c.width : 0)));
  const longest = Math.max(0, ...pieces.map((x) => (x.kind === "txt" ? textW(x.t) : 0)));
  const inner = Math.max(320 * RATIO, imgW, Math.min(longest, 600 * RATIO));
  const wrap = (t: string): string[] => {
    const out: string[] = [];
    let cur = "";
    for (const seg of t.split(" · ")) {
      const next = cur ? `${cur} · ${seg}` : seg;
      if (cur && textW(next) > inner) { out.push(cur); cur = seg; } else cur = next;
    }
    if (cur) out.push(cur);
    return out;
  };
  const lines = new Map<number, string[]>(pieces.map((x, i) => [i, x.kind === "txt" ? wrap(x.t) : []]));
  const width = inner + PAD * 2 * RATIO;
  const height = pieces.reduce((h, x, i) => h + (x.kind === "img" ? x.c.height : LINE * (lines.get(i)?.length ?? 1)), 0)
    + GAP * RATIO * Math.max(0, pieces.length - 1) + PAD * 2 * RATIO;
  const out = document.createElement("canvas");
  out.width = width;
  out.height = height;
  const g = out.getContext("2d");
  if (!g) throw new Error("그림을 만들지 못했어요.");
  g.fillStyle = bg;
  g.fillRect(0, 0, width, height);
  let y = PAD * RATIO;
  for (const [i, x] of pieces.entries()) {
    if (x.kind === "img") {
      g.drawImage(x.c, PAD * RATIO, y);
      y += x.c.height;
    } else {
      g.fillStyle = fg;
      g.font = FONT;
      g.textBaseline = "middle";
      for (const ln of lines.get(i) ?? [x.t]) {
        g.fillText(ln, PAD * RATIO, y + LINE / 2);
        y += LINE;
      }
    }
    y += GAP * RATIO;
  }
  return new Promise((res, rej) => out.toBlob((b) => (b ? res(b) : rej(new Error("그림을 만들지 못했어요."))), "image/png"));
}

/** 클립보드에 그림으로 — 안 되면(권한 · 옛 브라우저) PNG 를 내려받는다. 어떻게 됐는지 돌려준다. */
export async function copySnap(parts: () => SnapPart[], fileName: string): Promise<"copied" | "saved"> {
  const blob = snapToBlob(parts());
  try {
    if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") throw new Error("no clipboard");
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    return "copied";
  } catch {
    const b = await blob;
    const url = URL.createObjectURL(b);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileName}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    return "saved";
  }
}
