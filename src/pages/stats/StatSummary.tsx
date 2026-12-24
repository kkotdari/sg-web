import { useEffect } from "react";
import { cx } from "../../utils/format";
import type { SummaryPart } from "../../types";

/** 기다리는 자리의 예시 문장 — 서버 문장(sg-api summary.py)과 길이가 비슷하다. 이 기기에서 마지막으로 본 글자 수만큼 잘라 쓴다(월초처럼 한 문장뿐이면 한 줄). */
const SAMPLE = "12월은 132게임, 주로 빨무에서 4:4를 했어요. 참여는 가나다라가 45게임으로 가장 많았고, 마바사는 전달보다 12게임 늘었어요. 팀전은 가나다라·마바사 조합이 승률 78%로 높았고, 아자차카·타파하 조합은 22%로 낮았어요. 실력은 마바사가 0.25인분 늘었고, 아자차카는 0.12인분 줄었어요. APM은 가나다라가 40 늘었고, 타파하는 30 줄었어요.";
const LEN_KEY = "stats.sumLen";
function lastLen(solo: boolean): number {
  try { const n = Number(localStorage.getItem(`${LEN_KEY}.${solo ? "1" : "all"}`)); if (n > 0) return n; } catch { /* 처음 길이로 */ }
  return solo ? 55 : SAMPLE.length;
}

/** ★ 통계 요약존(2026-12-24, 요청: "통계 맨 위에 요약존을 만들어줘") — 제목 바로 아래 · 필터 위. 문장은 **서버가 만든다**(sg-api summary.py ★ — 참여 · 승률(1:1 · 팀전) ·
 *  실력(클랜 · 인분 · 생산력 · 전투력) · APM 분야마다 그 달 두드러진 하나씩 · 요청: "요약을 서버에서 계산해서") · 여기는 토막을 이어 그리고 좋고 나쁨의 색만 칠한다. 옛(같은 날): 화면이 셈했다(summaryCalc).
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
          {line.map((p, j) => (p.tone ? <b key={j} className={cx(p.tone === "up" && "is-up", p.tone === "dn" && "is-dn")}>{p.text}</b> : p.text))}
        </span>
      ))}
    </p>
  );
}
