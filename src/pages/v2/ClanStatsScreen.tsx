import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { createPortal } from "react-dom";
import { ChevronsLeft, ChevronsRight, Crown, ListOrdered, Users, Wrench } from "lucide-react";
import TeamBuilderModal from "../../modals/TeamBuilderModal";
import RatingBoardModal from "./RatingBoardModal";
import QueenHistoryModal from "./QueenHistoryModal";
import { LoadingMark } from "../../components/common/Feedback";
import ChipInput, { type ChipOpt } from "../../components/common/ChipInput";
import { useUrlState } from "../../hooks/useUrlState";
import Select, { type SelectOption } from "../../components/common/Select";
import { currentMonthValue, fmt, monthInputToRange, serverMs, shiftMonthValue, yearMonthLabel } from "../../utils/date";
import { kindQuery, kindTabOf, monthOfPeriod } from "../stats/statQuery";
import SnapButton from "../../components/common/SnapButton";
import StatGrid, { WpaHelp, type StatSortKey, type StatVoteCtl } from "../stats/StatGrid";
import StatSummary from "../stats/StatSummary";
import { statSummary } from "../stats/summaryCalc";
import { calcRowOf, combinedTier, statTrendMonths, TREND_MONTHS, wpaOf, type StatTrendData, type TrendEntry } from "../stats/StatTrend";
import { useIsMobile } from "../../hooks/useIsMobile";
import { useAppStore } from "../../store/appStore";
import { api } from "../../api/client";
import { memberMatchesTerm, normalizeSearchText } from "../../utils/memberSearch";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { cx } from "../../utils/format";
import { showToast } from "../../components/common/Toast";
import StatsPoll from "../../components/stats/StatsPoll";
import type { BaseRace, ClanBreakdownEntry, GameResultStatsResponse, Member, MemberStats, MemberStatsEntry } from "../../types";

/* (걷음 2026-11-17, 요청: 정렬 줄 왼쪽 "정렬 · 여러 기준 · 종합 WPA/티어" 제거) 정렬 자 이름(sortLabel · 정렬 줄 "정렬: 전체 승률 › APM") — 고른 자는 표 머리 화살표가 보인다. */


const EMPTY_STATS: MemberStats = {
  plays: 0, wins: 0, losses: 0, draws: 0, winRate: 0, bests: 0,
  avgApm: null, avgEapm: null, avgCmd: null, avgEcmd: null, avgBuild: null, truthMix: null, avgWorker5: null, mixPlays: null, mixSeconds: null, upPlays: null,
};

/* (걷음 2026-12-23, 요청: "유형 구분 없애기") 종족구성별 전적(CompRecords · 2026-10-20) — 4:4 · 3:3 · 2:2 를 골랐을 때만 서던 표라 그 탭들이 없어지며 설 자리가 없다
   (전체에는 안 보인다 — 2026-10-20, 요청: "팀전 전체에서 종족구성별 전적 숨기기"). 옛 코드는 git 기록에 · 서버는 팀전만 묻는 조회(0102)에 아직 clanComps 를 낸다. */

/** 주소 u= → 칩. 칩 배열(JSON)이 아니면 옛 한 줄 검색어 — 띄어쓰기·쉼표로 끊는다. */
function chipsOfUrl(raw: string): string[] {
  if (raw.startsWith("[")) {
    try {
      const v: unknown = JSON.parse(raw);
      if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string" && x.trim() !== "");
    } catch { /* 옛 글로 읽는다 */ }
  }
  return raw.split(/[\s,]+/).filter(Boolean);
}

/* ★ 통계 잠시 닫음(2026-11-12, 요청: "통계 페이지 임시 작업중이라고 팝업띄우고 비활성화" → "뒤는 보이게") — 화면은 그대로 그려 뒤가 보이고, 누르기 · 포커스만 막는다(inert).
   가운데에 닫기 없는 작업 중 팝업(배경 막 없이 · .scr-modal-overlay 는 display contents). 머리줄 · 아래 탭은 막지 않아 다른 화면으로 갈 수 있다. 다시 닫으려면 true.
   (2026-11-13 다시 엶 — 요청: "통계 열고") */
const STATS_PAUSED = false;
/* ★ 정확도 작업 알림(2026-11-13, 요청: "통계화면 반투명한 토스트 10초간 띄우기 · 현재 정확도 높이는 작업중이라 변경될 수 있다고") — 들어올 때마다 10초 · 반투명(뒤 표가 비친다) ·
   누르면 바로 닫힌다. 작업이 끝나면 false.
   (2026-11-15 걷음, 요청: "통계 들어가면 지금 토스트 없애고 대신 아래쪽에 poll 뜨게" — components/stats/StatsPoll ★) */
const ACCURACY_NOTICE = false;

function StatsPausedNotice() {
  return createPortal(
    <div className="scr-modal-overlay">
      <div className="scr-modal scr-modal-sm scr-modal-confirm scr-stats-paused" role="alertdialog" aria-label="통계 작업 중">
        <div className="scr-confirm-head">
          <Wrench size={18} className="scr-confirm-icon" />
          <span>통계 작업 중</span>
        </div>
        <p className="scr-confirm-msg">통계 페이지는 임시로 작업 중이에요. 작업이 끝나면 다시 열게요.</p>
      </div>
    </div>,
    document.body,
  );
}

/** ★ 티어 칸 위아래 표 화면 스위치(2026-11-16, 요청: "기능은 살려두되 화면에 실제 출시는 안 할게") — false 면 다이얼을 안 세우고 내 표도 안 받는다
 *  (서버 sg-api tier_votes · 덤 셈은 그대로 — 표가 없으니 덤도 0). 출시는 이 값만 true 로. */
const TIER_VOTE_ON = false;

/** ISO 때 → 이 기기 날짜(YYYY-MM-DD) · 못 읽으면 null. */
function dayOf(iso: string | null | undefined): string | null {
  const t = serverMs(iso);
  return Number.isFinite(t) ? fmt(new Date(t)) : null;
}
/** ★ 통계에 드는 사람(2026-11-16) — 그 기간에 회원이던 사람만.
 *  · 가입(요청: "통계 목록에 노출되는 사람은 가입일 이후인 사람만" · "클랜 전체 줄도 조회되는 사람 수로") — 조회 기간 끝(to)이 가입일보다 앞이면 뺀다(10월 가입자는 7 · 8 · 9월 조회에 없다).
 *  · 탈퇴(요청: "탈퇴일이 조회 기간 시작보다 앞인 경우도 제외") — 탈퇴한 사람은 탈퇴일이 조회 기간 시작(from) 이후면 넣는다(그 기간에 회원이었다) · 앞이면 뺀다.
 *    전체 기간(시작 · 끝이 없음)은 탈퇴자도 다 넣는다. 탈퇴일을 모르는 옛 응답의 탈퇴자는 옛처럼 뺀다. 정지(suspended)는 옛처럼 늘 뺀다.
 *  서버에 보내는 명단이라 목록 · 명수 · 클랜 전체(평균) 줄 · 편성 집계가 다 이 사람들로만이다. */
