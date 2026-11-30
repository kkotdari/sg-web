import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import ModalHash from "../../utils/modalHash";
import { Spinner } from "../../components/common/Feedback";
import Select from "../../components/common/Select";
import { api, type ParticipationOut, type ParticipationRow } from "../../api/client";
import { useLockBodyScroll } from "../../utils/bodyScrollLock";
import SnapButton from "../../components/common/SnapButton";
import { cx } from "../../utils/format";

/* ★ 참여현황(2026-11-20, 요청: "회원관리 맨 위에 버튼으로 참여현황 보기 메뉴 추가 · 누르면 모달창에 달별로 내전(리그 포함), 공방, 내전공방합 참여 일수와 게임수 ·
   참여일 아래에 내전 공방 합계 · 참여게임수 아래에도 내전 공방 합계 · 정렬은 각 컬럼별로 오름차순 내림차순 가능(헤더 클릭) ·
   기간을 24시간 진짜 일 단위로 끊거나 정오~다음날 정오로 끊는 라디오 버튼" · "마감 안 한 달 조회 시 그때 기준으로 테이블 데이터 업데이트") —
   서버(sg-api participation.py)가 조회할 때마다 그 달을 지금 판으로 다시 적는다(마감은 2026-11-20 걷었다 · 옛 마감이 굳힌 기록은 남는다).
   합계 일수 = 내전이든 공방이든 하나라도 뛴 날(두 갈래를 더한 값이 아니다). 머리를 누르면 그 칸으로 줄 세움 · 한 번 더 누르면 거꾸로. */

type SortKey = "nickname" | "clanDays" | "pubDays" | "days" | "clanGames" | "pubGames" | "games";
const NUM_COLS: { key: Exclude<SortKey, "nickname">; label: string }[] = [
  { key: "clanDays", label: "내전" }, { key: "pubDays", label: "공방" }, { key: "days", label: "합계" },
  { key: "clanGames", label: "내전" }, { key: "pubGames", label: "공방" }, { key: "games", label: "합계" },
];
const BOUNDARY_KEY = "members.participation.boundary";

const monthLabel = (m: string): string => `${Number(m.slice(0, 4))}년 ${Number(m.slice(5, 7))}월`;

