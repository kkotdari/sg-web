import type { StatSummaryData } from "./summaryCalc";

/** ★ 통계 요약존(2026-12-24 · 고르는 문턱은 summaryCalc ★) — 제목 바로 아래 · 필터 위. 짧은 문장 넷까지를 한 문단으로 잇는다:
 *  "12월은 132게임, 주로 빨무에서 4:4 경기를 했어요. 실력은 A님이 0.25인분 올랐어요. APM은 B님이 40 늘었어요. 승률은 C님이 28%로 낮아요."
 *  (요청: "너무 길어 1/4정도로 분량을 줄여줘" · "내용을 줄이고 문장으로 표현은 해야지" · "아이콘 사용 지양"). data 가 null 이면 첫 자료를 기다리는 자리. */
export default function StatSummary({ month, solo, data }: { month: string; solo: boolean; data: StatSummaryData | null }) {
  if (!data) return <p className="scr-stat-sum" aria-busy="true"><span className="scr-stat-sum-wait" aria-hidden /></p>;
  const mon = `${Number(month.slice(5, 7))}월`;
  if (data.games === 0) return <p className="scr-stat-sum"><b>{mon}</b>은 아직 경기가 없어요.</p>;
  const format = solo ? null : data.format;
  const main = data.map || format ? `주로 ${data.map ? `${data.map}에서 ` : ""}${format ? `${format} 경기를 ` : ""}했어요` : null;
  return (
    <p className="scr-stat-sum">
      <b>{mon}</b>은 {main ? `${data.games.toLocaleString()}게임, ${main}.` : `${data.games.toLocaleString()}게임을 했어요.`}
      {data.notes.map((n) => (
        <span key={n.key}> {n.key}은 {n.name}님이 <b className={n.dir === "up" ? "is-up" : "is-dn"}>{n.text}</b>.</span>
      ))}
    </p>
  );
}
