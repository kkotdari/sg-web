import { useEffect } from "react";
import type { SummaryPart } from "../../types";

/** 기다리는 자리의 예시 문장 — 서버 문장(sg-api summary.py)과 길이가 비슷하다. 이 기기에서 마지막으로 본 글자 수만큼 잘라 쓴다(월초처럼 한 문장뿐이면 한 줄). */
const SAMPLE = "12월은 가나다라가 가장 높은 참여율을 보였다. 마바사는 0.4인분이 늘어나 가장 큰 실력 향상을 보였다. 눈에 띄는 점으로 아자차의 APM이 20 감소하였다. 가나다와 카타파는 함께한 경기에서 승률 70%로 엄청난 케미를 보였다. 마바사와 아자차는 같은 팀을 하면 승률이 10%로 낮았다. 타파하는 아쉬운 승률 18%를 기록했다.";
const LEN_KEY = "stats.sumLen3";
function lastLen(solo: boolean): number {
  try { const n = Number(localStorage.getItem(`${LEN_KEY}.${solo ? "1" : "all"}`)); if (n > 0) return n; } catch { /* 처음 길이로 */ }
  return solo ? 120 : SAMPLE.length;
}

/** ★ 통계 요약존(2026-12-24, 요청: "통계 맨 위에 요약존을 만들어줘") — 제목 바로 아래 · 필터 위. 문장은 **서버가 만든다**(sg-api summary.py ★ — 참여 · 실력 ·
 *  APM · 케미 · 안 맞은 조합 · 아쉬운 승률 · 요청: "요약을 서버에서 계산해서") · 여기는 토막을 이어 그리고 tone 이 있는 토막만 굵게 한다(색은 안 칠한다 — 요청: "색깔 제거"). 옛(같은 날): 화면이 셈했다(summaryCalc).
 *  짧은 문장들 한 문단 · 아이콘 없음("너무 길어 1/4정도로" · "문장으로 표현은 해야지" · "아이콘 사용 지양"). lines 가 null 이면 첫 자료를 기다리는 자리. */
export default function StatSummary({ solo, lines }: { solo: boolean; lines: SummaryPart[][] | null }) {
  const len = lines ? lines.reduce((n, l) => n + 1 + l.reduce((m, p) => m + p.text.length, 0), -1) : 0;
  useEffect(() => {
    if (len > 0) try { localStorage.setItem(`${LEN_KEY}.${solo ? "1" : "all"}`, String(len)); } catch { /* 저장 못 해도 된다 */ }
  }, [len, solo]);
  if (!lines) return <p className="scr-stat-sum" aria-busy="true"><span className="scr-stat-sum-wait" aria-hidden>{SAMPLE.slice(0, lastLen(solo))}</span></p>;
  return (
    <p className="scr-stat-sum">
      {lines.map((line, i) => (
        <span key={i}>
          {i > 0 && " "}
          {line.map((p, j) => (p.tone ? <b key={j}>{p.text}</b> : p.text))}
        </span>
      ))}
    </p>
  );
}
