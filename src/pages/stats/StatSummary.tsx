import type { StatSummaryData } from "./summaryCalc";

/** ★ 통계 요약존(2026-12-24 · 고르는 문턱은 summaryCalc ★) — 제목 바로 아래 · 필터 위. 짧은 토막을 이어 흘린다:
 *  "12월 132게임 · 주로 4:4 빨무 / 실력 A +0.25인분 B −… / APM … / 승률 …"(요청: "너무 길어 1/4정도로 분량을 줄여줘" — 특별한 것이 없는 항목은 없다).
 *  아이콘은 쓰지 않는다(같은 날, 요청: "아이콘 사용 지양").
 *  data 가 null 이면 첫 자료를 기다리는 자리. */
export default function StatSummary({ month, solo, data }: { month: string; solo: boolean; data: StatSummaryData | null }) {
  const main = data ? [solo ? null : data.format, data.map].filter(Boolean).join(" ") : "";
  return (
    <section className="scr-stat-sum" aria-label="이 달 요약" aria-busy={!data}>
      <span className="scr-stat-sum-item">
        <b>{Number(month.slice(5, 7))}월</b>
        {!data ? <span className="scr-stat-sum-wait" aria-hidden /> : data.games === 0 ? "아직 경기가 없어요" : `${data.games.toLocaleString()}게임${main ? ` · 주로 ${main}` : ""}`}
      </span>
      {data?.notes.map((n) => (
        <span key={n.key} className="scr-stat-sum-item">
          <span className="scr-stat-sum-key">{n.key}</span>
          {n.people.map((p) => <span key={p.id} className="scr-stat-sum-who">{p.name} <b className={p.dir === "up" ? "is-up" : "is-dn"}>{p.note}</b></span>)}
        </span>
      ))}
    </section>
  );
}
