import type { SummaryPart } from "../../types";

/** ★ 통계 요약존(2026-12-24, 요청: "통계 맨 위에 요약존을 만들어줘") — 제목 바로 아래 · 필터 위. 문장은 **서버가 만든다**(sg-api summary.py ★ — 1:1 강자 · 팀전 조합 ·
 *  APM · 요청: "요약을 서버에서 계산해서") · 여기는 토막을 이어 그리고 색만 칠한다. 옛(같은 날): 화면이 셈했다(summaryCalc).
 *  짧은 문장 한 문단 · 아이콘 없음("너무 길어 1/4정도로" · "문장으로 표현은 해야지" · "아이콘 사용 지양") · 붉은 칠 없음("안좋은거는 기분안나쁘게"). lines 가 null 이면 첫 자료를 기다리는 자리. */
export default function StatSummary({ lines }: { lines: SummaryPart[][] | null }) {
  if (!lines) return <p className="scr-stat-sum" aria-busy="true"><span className="scr-stat-sum-wait" aria-hidden /></p>;
  return (
    <p className="scr-stat-sum">
      {lines.map((line, i) => (
        <span key={i}>
          {i > 0 && " "}
          {line.map((p, j) => (p.tone ? <b key={j} className={p.tone === "up" ? "is-up" : undefined}>{p.text}</b> : p.text))}
        </span>
      ))}
    </p>
  );
}