export default function ParticipationModal({ onClose }: { onClose: () => void }) {
  useLockBodyScroll();
  const [month, setMonth] = useState<string | null>(null);
  const [boundary, setBoundaryRaw] = useState<"midnight" | "noon">(() => {
    try { return localStorage.getItem(BOUNDARY_KEY) === "noon" ? "noon" : "midnight"; } catch { return "midnight"; }
  });
  const setBoundary = (b: "midnight" | "noon"): void => {
    setBoundaryRaw(b);
    try { localStorage.setItem(BOUNDARY_KEY, b); } catch { /* 기억 못 해도 이번 창은 된다 */ }
  };
  const [data, setData] = useState<ParticipationOut | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "days", desc: true });
  const [reload, setReload] = useState(0);
  const tableRef = useRef<HTMLTableElement>(null);
  const [snapBusy, setSnapBusy] = useState(false);
  useEffect(() => {
    let live = true;
    setBusy(true);
    setError("");
    api.getParticipation(month, boundary)
      .then((r) => { if (live) { setData(r); if (!month) setMonth(r.month); } })
      .catch((e) => { if (live) setError(e instanceof Error ? e.message : "참여현황을 불러오지 못했어요."); })
      .finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [month, boundary, reload]);

  const rows = useMemo(() => {
    const list = [...(data?.rows ?? [])];
    const k = sort.key;
    const dir = sort.desc ? -1 : 1;
    list.sort((a: ParticipationRow, b: ParticipationRow) => {
      const c = k === "nickname" ? a.nickname.localeCompare(b.nickname, "ko") : (a[k] as number) - (b[k] as number);
      return c !== 0 ? c * dir : a.nickname.localeCompare(b.nickname, "ko");
    });
    return list;
  }, [data, sort]);
  const clickSort = (key: SortKey): void => setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: key !== "nickname" }));
  const arrow = (key: SortKey): string => (sort.key === key ? (sort.desc ? " ▼" : " ▲") : "");
  const months = data?.months ?? [];
  /* ★ 스냅샷(2026-11-30, 요청: "참여현황만 스냅샷 버튼 추가 · 해당 달 스냅샷하기" · "스냅샷의 경우 스냅샷이라고 표시") — 찍은 달은 그때 숫자(지운 판도) · 다시 찍기 · 지우기(지금 판 기준으로). */
  const snapAt = data?.month === month ? data?.snapshotAt ?? null : null;
  const snapLabel = snapAt ? new Date(snapAt).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
  const snap = (drop: boolean): void => {
    if (!month || snapBusy) return;
    setSnapBusy(true);
    setError("");
    (drop ? api.dropParticipationSnapshot(month) : api.takeParticipationSnapshot(month))
      .then(() => setReload((n) => n + 1))
      .catch((e) => setError(e instanceof Error ? e.message : "스냅샷을 저장하지 못했어요."))
      .finally(() => setSnapBusy(false));
  };
  /* ★ 공방 없는 달은 한 묶음(2026-11-30, 요청: "참여현황에서 공방 없는 달은 내전 공방 합계 나누지 않고 하나로") — [참여일 | 참여 게임수] 두 칸(합계 값). */
  const noPub = !!data && data.rows.every((r) => r.pubGames === 0);
  const cols = noPub ? NUM_COLS.filter((c) => c.label === "합계") : NUM_COLS;
  const mi = month ? months.indexOf(month) : -1;

  return createPortal(
    <div className="scr-modal-overlay">
      <ModalHash hash="participation" onClose={onClose} />
      <div className="scr-modal scr-part-modal" onClick={(e) => e.stopPropagation()}>
        <div className="scr-modal-head">
          <span>참여현황</span>
          {/* 그림 복사(2026-11-30) — 조건 한 줄 + 표 */}
          <SnapButton className="scr-modal-head-snap" fileName={`참여현황-${month ?? ""}`}
            parts={() => [
              `참여현황 · ${month ? monthLabel(month) : ""} · ${boundary === "noon" ? "정오~다음날 정오" : "자정~자정"}${snapAt ? ` · 스냅샷(${snapLabel})` : ""}`,
              ...(tableRef.current ? [tableRef.current] : []),
            ]} />
          <button className="scr-icon-btn" onClick={onClose} aria-label="닫기"><X size={14} /></button>
        </div>
        <div className="scr-modal-body">
          <div className="scr-part-ctl">
            <div className="scr-stats-month scr-part-month">
              <button type="button" className="scr-month-cal-nav" aria-label="이전 달" disabled={mi < 0 || mi >= months.length - 1}
                onClick={() => setMonth(months[mi + 1])}>
                <ChevronLeft size={15} aria-hidden />
              </button>
              <Select value={month ?? ""} options={months.map((m) => ({ value: m, label: monthLabel(m) }))} onChange={setMonth} size="sm"
                placeholder={month ? monthLabel(month) : "달"} className="scr-part-month-select" />
              <button type="button" className="scr-month-cal-nav" aria-label="다음 달" disabled={mi <= 0}
                onClick={() => setMonth(months[mi - 1])}>
                <ChevronRight size={15} aria-hidden />
              </button>
            </div>
            <div className="scr-part-bound" role="radiogroup" aria-label="하루 나누기">
              <label className="scr-checkbox-field">
                <input type="radio" name="scr-part-bound" checked={boundary === "midnight"} onChange={() => setBoundary("midnight")} />
                <span>자정~자정(24시간)</span>
              </label>
              <label className="scr-checkbox-field">
                <input type="radio" name="scr-part-bound" checked={boundary === "noon"} onChange={() => setBoundary("noon")} />
                <span>정오~다음날 정오</span>
              </label>
            </div>
            {data && (
              <div className="scr-part-snaprow">
                {snapAt ? (
                  <>
                    <span className="scr-part-snap-badge">스냅샷</span>
                    <p className="scr-part-note">{snapLabel}에 찍은 숫자예요(그 뒤 지운 경기도 그대로) · 내전은 리그 포함 · 관전 제외</p>
                    <button type="button" className="scr-compact-rect-btn is-secondary" disabled={snapBusy} onClick={() => snap(false)}>다시 찍기</button>
                    <button type="button" className="scr-compact-rect-btn is-secondary" disabled={snapBusy} onClick={() => snap(true)}>지우기</button>
                  </>
                ) : (
                  <>
                    <p className="scr-part-note">지금 게임 목록 기준으로 방금 다시 셌어요 · 내전은 리그 포함 · 관전 제외</p>
                    <button type="button" className="scr-compact-rect-btn is-secondary" disabled={snapBusy || !month} onClick={() => snap(false)}
                      title="이 달 숫자를 지금 그대로 남겨요 — 나중에 경기를 지워도 이 달은 이 숫자로 보여요">이 달 스냅샷</button>
                  </>
                )}
              </div>
            )}
          </div>
          {error && <div className="scr-err">{error}</div>}
          <div className={cx("scr-part-table-wrap", busy && "is-busy")}>
            {!data && busy ? (
              <div className="scr-queen-empty"><Spinner /> 불러오는 중…</div>
            ) : (
              <table className="scr-part-table" ref={tableRef}>
                <thead>
                  <tr>
                    <th rowSpan={2} className="scr-part-name">
                      <button type="button" onClick={() => clickSort("nickname")}>회원{arrow("nickname")}</button>
                    </th>
                    {noPub ? (
                      <>
                        <th rowSpan={2} className={cx("scr-part-group", sort.key === "days" && "is-on")}><button type="button" onClick={() => clickSort("days")}>참여일{arrow("days")}</button></th>
                        <th rowSpan={2} className={cx("scr-part-group", sort.key === "games" && "is-on")}><button type="button" onClick={() => clickSort("games")}>참여 게임수{arrow("games")}</button></th>
                      </>
                    ) : (
                      <>
                        <th colSpan={3} className="scr-part-group">참여일</th>
                        <th colSpan={3} className="scr-part-group">참여 게임수</th>
                      </>
                    )}
                  </tr>
                  <tr>
                    {!noPub && NUM_COLS.map((c) => (
                      <th key={c.key} className={cx(c.label === "합계" && "is-sum", sort.key === c.key && "is-on")}
                        aria-sort={sort.key === c.key ? (sort.desc ? "descending" : "ascending") : "none"}>
                        <button type="button" onClick={() => clickSort(c.key)}>{c.label}{arrow(c.key)}</button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr><td colSpan={1 + cols.length} className="scr-part-empty">기록이 없어요</td></tr>
                  ) : rows.map((r) => (
                    <tr key={r.memberId} className={cx(r.days === 0 && "is-zero")}>
                      <td className="scr-part-name">{r.nickname}{r.status === "withdrawn" && <small> 탈퇴</small>}{r.status === "suspended" && <small> 정지</small>}</td>
                      {cols.map((c) => <td key={c.key} className={cx(c.label === "합계" && !noPub && "is-sum")}>{r[c.key]}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