function statMembers(members: readonly Member[], range: { from: string; to: string }): Member[] {
  return members.filter((m) => {
    /* ★ 상태 이력(2026-11-30, 요청: "회원이 활동중인지 정지인지 · 1:n 으로 이력 · 탈퇴 후 다시 들어올 수도" · 정지 기간은 뺀다(가)) — 그 기간에 활동(active) 토막이
       하루라도 겹친 사람만(토막이 끝난 날 = 상태를 바꾼 날도 그날은 활동). 전체 기간은 활동한 적이 있으면. 이력이 없는 옛 응답만 아래 옛 셈. */
    if (m.statusPeriods && m.statusPeriods.length > 0) {
      return m.statusPeriods.some((p) => {
        if (p.status !== "active") return false;
        const a = dayOf(p.startedAt);
        const b = p.endedAt ? dayOf(p.endedAt) : null;
        return !(range.to && a && a > range.to) && !(range.from && b && b < range.from);
      });
    }
    if (m.status === "suspended" || m.status === "pending") return false;   // 승인 대기도 뺀다(2026-11-20, 요청: "통계에 승인대기중인 회원은 빼기")
    const joined = dayOf(m.createdAt);
    if (range.to && joined && joined > range.to) return false;
    if (m.status === "withdrawn") {
      const left = dayOf(m.withdrawnAt);
      if (!left) return false;
      if (range.from && left < range.from) return false;
    }
    return true;
  });
}

export default function ClanStatsScreen() {
  const members = useAppStore((s) => s.members);
  const isMobile = useIsMobile();
  useEffect(() => {
    if (ACCURACY_NOTICE) showToast("지금 정확도를 높이는 작업 중이라 수치가 바뀔 수 있어요.", { kind: "info", ms: 10_000, faint: true, bottom: true });
  }, []);
  /* 유저 검색 = 칩 입력(2026-10-21, 요청: "통계 검색창 칩형태로 변경(게임목록처럼)") — 칩을 담거나 빼는 순간 걸린다 · 주소 u= 는 칩 배열(JSON).
     옛 한 줄 검색어(띄어쓰기로 이은 글)로 들어오면 낱말마다 칩 하나로 읽는다. */
  const [userRaw, setUserRaw] = useUrlState("u");
  const users = useMemo(() => chipsOfUrl(userRaw), [userRaw]);
  const setUsers = (next: string[]): void => setUserRaw(next.length ? JSON.stringify(next) : "");
  const activeMembers = useMemo(() => members.filter((m) => m.status !== "withdrawn" && m.status !== "suspended" && m.status !== "pending"), [members]);
  const userOpts = useMemo<ChipOpt[]>(() => activeMembers.map((m) => ({ value: m.nickname, member: m })), [activeMembers]);
  /* 팀 구성하기(2026-10-31, 요청: "팀구성하기를 다시 통계화면으로 옮기고 · 로직을 티어 계산 로직을 재사용" — 2026-10-24 배치 화면으로 갔던 것을 되돌림) —
     인분은 최신 달(이번 달)부터 거슬러 판이 넉넉한 달 것(TeamBuilderModal · 보는 기간과 무관). */
  const [teamBuilder, setTeamBuilder] = useState(false);
  /* ★ 래더를 통계 1:1 로 합침(2026-11-18, 요청: "래더를 통계의 1:1 필터 적용으로 통합 · WPA 있던 자리에 랭크포인트 획득 · 실제실력순위랑 역대퀸은 1:1 옆에 아이콘으로 —
     리스트표 아이콘과 퀸 아이콘 · 1:1 선택 시에만 아이콘 두 개가 활성화 · 래더 화면은 숨김") — 두 창은 래더 화면의 그것 그대로(RatingBoardModal · QueenHistoryModal ·
     회원 풀 = 정지 · 탈퇴 뺀 회원). 역대 퀸이 셀 첫 달은 창을 처음 열 때 한 번 묻는다(가장 오래된 판의 달). */
  const [soloModal, setSoloModal] = useState<"rating" | "queens" | null>(null);
  const soloPool = useMemo(() => members.filter((m) => m.status !== "withdrawn" && m.status !== "suspended" && m.status !== "pending").map((m) => m.id).sort(), [members]);
  const [firstMonth, setFirstMonth] = useState<string | null>(null);
  useEffect(() => {
    if (soloModal !== "queens" || firstMonth) return undefined;
    let live = true;
    api.getGameResultsPage({ sort: "oldest", limit: 1 }).then((p) => { if (live) setFirstMonth(p.items[0]?.date.slice(0, 7) ?? null); }).catch(() => undefined);
    return () => { live = false; };
  }, [soloModal, firstMonth]);
  /* 정렬은 여러 자를 **누른 차례대로**(2026-10-22, 요청: "통계 그리드 정렬 순서 여러 개(순서 O) 적용") — 안 고른 머리를 누르면 끝에 붙고, 고른 머리를 누르면 빠진다(하나는 남는다).
     머리를 눌러 고르고(요청: "정렬은 머리 터치로 변경 · 헤더에 정렬 단추") 고른 차례는 정렬 줄 "정렬: 전체 승률 › APM" 에 하나씩 붙고 빠진다(요청: "누르면 '정렬:' 옆에 하나씩 나오고 없어짐").
     다 빼면 기본 차례만(줄에 "기본"). 머리를 누르는 셈(켜고 끄기 · 폰 전적 머리의 승률 → 게임수 → 끔)은 StatGrid 가 한다.
     한때(같은 날): 정렬 탭 · 탭 옆 "승률순 × > 참여순 × 적용중" 줄 · 탭 앞/위 차례 숫자. 고른 자들로 가린 뒤에도 같으면 늘 쓰던 차례(참여 → 승률 → APM → 커맨드). */
  /* 기본 정렬 = 티어(2026-10-28, 요청: "기본정렬 티어순" · 옛: 전체 승률) — 티어 칸이 없는 1:1 조회에선 티어를 빼고 본다(아래 shownSort). */
  /* ★ 기본 정렬 = 종합 인분(2026-11-23, 요청: "기본 정렬기준은 종합인분" — 티어 없어도 인분 차례 · 아래 compareData ★) ·
     되물림(같은 날): 주종족 인분("주종족티어를 기본 정렬 기준으로 하되 티어가 아닌 인분으로"). */
  /* ★ 기본 정렬 = 주종족 인분(2026-11-23 저녁, 요청: "주종족을 맨 왼쪽으로 옮기고 순위도 주종 기준으로" · 주종족 = 10판 넘은 종족 가운데 인분 최고) · 옛(같은 날): 종합 인분. */
  /* 같은 날 저녁 되물림(요청: "대표종족 티어 컬럼 숨기고 기본정렬도 종합 인분으로 다시") — 종합 인분. */
  const DEFAULT_SORT: StatSortKey = "tier";
  const [sortKeys, setSortKeys] = useState<StatSortKey[]>([DEFAULT_SORT]);
  /* 복수 기준 토글(2026-10-24, 요청: "통계 기준 1개로 하고 복수 기준하고 싶으면 맨 위에 복수 기준 정렬 토글 켜기") — 기본은 하나(머리를 누르면 그 자로 갈아탐).
     끄는 순간 여럿이 쌓여 있었으면 첫 자(맨 먼저 누른 것)만 남긴다. */
  /* (걷음 2026-11-17 · 정렬 줄 왼쪽 제거와 함께) 여러 기준 체크박스 — 머리를 누르면 늘 그 자 하나로 갈아탄다. */
  const multiSort = false;
  /* 종족별 펼치기/접기(2026-11-04, 요청: "통계에 기본은 종합(전체 종족 평균) · 테란 프로토스 저그 접혀 있다가 …" → 같은 날 "펼치기 접기 개념이라 종합도 원래부터
     폭을 좁게 · 종족별 펼치기는 종합 위쪽 오른끝에" — 단추는 표 안 종합 머리 오른끝(StatGrid) · 옛 자리: 정렬 줄 복수 기준 옆) —
     기본은 접힘(종합 묶음만) · 기기마다 기억. 숨길 때 종족 칸으로 고른 정렬은 뺀다(안 보이는 칸으로 줄 세우지 않게 · 다 빠지면 처음 값). */
  /* 폰은 **늘 펼친 채로 시작**(같은 날, 요청: "모바일 통계는 각 종족 전체 펼친 상태로 시작") — 기억은 PC 만 읽는다(폰에서 접어도 다음엔 펼침). */
  /** 보이는 표 폭(StatGrid onVisW · 접혀 종합만일 때) — 정렬 줄을 그만큼으로 죈다. */
  const [sortW, setSortW] = useState<number | null>(null);
  /* 폰도 기본은 접힘(2026-11-09, 요청: "좁은 폰도 피시랑 똑같이 · 기본은 종족별 접힌 상태로" — 옛: 폰은 늘 펼침) · 폰은 기억하지 않는다(늘 접힌 채 연다). */
  const [showRaces, setShowRacesRaw] = useState(() => { if (isMobile) return false; try { return localStorage.getItem("stats.showRaces") === "1"; } catch { return false; } });
  const toggleRaces = (): void => {
    const next = !showRaces;
    setShowRacesRaw(next);
    if (!isMobile) try { localStorage.setItem("stats.showRaces", next ? "1" : "0"); } catch { /* 저장 못 해도 이번 화면은 된다 */ }
    if (!next) { const rest = sortKeys.filter((k) => !k.includes(":") || k.startsWith("주종족:")); setSortKeys(rest.length > 0 ? rest : [DEFAULT_SORT]); }   // 주종족 묶음은 접어도 보인다
  };
  /* 목록 거르기의 바탕 — 정지만 뺀 사람(탈퇴자도 그 기간에 회원이었으면 서버 명단 · 아래 statMembers ★ 에 들어 줄이 선다 · 유저 검색으로도 찾는다). */
  const matchedMembers = useMemo(() => {
    const terms = users.map((u) => normalizeSearchText(u).trim()).filter(Boolean);
    return members.filter((m) => m.status !== "suspended" && m.status !== "pending" && (terms.length === 0 || terms.some((t) => memberMatchesTerm(m, t))));
  }, [members, users]);

  /* ★ 필터 — 달 하나 · 일대일만(2026-12-23 개편 · 아래 .scr-stats-filter ★ · 맵은 안 고른다). 둘 다 주소에 산다(period · size — 옛 열쇠 이름 그대로라 ?size=1 링크가 살아 있다).
     달의 기본은 이번 달(2026-10-28, 요청: "조회 최근달로 변경") · 옛 주소(날짜 지정 · 오늘 · 전체 · 여러 달)는 달 하나로 읽는다(statQuery monthOfPeriod ★). */
  const [periodRaw, setPeriod] = useUrlState("period", currentMonthValue());
  const month = monthOfPeriod(periodRaw);
  const [kindRaw, setKind] = useUrlState("size", "all");
  const kind = kindTabOf(kindRaw);
  /* 고를 달 목록(서버 stats/filters) — 들어올 때 한 번. 못 받아도 이번 달은 그대로 볼 수 있다. */
  const [picks, setPicks] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    api.getStatsFilters().then((p) => { if (live) setPicks(p.months); }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  /* 달 — 통계에 드는 판이 있는 달 + 이번 달(판이 아직 없어도 기본값) + 지금 보는 달(옛 주소) · 새 달부터. */
  const monthOpts = useMemo<SelectOption[]>(
    () => [...new Set([currentMonthValue(), month, ...picks])].sort().reverse().map((m) => ({ value: m, label: yearMonthLabel(m) })),
    [picks, month],
  );
  interface StatsView {
    key: string;
    /** 이 자료를 물은 유형(전체 · 1:1) — 표의 칸은 이것을 따른다(아래 shownKind ★). */
    kind: typeof kind;
    /** 이 자료의 달 — 요약존은 고른 달이 아니라 지금 보이는 자료의 달을 말한다(표와 같게). */
    month: string;
    memberIds: string[];
    stats: Record<string, MemberStatsEntry>;
    /** 달별 변화("YYYY-MM" → 회원 → 줄) — 응답 trend 를 회원별로 펼친 것. */
    trend: Record<string, Record<string, MemberStatsEntry>> | null;
    /** 달별 평균 줄(응답 trendClan 에 trendGames 의 경기 수를 얹은 것 · 2026-10-25 평균 행 팝오버). */
    trendClan: Record<string, TrendEntry> | null;
    clan: MemberStatsEntry | null;
    /** 실제 경기 수(응답 clanGames · 2026-12-23) — clan.overall.plays 는 사람이 뛴 횟수라 몇 배 크다. */
    clanGames: number;
    /** 많이 한 맵 · 편성(응답 clanMaps · clanFormats · 요약존). */
    maps: ClanBreakdownEntry[];
    formats: ClanBreakdownEntry[];
  }
  const [view, setView] = useState<StatsView | null>(null);
  /* ★ '일대일만'을 켜고 끄면 새 자료가 올 때까지 **옛 표를 옛 칸 그대로** 둔다 — 달을 바꿀 때와 똑같이(로딩 표시만 얹힌다 · 흐리게 하지 않는다)(2026-12-23, 요청: "일대일만 온오프시 로딩중엔 기존 화면 보이게 · 흐리게 안하기 · 월 바꾸듯 똑같이") —
     유형마다 칸이 달라(WPA/티어 ↔ 랭크P) 칸은 고른 유형이 아니라 **지금 보이는 자료의 유형**을 따르고, 자료가 오면 칸 · 값이 함께 바뀐다.
     되물림(같은 날): 칸만 먼저 바뀌어 옛 자료가 새 칸에 한 번 그려짐("현재 데이터로 표시되서 한번 바뀜") → 표를 내리고 로딩만. */
  const shownKind = view?.kind ?? kind;
  /* ★ 티어는 **유형 전체**일 때만(2026-10-28, 요청: "티어는 맵 전체일 때만 표시 · 팀전 전체 맵 전체일 때만") — 티어는 내전 전체(팀전 + 1:1 · 2026-12-23,
     요청: "티어도 일대일 포함 내전 전체로") 판으로 매기므로 그 조회에서만 칸의 게임수 · 승률과 같은 판을 본다. */
  /* (2026-11-23 저녁, 요청: "티어는 월별에서만 나오면 돼") — 기간이 이제 늘 한 달이라 따로 가르지 않는다(2026-12-23 · 날짜 지정 걷음). */
  const showTier = shownKind === "all";
  /* ★ 티어 칸 위아래 표(StatGrid StatVoteCtl ★ · 2026-11-16, 요청: "사람별로 11월 전체 팀전 티어 조회 때만") — 한 달 · 유형 전체 · 맵 전체 · 로그인한 사람에게,
     서버가 그 달을 열어 둔 때만(sg-api tier_votes VOTE_MONTHS) 다이얼이 선다. 누르면 내 표를 바로 바꾸고(낙관) 서버에 낸 뒤 표를 다시 받는다(덤 · 티어 · 차례가 서버 셈으로). */
  const me = useAppStore((s) => s.user);
  const voteMonth = TIER_VOTE_ON && kind === "all" && me ? month : null;
  const [voteMine, setVoteMine] = useState<{ month: string; mine: Record<string, number> } | null>(null);
  const [voteBusy, setVoteBusy] = useState<string | null>(null);
  const [statsTick, setStatsTick] = useState(0);
  useEffect(() => {
    if (!voteMonth) { setVoteMine(null); return undefined; }
    let alive = true;
    api.getTierVotes(voteMonth).then((r) => { if (alive) setVoteMine(r.open ? { month: voteMonth, mine: r.mine } : null); })
      .catch(() => { if (alive) setVoteMine(null); });
    return () => { alive = false; };
  }, [voteMonth]);
  const onVote = useCallback((memberId: string, value: -1 | 0 | 1) => {
    if (!voteMine) return;
    const { month: vm } = voteMine;
    const put = (v: number) => setVoteMine((cur) => {
      if (!cur || cur.month !== vm) return cur;
      const mine = { ...cur.mine };
      if (v) mine[memberId] = v; else delete mine[memberId];
      return { ...cur, mine };
    });
    const prev = voteMine.mine[memberId] ?? 0;
    put(value);
    setVoteBusy(memberId);
    api.setTierVote(vm, memberId, value)
      .then(() => setStatsTick((t) => t + 1))
      .catch((e) => { put(prev); showToast(e instanceof Error ? e.message : "표를 내지 못했어요.", { kind: "warn" }); })
      .finally(() => setVoteBusy(null));
  }, [voteMine]);
  const voteCtl = useMemo<StatVoteCtl | null>(
    () => (voteMine ? { mine: voteMine.mine, selfId: me?.id ?? null, busy: voteBusy, onVote } : null),
    [voteMine, me, voteBusy, onVote],
  );
  /** 실제로 쓰는 정렬 — 티어 칸이 없는 조회엔 티어를 빼고, 남는 게 없으면 전체 승률. */
  const shownSort = useMemo<StatSortKey[]>(() => {
    /* 랭크포인트(rp)는 1:1 에만 있는 칸(아래 ★ 래더 합침) — 다른 조회에선 그 자를 뺀다. */
    if (showTier) { const t = sortKeys.filter((k) => k !== "rp"); return t.length > 0 ? t : [DEFAULT_SORT]; }
    /* 1:1 은 WPA 칸도 없다(2026-11-17 · StatGrid noWpa) — 그 자로는 줄 세우지 않는다. */
    const rest = sortKeys.filter((k) => k !== "tier" && !k.endsWith(":tier") && k !== "wpa" && !k.endsWith(":wpa") && !(shownKind !== "1" && k === "rp"));
    /* 1:1 의 기본 = 랭크포인트 획득 내림차순(래더 표의 순서 · 2026-11-18) · 그 밖은 전체 승률. */
    return rest.length > 0 ? rest : [shownKind === "1" ? "rp" : "rate"];
  }, [sortKeys, showTier, shownKind]);
  useEffect(() => () => {
    const q = new URLSearchParams(window.location.search);
    if (!q.has("period") && !q.has("size") && !q.has("map")) return;
    q.delete("period");
    q.delete("size");
    q.delete("map");
    const qs = q.toString();
    window.history.replaceState(
      window.history.state, "",
      `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`,
    );
  }, []);
  const listRef = useRef<HTMLDivElement>(null);   // 그림 복사(SnapButton)가 표를 찾는 자리
  const queryKey = useMemo(
    () => ({
      /* 서버엔 늘 클랜원 전부 — 클랜원 전체 줄이 유저 검색에 안 흔들리게(2026-10-21, 요청: "유저 필터가 들어가도 클랜원 전체 데이터는
         그거에 무관해야"). 검색은 아래 줄만 거른다(viewMembers) · 그래서 칩을 바꿔도 다시 안 불러온다. */
      /* ★ 가입한 뒤의 기간만(2026-11-16 · 아래 viewMembers 옛 거르기를 여기로 — 같은 날 "클랜 전체 줄도 조회되는 사람 수로 계산") — 조회 기간의 끝이 가입일보다
         앞인 사람은 서버에 안 보낸다 → 목록 · 명수 · 클랜 전체(평균) 줄 · 편성 집계가 다 그 사람들로만. */
      memberIds: statMembers(members, monthInputToRange(month)).map((m) => m.id).sort().join(","),
      month,
      kind,
    }),
    [members, month, kind],
  );
  const queryKeySignature = useMemo(() => JSON.stringify(queryKey), [queryKey]);
  const debouncedSignature = useDebouncedValue(queryKeySignature, 300);
  const debouncedQuery = useMemo(() => JSON.parse(debouncedSignature) as typeof queryKey, [debouncedSignature]);

  const [error, setError] = useState("");
  const firstLoad = view === null;
  const refreshing = view !== null && view.key !== debouncedSignature;

  useEffect(() => {
    const memberIds = debouncedQuery.memberIds ? debouncedQuery.memberIds.split(",") : [];
    const blank = {
      key: debouncedSignature,
      kind: debouncedQuery.kind,
      month: debouncedQuery.month,
      memberIds,
      maps: [],
      formats: [],
    };
    const qRange = monthInputToRange(debouncedQuery.month);
    if (memberIds.length === 0) { setView({ ...blank, stats: {}, clan: null, clanGames: 0, trend: null, trendClan: null }); return; }
    let cancelled = false;
    setError("");
    const byId = (res: GameResultStatsResponse) => {
      const map: Record<string, MemberStatsEntry> = {};
      res.members.forEach((entry) => { map[entry.memberId] = entry; });
      return map;
    };
    api.getGameResultStats({
      memberIds,
      dateFrom: qRange.from, dateTo: qRange.to, race: "all",
      ...kindQuery(debouncedQuery.kind),
      /* 변화 그래프 재료를 **같은 요청에**(2026-10-24, 요청: "통계 요청 자체를 바꿔서 7달치를 한 응답에") — dateTo 가 든 달이 마지막 ·
         다섯 달(TREND_MONTHS · 2026-10-28 · 옛 7). */
      trendMonths: TREND_MONTHS,
      /* 종족별 티어(2026-11-04, 요청: "종족별 티어로 변경 · 전체 티어는 이제 없음") — 표의 티어 칸은 종족마다(StatGrid RaceCells ★) · 달별 변화도. */
      tierByRace: debouncedQuery.kind === "all",
      /* 1:1 은 그 기간에 번 랭크포인트(래더 표의 "이 달에 번 점수" · rankScore)를 싣는다(2026-11-18 ★ 래더 합침). */
      ratingScope: debouncedQuery.kind === "1" ? "period" : undefined,
    }).then((res) => {
      if (cancelled) return;
      const trendBy: Record<string, Record<string, MemberStatsEntry>> = {};
      for (const [month, list] of Object.entries(res.trend ?? {})) {
        const map: Record<string, MemberStatsEntry> = {};
        list.forEach((entry) => { map[entry.memberId] = entry; });
        trendBy[month] = map;
      }
      const trendClan: Record<string, TrendEntry> = {};
      for (const [month, entry] of Object.entries(res.trendClan ?? {})) trendClan[month] = { ...entry, games: res.trendGames?.[month] ?? 0 };
      setView({
        ...blank, stats: byId(res), clan: res.clan ?? null, clanGames: res.clanGames ?? 0, maps: res.clanMaps ?? [], formats: res.clanFormats ?? [],
        trend: res.trend ? trendBy : null, trendClan: res.trendClan ? trendClan : null,
      });
    }).catch((e) => {
      if (cancelled) return;
      setError(e instanceof Error ? e.message : "통계를 불러오지 못했어요.");
      setView({ ...blank, stats: {}, clan: null, clanGames: 0, trend: null, trendClan: null });
    });
    return () => { cancelled = true; };
  }, [debouncedQuery, debouncedSignature, statsTick]);   // statsTick — 위아래 표를 낸 뒤 다시 받기(위 voteCtl ★)

  /* ★ 다섯 달 변화 자료(2026-10-28 다섯 · 2026-10-24, 요청: "통계 컬럼 피시는 호버 폰은 클릭시 → 5개월간의 변화 그래프로" → "7개월로 통일하자" → "통계 요청 자체를 바꿔서 7달치를 한 응답에") —
     표 요청(trendMonths) 한 번에 응답 trend 로 같이 온다(옛 '앞 달들을 뒤따라 받기'는 걷었다). 조회한 달이 마지막이다. */
  const trend: StatTrendData | null = useMemo(() => {
    if (!view || view.key !== debouncedSignature || !view.trend) return null;
    return { period: debouncedQuery.month, months: statTrendMonths(debouncedQuery.month), byMonth: view.trend, clanByMonth: view.trendClan ?? undefined, loading: false };
  }, [view, debouncedSignature, debouncedQuery.month]);

  /* 가입 · 탈퇴 거르기(2026-11-16 · 위 statMembers ★)는 서버에 보내는 사람(queryKey.memberIds)에서 한다 — view.memberIds 가 이미 그 사람들. */
  const viewMembers = useMemo(() => {
    if (!view) return [];
    const byId = new Map(members.map((m) => [m.id, m]));
    const shown = new Set(matchedMembers.map((m) => m.id));
    return view.memberIds.filter((id) => shown.has(id)).map((id) => byId.get(id)).filter((m): m is Member => m !== undefined);
  }, [view, members, matchedMembers]);

  /* ★ 경기 수준(2026-11-16, 요청: "조회한 기간의 경기수준(판 질) 넣기 · 경기수준: 기준보다 0.2% 높음 이런 식으로 · 높으면 초록 낮으면 빨강톤") —
     sg-api quality.py · TierEntry.levelPct(그 기간 판들의 초반 운영 ½ + EAPM ½ 이 2026년 7월보다 몇 % 좋은가 · 그 기간 모두 같다 · 같은 날 "B 로 · 기준은 7월이 100%"). 티어 조회에서 잰 판이 있을 때만. */
  const levelPct = useMemo((): number | null => {
    if (!showTier || !view) return null;
    for (const e of Object.values(view.stats)) {
      if (typeof e?.tier?.levelPct === "number") return e.tier.levelPct;
      for (const t of Object.values(e?.tierByRace ?? {})) if (typeof t?.levelPct === "number") return t.levelPct;
    }
    return null;
  }, [showTier, view]);
  /* ★ 요약존(2026-12-24 · summaryCalc ★) — 클랜 전체의 이야기라 유저 검색과 무관하다. */
  const summary = useMemo(() => {
    if (!view) return null;
    const names = new Map(members.map((m) => [m.id, m.nickname]));
    return statSummary({
      solo: view.kind === "1", stats: view.stats, prev: view.trend?.[shiftMonthValue(view.month, -1)],
      games: view.clanGames, formats: view.formats, maps: view.maps, nameOf: (id) => names.get(id),
    });
  }, [view, members]);
  const cards = useMemo(() => {
    const list = viewMembers.map((m) => {
      const entry = view?.stats[m.id];
      return { member: m, stats: entry?.overall ?? EMPTY_STATS, entry };
    });

    const sorted = [...list];
    type Card = (typeof list)[number];
    const nicknameTiebreak = (a: Card, b: Card) => a.member.nickname.localeCompare(b.member.nickname);
    /** 값이 없는 사람(그 판이 없음 · 옛 경기라 딜이 없음)은 뒤로 — 둘 다 없으면 다음 자로 넘긴다. */
    const missingLast = (am: boolean, bm: boolean) => (am === bm ? 0 : am ? 1 : -1);
    const dirSign = -1;
    type DataKey = StatSortKey | "cmd";
    const compareData = (key: DataKey, a: Card, b: Card): number => {
      /* 티어 — **인분 내림차순**(2026-10-28, 요청: "티어로 정렬시 인분 내림차순") · 티어 없는 사람(스무 판 미만)은 뒤로 몰고 그 안에서도 인분 순 ·
         인분도 없는 사람(1:1 조회 · 판 없음)은 맨 뒤. 인분은 **기준 인분**(티어의 잣대 · 같은 날 "개인 능력치 기반 현재 장의 실력") — 한 조회 안에서는
         판 수준이 모두 같아 그 판의 인분 순과 같다. */
      /* 종족 티어("테란:tier" …) — 그 종족 판으로 잰 인분 내림차순 · "tier" 는 종합 티어(종족 티어 인분을 판 수로 가중 평균 · StatTrend combinedTier · 2026-11-04). */
      if (key === "tier" || key.endsWith(":tier")) {
        const rc = key === "tier" ? null : (key.split(":")[0] as BaseRace | "주종족");
        /* "주종족:tier" = 주종 티어(2026-11-23 · sg-api mainTier · 종합 묶음 맨 왼쪽 칸) — 옛 응답은 종합. */
        const pick = (c: Card) => (rc === "주종족" ? c.entry?.mainTier ?? c.entry?.tier : rc ? c.entry?.tierByRace?.[rc] : c.entry?.tier ?? combinedTier(c.entry?.tierByRace)) ?? undefined;
        const at = pick(a); const bt = pick(b);
        /* 조건(티어)을 못 채운 사람은 인분이 없는 것으로(2026-11-23, 요청: "조건을 충족하지 않는 사람은 인분을 아예 없애기") — 표 칸 "-" 와 같게 맨 뒤. */
        const ai = typeof at?.tier === "number" ? at?.stdInbun ?? at?.inbun : undefined; const bi = typeof bt?.tier === "number" ? bt?.stdInbun ?? bt?.inbun : undefined;
        /* ★ 인분이 같으면 **판 수가 많은 쪽이 위**(2026-11-14, 요청: "공동점수인 경우는 경기수가 많은 게 위로") — 그 티어를 낸 판 수(TierEntry.plays) ·
           그래도 같으면 승패 보정(adj · 서버가 끄며 늘 1) → 전투 보정(cbt) 높은 쪽(옛 2026-11-07 "티어 안에서 인분 → 승패 보정 → 전투 보정") — 그래도 같으면 바깥 차례. */
        const num = (v: number | null | undefined) => (typeof v === "number" ? v : null);
        const by = (av: number | null, bv: number | null) => missingLast(av === null, bv === null) || dirSign * ((av ?? 0) - (bv ?? 0));
        /* ★ 티어 정렬은 **티어 없어도 인분으로**(2026-11-23, 요청: "주종족티어를 … 티어가 아닌 인분으로" · "종합 티어를 정렬기준으로 할 때 티어 없어도 포함되게 인분으로" ·
           "종족별도 마찬가지") — 종합 · 주종족 · 종족별 모두. 옛: 티어 없는 사람(판이 문턱 아래)을 뒤로 몬 뒤 인분. 인분이 없는 사람만 뒤로. */
        return missingLast(typeof ai !== "number", typeof bi !== "number")
          || dirSign * ((ai ?? 0) - (bi ?? 0))
          || by(num(at?.plays), num(bt?.plays))
          || by(num(at?.adj), num(bt?.adj))
          || by(num(at?.cbt), num(bt?.cbt));
      }
      /* ★ WPA(2026-11-12 · 옛 교환 이득 · 교전 참여 · 생산) — 티어 조회는 칸에 보이는 보정 뒤 점수(calcRowOf ★)로 · 티어 칸이 없는 조회는 판당 WPA 원점수(TierEntry.wpa)로.
         race 는 종족 묶음(없으면 종합). */
      const tierOfCard = (c: Card, rc: BaseRace | null) => (rc ? c.entry?.tierByRace?.[rc] : c.entry?.tier ?? combinedTier(c.entry?.tierByRace));
      const wpaKey = (c: Card, rc: BaseRace | null): number | null => (showTier ? calcRowOf(tierOfCard(c, rc), "wpa")?.mult ?? null : wpaOf(tierOfCard(c, rc)));
      if (key === "wpa") {
        const ax = wpaKey(a, null); const bx = wpaKey(b, null);
        return missingLast(ax === null, bx === null) || dirSign * ((ax ?? 0) - (bx ?? 0));
      }
      /* ★ 랭크포인트 획득(1:1 · 2026-11-18) — 그 기간에 번 점수 내림차순 · 판이 없는 사람(null)은 뒤로. */
      if (key === "rp") {
        const av = a.entry?.rankScore ?? null; const bv = b.entry?.rankScore ?? null;
        return missingLast(av === null, bv === null) || dirSign * ((av ?? 0) - (bv ?? 0));
      }
      if (key === "apm" || key === "eapm" || key === "cmd") {
        const f = key === "apm" ? "avgApm" : key === "eapm" ? "avgEapm" : "avgCmd";
        return missingLast(a.stats[f] === null, b.stats[f] === null) || dirSign * ((a.stats[f] ?? 0) - (b.stats[f] ?? 0));
      }
      /* 전적 — 전체(plays · rate) 또는 종족별("테란:plays" …)의 판 수 · 승률. 판이 없으면 뒤로. */
      const [race, what] = key.includes(":") ? (key.split(":") as [BaseRace | "주종족", "rate" | "plays" | "wpa" | "apm" | "eapm"]) : [null, key as "rate" | "plays"];
      /* "주종족:…"(2026-11-04) — 그 사람 주종족 판을 합친 줄(entry.main). */
      const as = race === "주종족" ? a.entry?.main ?? undefined : race ? a.entry?.byRace?.[race] : a.stats;
      const bs = race === "주종족" ? b.entry?.main ?? undefined : race ? b.entry?.byRace?.[race] : b.stats;
      /* 종족 교환비 · APM · EAPM(2026-11-03 · PC 묶음 다섯 칸) — 그 종족 판이 없거나 값이 없으면 뒤로. */
      if (race && race !== "주종족" && what === "wpa") {
        const av = wpaKey(a, race); const bv = wpaKey(b, race);
        return missingLast(av === null, bv === null) || dirSign * ((av ?? 0) - (bv ?? 0));
      }
      if (what === "apm" || what === "eapm") {
        const vOf = (x: typeof as) => (!x || x.plays === 0 ? null : what === "apm" ? x.avgApm : x.avgEapm);
        const av = vOf(as); const bv = vOf(bs);
        return missingLast(av === null, bv === null) || dirSign * ((av ?? 0) - (bv ?? 0));
      }
      const ap = as?.plays ?? 0; const bp = bs?.plays ?? 0;
      return missingLast(ap === 0, bp === 0)
        || dirSign * (what === "plays" ? ap - bp : (as?.winRate ?? 0) - (bs?.winRate ?? 0));
    };
    /** 고른 자들(누른 차례)을 맨 앞에 두고, 같으면 늘 쓰던 차례(참여 → 승률 → APM → 커맨드)로 가린다. */
    const BASE_ORDER: DataKey[] = ["plays", "rate", "apm", "cmd"];
    const DATA_ORDER: DataKey[] = [...shownSort, ...BASE_ORDER.filter((k) => !(shownSort as DataKey[]).includes(k))];
    sorted.sort((a, b) => {
      for (const key of DATA_ORDER) {
        const c = compareData(key, a, b);
        if (c) return c;
      }
      return nicknameTiebreak(a, b);
    });
    return sorted;
  }, [viewMembers, view, shownSort, showTier]);



  const teamBuilderBtn = (
    <button type="button" className="scr-compact-rect-btn scr-stats-tb-btn" onClick={() => setTeamBuilder(true)}>
      <Users size={13} aria-hidden /> 팀 구성하기
      <span className="scr-tb-beta">beta</span>
    </button>
  );

  return (
    <>
    {STATS_PAUSED && <StatsPausedNotice />}
    {!STATS_PAUSED && <StatsPoll />}
    <div className={cx("scr-screen scr-stats-screen-v2", STATS_PAUSED && "is-paused")} inert={STATS_PAUSED}>
      <div className="scr-v2-toolbar">
        {/* ★ 팀 구성하기는 제목 줄 오른끝 · 기간 · 필터는 제목 한 줄 아래(2026-11-13, 요청: "팀 구성하기 버튼이 필터 안에 들어가 버림 · 밖으로 빼서 통계 타이틀 옆 오른쪽 ·
            필터는 타이틀에서 한 줄 아래로") — 옛: 폰은 [필터]를 펴야 팀 구성하기가 보였고 · PC 는 기간 줄이 제목 옆이었다. */}
        <div className="scr-v2-toolbar-title-row">
          <h1 className="scr-title scr-v2-toolbar-title">통계</h1>
          {/* ★ 그림 복사 — 제목 줄 오른쪽 · 팀 구성하기 왼쪽(2026-12-02, 요청: "스샷 버튼을 타이틀 행 오른쪽으로 이동 팀구성하기 왼쪽" · 옛: 정렬 줄 WPA란? 옆).
              (2026-11-30, 요청: "통계(필터 조건과 그리드만 · 구성별 전적 제외)") — 조건 한 줄(기간 · 유형 · 맵 · 유저 · 명수) + 표(접혔으면 종합만 · 펼쳤으면 종족까지). */}
          <SnapButton className="scr-stats-snap" fileName={`통계-${month}`}
            parts={() => {
              const grid = listRef.current?.querySelector<HTMLElement>(showRaces ? ".scr-sg" : ".scr-sg-sizer") ?? null;
              const head = `통계 · ${yearMonthLabel(month)}${kind === "1" ? " · 일대일만" : ""}${users.length > 0 ? ` · 유저 ${users.join(", ")}` : ""}${view?.clan ? ` · ${viewMembers.length}명 · ${view.clanGames.toLocaleString()}게임` : ""}`;
              return [head, ...(grid ? [grid] : [])];
            }} />
          {/* ★ 1:1 순위 창 둘 — 실제 실력 순위(리스트표) · 역대 퀸(왕관). 팀 구성하기 왼쪽(2026-12-23, 요청: "실력순위 역대퀸은 팀구성하기 왼쪽으로 이동" ·
              옛: 유형 옆 — 2026-11-18 ★ 래더 합침). '일대일만'을 켠 동안은 달과 무관하게 늘 열린다(요청: "일대일만 체크박스 → 선택시 실력순위 역대퀸 버튼 항상 활성화"). */}
          <span className="scr-stats-solo-icons">
            <button type="button" className="scr-stats-solo-ico" disabled={kind !== "1"} onClick={() => setSoloModal("rating")}
              title={kind === "1" ? "실제 실력 순위 — 처음부터 쌓인 1:1 레이팅" : "'일대일만'을 켜면 열 수 있어요"} aria-label="실제 실력 순위">
              <ListOrdered size={17} aria-hidden />
            </button>
            <button type="button" className="scr-stats-solo-ico" disabled={kind !== "1"} onClick={() => setSoloModal("queens")}
              title={kind === "1" ? "역대 퀸 — 달마다 1:1 랭크포인트 1위" : "'일대일만'을 켜면 열 수 있어요"} aria-label="역대 퀸">
              <Crown size={17} aria-hidden />
            </button>
          </span>
          {teamBuilderBtn}
        </div>
        {/* ★ 요약존 — 통계 맨 위(제목 바로 아래 · 필터 위)(2026-12-24, 요청: "통계 맨 위에 요약존을 만들어줘"). 못 불러왔으면 없앤다(아래 오류 줄이 말한다). */}
        {!error && <StatSummary month={view?.month ?? month} solo={shownKind === "1"} data={summary} />}
        {/* ★ 필터 한 줄 — [달 ▾] [☐ 일대일만](2026-12-23, 요청: "조회기간 · 유형 · 맵 라벨 없애기 · 접고펴기 없애기 / 기간은 지정 기능 제거 · 월은 드롭다운으로(26년 6월 형식) /
            유형은 일대일만 체크박스 / 맵도 드롭다운으로 모든 대표맵(기본은 전체) / 세 필터를 모두 한 줄에 · 폭 부족시 줄바꿈" → 같은 날 "월 이전 다음은 제거" →
            "? 없애고 | 도 없애줘 · 순서는 기간 맵 일대일만 체크박스" → "맵선택 제거" — 맵 드롭다운(모든 대표맵)은 하루도 안 돼 걷었다).
            옛(~ 12-23): 라벨 "조회 기간" 아래 월별(‹ 달 › · 달력 · ? 설명) / 지정(날짜 범위) 두 줄 · 라디오 · 유형 탭 전체 | 1:1 · 맵 탭 빨무 · 헌터 · 투혼 · 폰은 [필터 ⌄]로 맵 · 유저를 접었다. */}
        <div className="scr-stats-filter">
          <Select size="sm" className="scr-stats-pick" value={month} options={monthOpts} onChange={setPeriod} roomyWidth={150} />
          <label className="scr-checkbox-field">
            <input type="checkbox" checked={kind === "1"} onChange={(e) => setKind(e.target.checked ? "1" : "all")} />
            <span>일대일만</span>
          </label>
        </div>
      </div>
      {teamBuilder && <TeamBuilderModal onClose={() => setTeamBuilder(false)} />}
      {soloModal === "rating" && <RatingBoardModal poolIds={soloPool} members={members} onClose={() => setSoloModal(null)} />}
      {soloModal === "queens" && <QueenHistoryModal poolIds={soloPool} members={members} firstMonth={firstMonth} onClose={() => setSoloModal(null)} />}

      {/* 검색창과 명수 자리 바꿈(2026-10-20, 요청: "통계의 명수와 검색창 위치 바꾸기") — 검색창이 필터 줄 바로 아래(옛 명수 자리) · 명수와 "전부 펼치기"는
          정렬 줄 바로 위(옛 검색창 자리)로. 클랜원 전체는 아래 표(StatGrid)의 맨 윗줄이다. */}
      <div className="scr-stats-search">
        <ChipInput values={users} onChange={setUsers} options={userOpts} placeholder="유저 닉네임" />
      </div>
      {/* ★ 명수 줄은 자료가 오기 전에도 자리를 잡아 둔다(2026-11-17, 요청: "미리 자리 확보해놓구 필터랑 저부분 사이 갭 늘리기") — 늦게 끼어들며 아래 표를 밀지 않게
          줄(높이)은 늘 두고 글자만 자료가 오면 채운다. 옛: 자료가 온 뒤에야 줄을 그렸다. */}
      {/* ★ 명수 줄과 정렬 줄을 한 줄로(2026-11-18, 요청: "통계의 인원결과줄과 wpa란? 종족펼치기 버튼 이거를 한줄로 합치기") — 왼쪽 명수 · 게임 · 경기 수준,
          오른끝 WPA란? · 종족별(WPA란? 의 margin-left auto 가 민다). 오른끝은 그대로 보이는 표 오른변에 맞춘다(PC sortW). 좁으면 단추 둘이 다음 줄 오른끝으로 접힌다.
          옛: 명수 줄(header) 아래 따로 정렬 줄(div.scr-stats-sort · 2026-11-17 왼쪽 걷은 뒤 단추 둘만 남았다). */}
      <header className="scr-clan-dash-head scr-stats-count-row" style={!isMobile && sortW ? { maxWidth: sortW } : undefined}>
        {view?.clan && (<>
          {/* 머리는 **명수뿐**이다(2026-10, 요청: "클랜전체 N 명 → 그냥 N명으로") — 아래 카드 제목이 이미 클랜 전체라고 말한다. */}
          {/* 명수 옆 경기 수(2026-11-05, 요청: "명수 옆에 몇 게임인지 · 폰 피시 모두" — 표 평균 줄의 게임수는 참여 합이라 경기 수는 여기서). */}
          <span className="scr-clan-dash-sub">{viewMembers.length}명 · {view.clanGames.toLocaleString()}게임</span>
          {levelPct !== null && (
            <span className={cx("scr-stats-level", levelPct >= 0.05 ? "is-up" : levelPct <= -0.05 ? "is-dn" : null)}
              title="그 기간 판들의 초반 운영(분당 채취 · 쥔 돈)과 EAPM을 반씩 섞어 2026년 7월(= 100%)과 견준 값 — 모두의 인분에 같은 비율로 곱해져요(20% 좋으면 ×1.2)">
              경기 수준: {Math.abs(levelPct) < 0.05 ? "기준과 같음" : `기준보다 ${Math.abs(levelPct).toFixed(1)}% ${levelPct > 0 ? "높음" : "낮음"}`}
            </span>
          )}
          {/* (걷음 2026-10-22, 요청: "통계 그래프 제거") 전부 펼치기·접기 — 펼칠 그래프가 없다. */}
        </>)}
        {/* 오른끝(도움말 · 종족별 단추)을 보이는 표 오른변에 맞춘다(2026-11-05, 지적: "위치가 이상 버튼" — 접힌 표는 종합 칸만 보여 줄 끝이 표 밖 멀리 떴다). PC 만 — 위 header style. */}
        {/* (걷음 2026-11-17, 요청: 정렬 줄 왼쪽 제거) "정렬" 글 · [여러 기준] 체크박스(2026-11-04) · 고른 기준 줄("종합 WPA/티어 › APM") · PC [초기화](2026-10-24) —
            정렬은 그대로 표 머리를 눌러서 · 고른 자는 머리 화살표로 보인다. 줄에는 오른끝 WPA란? · 종족별만 남는다. */}
        {/* (걷음 2026-11-13, 요청: "통계 전체 툴팁은 제거") 표 도움말 단추(StatHelp) → 같은 자리에 "WPA란?" 글 단추(같은 날 · WpaHelp). */}
        <WpaHelp />
        {/* 종족별 펼치기/접기 — 표 밖 정렬 줄 오른끝(2026-11-05, 요청: "저 펴고 접는 버튼은 표 외부로 이동" · 옛: 표 종합 머리 오른끝 · 2026-11-04). */}
        <button type="button" className={cx("scr-sg-fold", showRaces && "is-on")} aria-expanded={showRaces} onClick={toggleRaces}
          title={showRaces ? "종족별 접기 — 종합만" : "종족별 펼치기 — 테란 · 프로토스 · 저그"}>
          종족별{showRaces ? <ChevronsLeft size={12} aria-hidden /> : <ChevronsRight size={12} aria-hidden />}
        </button>
      </header>

      {error && <div className="scr-err">{error}</div>}

      <div className={cx("scr-stats-list-panel-v2", refreshing && "scr-stats-list-panel-busy")} ref={listRef}>
        {refreshing && (
          <div className="scr-stats-list-busy-mark" aria-hidden><LoadingMark /></div>
        )}
        {firstLoad ? (
          <LoadingMark />
        ) : cards.length === 0 ? (
          error ? null : <div className="scr-empty">결과가 없어요</div>
        ) : (
          /* ★★ 표(StatGrid · 2026-10-20) — 맨 윗줄 클랜원 전체 · 그 아래 사람마다 한 줄. */
          <StatGrid
            clan={view?.clan ? { stats: view.clan.overall, byRace: view.clan.byRace, main: view.clan.main } : null}
            rows={cards.map((c) => ({ member: c.member, stats: c.stats, byRace: c.entry?.byRace, mainRaces: c.entry?.mainRaces, mainRace: c.entry?.mainRace, tierByRace: c.entry?.tierByRace, tier: c.entry?.tier, mainTier: c.entry?.mainTier, rankScore: c.entry?.rankScore ?? null }))}
            noWpa   /* WPA 칸은 어느 조회에도 없다(2026-11-26, 요청: "wpa컬럼도 나오는 곳 없게") — 유형 전체 월별의 WPA/티어 칸만(옛: 1:1 만 걷음 · 2026-11-17) */
            rankPts={shownKind === "1"}   /* WPA 자리에 랭크포인트 획득(★ 래더 합침 · 종합 묶음만) */
            tier={showTier}   /* 티어 정식(2026-10-28, 요청: "이제 통계에 티어 정식으로 추가" — 옛 `?tier=1` 문을 걷었다) · 유형 전체에서만(위 showTier ★) */
            mobile={isMobile}
            sortKeys={shownSort}
            onSortKeys={setSortKeys}
            multi={multiSort}
            showRaces={showRaces}
            onVisW={setSortW}
            trend={trend}
            vote={showTier ? voteCtl : null}
          />
        )}
      </div>

    </div>
    </>
  );
}
