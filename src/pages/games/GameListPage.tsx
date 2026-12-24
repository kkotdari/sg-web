import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { flushSync } from "react-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { LoadingMark } from "../../components/common/Feedback";
import SearchFilterBar from "../../components/common/SearchFilterBar";
import { SelectionBar } from "../../components/common/Selection";
import { activeMemberSearchTerms, normalizeSearchText } from "../../utils/memberSearch";
import { decodeGameSearch, encodeGameSearch, formToServer, gameSuggestions } from "../../utils/gameSearch";
import GameSearchForm from "./GameSearchForm";
import ShortsStrip from "./shorts/ShortsStrip";
import { api } from "../../api/client";
import { useUrlState } from "../../hooks/useUrlState";
import type { Selection } from "../../hooks/useSelection";
import { takeListScroll } from "../../utils/route";
import type { Member } from "../../types";
import { GameTableHead } from "./GameTable";
import { GameNameHits } from "./GameRow";
import { cx } from "../../utils/format";
import { FeedRow, rowPropsOf, useRowClock, type RowAct, type RowView } from "../feed/FeedRow";
import { useFeedData } from "../feed/feed";
import {
  GameTabs, feedOfTab, gameResultItem, rowKeyOf,
  type FeedItem, type DisplayItem, type GameTab,
} from "../feed/feedItems";

/* ★ 묶음 목록(일정·게임) — 2026-10-19 GamesScreen 에서 뗐다(요청: "…목록과 상세등 모두 컴포넌트 분리").
   일정은 피드에서 제 묶음을 고르고, 게임은 서버 쪽수(아래)로 받는다. 줄은 memo(FeedRow). */

/* ★ 선택 막대 단추 = **숨김 · 삭제**(2026-10-14 컴팩트 네모 · 스크랩은 2026-10-22 기능째 걷었다 — 요청: "스크랩 기능 완전 제거"). 숨김은 게임만 골랐을 때 켜진다. */
function SelectionActions({ picked, all, onDelete, onHide, onUnfame }: {
  picked: DisplayItem[];
  all: GameBulkAll | null;
  onDelete: (items: DisplayItem[], all?: GameBulkAll) => void;
  onHide: (items: DisplayItem[], all?: GameBulkAll) => void;
  /** 명예의 전당에서 빼기(운영자 · 명예의 전당 탭만 · 2026-11-06) — 없으면 단추 없음. */
  onUnfame?: (items: DisplayItem[]) => void;
}) {
  const games = picked.filter((it) => it.kind === "gameResult");
  const onlyGames = picked.length > 0 && games.length === picked.length;
  return (
    <>
      {onUnfame && (
        <button
          type="button" className="scr-compact-rect-btn"
          disabled={games.length === 0}
          onClick={() => onUnfame(games)}
          title={games.length === 0 ? "고른 게임이 없어요" : "고른 게임을 명예의 전당에서 빼요"}
        >
          빼기
        </button>
      )}
      <button
        type="button" className="scr-compact-rect-btn"
        disabled={!onlyGames}
        onClick={() => onHide(games, all ?? undefined)}
        title={onlyGames ? "고른 게임을 숨겨요" : "게임만 골랐을 때 켜져요"}
      >
        숨김
      </button>
      <button
        type="button" className="scr-compact-rect-btn"
        disabled={picked.length === 0}
        onClick={() => onDelete(picked, all ?? undefined)}
        title={picked.length === 0 ? "고른 것이 없어요" : undefined}
      >
        삭제
      </button>
    </>
  );
}

/** 게임 목록 '전체 선택' 명령 — 받아 둔 쪽만이 아니라 그 조건의 판 전부(서버가 filter 로 다시 찾고 exclude 를 뺀다 · count 는 확인 창 수). */
export type GameBulkAll = { filter: ReturnType<typeof tabQuery> & { any?: string; linked?: string; dateFrom?: string; dateTo?: string }; exclude: number[]; count: number };

/** 게임 목록 한 쪽 — 무한 스크롤로 이만큼씩 더 받는다. */
const GAME_PAGE9 = 50;
/** 'YYYY-MM' → 그달 첫날 · 끝날('YYYY-MM-DD'). */
function monthRange9(m: string): { from: string; to: string } {
  const [y, mo] = m.split("-").map(Number);
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return { from: `${m}-01`, to: `${m}-${String(last).padStart(2, "0")}` };
}

/** 탭 → 서버 목록 조건 — 리그 판은 리그 탭에만(leagueOnly), 내전·공방은 리그 판을 뺀다(noLeague). 명예의 전당 탭은 fameOnly
 *  (그 판은 리그 탭에도 서고, 내전·공방 목록에는 서버가 안 내린다 — 마감 후엔 명예의 전당에만). */
export const tabQuery = (tab: GameTab) => (tab === "fame" ? { fameOnly: true } : {
  membersOnly: tab === "clan" || undefined,
  pubOnly: tab === "pub" || undefined,
  leagueOnly: tab === "league" || undefined,
  noLeague: tab !== "league" || undefined,
});

export default memo(function GameListPage({
  members, view, act,
  gameTab, onGameTabChange,
  selection, canPick, onDeleteItems, onHideItems, onUnfameItems, refreshKey, titleAction,
}: {
  members: Member[];
  view: RowView;
  act: RefObject<RowAct>;
  selection: Selection | null;
  canPick: (it: DisplayItem) => boolean;
  onDeleteItems: (items: DisplayItem[], all?: GameBulkAll) => void;
  onHideItems: (items: DisplayItem[], all?: GameBulkAll) => void;
  /** 명예의 전당에서 빼기(운영자 · 2026-11-06) — 명예의 전당 탭에서만 단추가 선다. */
  onUnfameItems?: (items: DisplayItem[]) => void;
  refreshKey: number;
  gameTab: GameTab;
  onGameTabChange: (next: GameTab) => void;
  /** 타이틀 아래 줄(PC 등록 단추 · GamesScreen) — 없으면 줄도 없다. */
  titleAction?: ReactNode;
}) {
  const memberOf = view.memberOf;
  const { feedAll } = useFeedData();
  const minute = useRowClock();
  /* 자유게시판은 공지 글을 맨 위에 세운다(2026-10-26, 요청: "공지는 따로 속성으로 부여") — 공지끼리·나머지끼리는 새 글 순 그대로(sort 는 안정). */
  /* 피드(게임 몫)는 맵 이름 추천어에만 쓴다 — 목록 자체는 서버 쪽수(아래 serverGames). */
  const items = useMemo<FeedItem[]>(() => feedOfTab(feedAll, gameTab, memberOf), [feedAll, gameTab, memberOf]);
  const suggestions = useMemo(() => activeMemberSearchTerms(members), [members]);
  const gameOptions = useMemo(() => gameSuggestions(
    new Set(items.flatMap((it) => {
      if (it.kind !== "gameResult") return [];
      const name9 = it.gameResult.mapCanonName ?? it.gameResult.mapName;
      return name9 ? [name9] : [];
    })),
  ), [items]);
  /* ★★ 게임 목록은 검색폼(GameSearchForm · 2026-10-20) — 조건은 주소 f= (JSON). */
  const [formRaw, setFormRaw] = useUrlState("f");
  const gameForm = useMemo(() => decodeGameSearch(formRaw), [formRaw]);
  /* 찾은 유저 하이라이트(GameRow GameNameHits ★) — 선수 칸 + '한 사람 조건'의 이름. */
  const nameHits = useMemo(() => [...gameForm.players, ...gameForm.links.map((l) => l.name)]
    .map((x) => normalizeSearchText(x).trim()).filter(Boolean), [gameForm]);
  /* ★ 게임 목록은 **50개씩 무한 스크롤 · 전체 개수는 첫 쪽에서**(2026-10-23, 요청: "게임 목록 검색을 100개 무한스크롤로 복귀하고 대신 전체 개수는 가져오기" →
     "100개도 많은듯 50개씩" · 한때 2026-10-22 한 번에 다 받기). 상세에서 뒤로 온 칸이면 적어 둔 스크롤 y(route.ts takeListScroll — 읽는 즉시 칸에서 지운다) —
     새로 받아 그려 보고 페이지가 y 까지 내려갈 만큼 길어질 때까지 더 받은 뒤 y 로(더 받을 게 없으면 끝까지), 그 밖의 목록은 바로 y 로. */
  const [restoreY9] = useState(takeListScroll);
  const restore9 = useRef(restoreY9);
  type GamesPage9 = { items: FeedItem[]; total: number; cursor: string | null };
  const [serverGames, setServerGames] = useState<GamesPage9 | null>(null);
  const [serverBusy, setServerBusy] = useState(false);
  const [moreBusy, setMoreBusy] = useState(false);
  /* ★★ PC 는 **달별 쪽**(2026-11-05, 요청: "PC 버전 게임목록 페이징 처리 변경 · 무한스크롤 말고 날짜별 페이지로 변경 좌우에 날짜 이동버튼(하루가 아니라
     다음 경기있는 날) 위치는 위에서 일정 높이에 고정(플로팅)" · "명예의 전당만 제외" → 같은 날 "하루 단위는 좀 그렇고 1개월 단위로") — 그 거름에 판이 있는 날(서버 /days)을
     달로 묶어 한 달씩 보인다(달 안은 종전대로 50개씩 무한 스크롤 · 한 달이 수백 판이라 한 번에 다 그리지 않는다). 좌우 단추는 판이 있는 앞뒤 달.
     지금 달은 주소 m= · 없거나 그 탭에 없는 달이면 그 앞(옛날 쪽) 가장 가까운 달 · 그것도 없으면 가장 새 달. 폰 · 명예의 전당은 옛 무한 스크롤 그대로. */
  const monthMode9 = !view.isMobile && gameTab !== "fame";
  const [monRaw, setMonRaw] = useUrlState("m");
  /** 검색 폼의 기간(★ 2026-11-24 · gameSearch from/to) — 빈 글이면 전체. */
  const span9 = useMemo(() => { const f9 = decodeGameSearch(formRaw); return { from: f9.from, to: f9.to }; }, [formRaw]);
  const baseQuery9 = useMemo(() => {
    const merged = formToServer(decodeGameSearch(formRaw));
    return { any: merged.any, linked: merged.linked, ...tabQuery(gameTab) };
  }, [formRaw, gameTab]);
  const dayKey9 = `${formRaw}|${gameTab}|${refreshKey}`;
  const [days9, setDays9] = useState<{ key: string; list: { date: string; count: number }[] } | null>(null);
  useEffect(() => {
    if (!monthMode9) return undefined;
    let dead = false;
    api.getGameDays(baseQuery9)
      .then((list) => { if (!dead) setDays9({ key: dayKey9, list: span9.from ? list.filter((d9) => d9.date >= span9.from && d9.date <= span9.to) : list }); })   // 판 있는 날은 서버가 기간을 안 받는다 — 여기서 거른다
      .catch(() => { if (!dead) setDays9({ key: dayKey9, list: [] }); });
    return () => { dead = true; };
  }, [monthMode9, dayKey9]);
  /** 판이 있는 달 · 그달 판 수(새 달부터) — null 은 받는 중. */
  const monList9 = useMemo(() => {
    if (days9?.key !== dayKey9) return null;
    const out9: { month: string; count: number }[] = [];
    for (const d9 of days9.list) {
      const m9 = d9.date.slice(0, 7);
      const last9 = out9[out9.length - 1];
      if (last9 && last9.month === m9) last9.count += d9.count; else out9.push({ month: m9, count: d9.count });
    }
    return out9;
  }, [days9, dayKey9]);
  /** 지금 달 — null 은 달 목록을 받는 중 · "" 는 판이 하나도 없음. */
  const monCur9 = useMemo(() => {
    if (!monthMode9) return undefined;
    if (!monList9) return null;
    if (!monList9.length) return "";
    if (!monRaw) return monList9[0].month;
    return (monList9.find((m9) => m9.month <= monRaw) ?? monList9[monList9.length - 1]).month;
  }, [monthMode9, monList9, monRaw]);
  const monIdx9 = monList9 && monCur9 ? monList9.findIndex((m9) => m9.month === monCur9) : -1;
  const older9 = monIdx9 >= 0 ? monList9?.[monIdx9 + 1]?.month : undefined;
  const newer9 = monIdx9 > 0 ? monList9?.[monIdx9 - 1]?.month : undefined;
  const goMonth9 = useCallback((m: string | undefined) => {
    if (!m) return;
    setMonRaw(m);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [setMonRaw]);
  const listQuery9 = useMemo<GameBulkAll["filter"]>(() => {
    if (!monCur9) return span9.from ? { ...baseQuery9, dateFrom: span9.from, dateTo: span9.to } : baseQuery9;
    const r9 = monthRange9(monCur9);
    /* 달 쪽 + 검색 기간 — 둘이 겹치는 몫만(그 달의 앞뒤를 기간 끝으로 죈다). */
    return { ...baseQuery9, dateFrom: span9.from && span9.from > r9.from ? span9.from : r9.from, dateTo: span9.to && span9.to < r9.to ? span9.to : r9.to };
  }, [baseQuery9, monCur9, span9]);
  /** 달 쪽이면 달 목록이 와야 받는다 · 판이 없는 거름이면 빈 목록. */
  const ready9 = monCur9 !== null;
  const none9 = monCur9 === "";
  useEffect(() => {
    if (!ready9) { setServerGames(null); setServerBusy(true); return undefined; }
    if (none9) { setServerBusy(false); setServerGames({ items: [], total: 0, cursor: null }); return undefined; }
    const y9 = restore9.current;
    let dead = false;
    setServerGames(null);
    setServerBusy(true);
    (async () => {
      const q9 = { ...listQuery9, limit: GAME_PAGE9, sort: "latest" as const };
      let page = await api.getGameResultsPage(q9);
      const items = page.items.map((m) => gameResultItem(m));
      const total = page.total ?? items.length;   // 전체 개수는 첫 쪽(커서 없음)에만 온다
      const show = () => flushSync(() => setServerGames({ items: [...items], total, cursor: page.nextCursor }));
      if (dead) return;
      show();
      if (y9 === null) return;
      // 더 받을 게 없거나(커서 없음) 받다 실패하면 그만 — 받은 만큼 둔 채 y 로(짧으면 브라우저가 끝으로 맞춘다).
      while (document.documentElement.scrollHeight < y9 + window.innerHeight && page.nextCursor && !dead) {
        try { page = await api.getGameResultsPage({ ...q9, cursor: page.nextCursor }); } catch { break; }
        items.push(...page.items.map((m) => gameResultItem(m)));
        if (!dead) show();
      }
      if (dead) return;
      restore9.current = null;
      window.scrollTo({ top: y9, behavior: "instant" });
    })()
      .catch(() => { if (!dead) setServerGames(null); })
      .finally(() => { if (!dead) setServerBusy(false); });
    return () => { dead = true; };
  }, [listQuery9, refreshKey, ready9, none9]);

  /* ★ 전체 선택(게임 목록)은 **받은 쪽이 아니라 그 조건의 판 전부**(같은 날 요청: "전체 선택 후 어떤 명령을 내리면 전체라는 파라미터를 전달해서 서버에서 처리") —
     켜진 동안 더 받은 쪽도 골라 두고, 받은 판 가운데 고르지 않은 것(풀었거나 못 고르는 것)을 exclude 로 넘긴다. 다 풀면 꺼진다. */
  const [allPick, setAllPick] = useState(false);
  const allPickRef = useRef(false);
  allPickRef.current = allPick;
  const loadMoreGames = useCallback(async () => {
    const cursor = serverGames?.cursor;
    if (!cursor || moreBusy || serverBusy) return;
    setMoreBusy(true);
    try {
      const page = await api.getGameResultsPage({ ...listQuery9, limit: GAME_PAGE9, sort: "latest", cursor });
      const more = page.items.map((m) => gameResultItem(m));
      setServerGames((prev) => (prev && prev.cursor === cursor ? {
        total: prev.total, items: [...prev.items, ...more], cursor: page.nextCursor,
      } : prev));
      if (allPickRef.current) selection?.setMany(more.filter(canPick).map(rowKeyOf), true);
    } catch {
    } finally {
      setMoreBusy(false);
    }
  }, [serverGames?.cursor, moreBusy, serverBusy, listQuery9, selection, canPick]);

  const moreRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = moreRef.current;
    if (!el || !serverGames?.cursor) return undefined;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) void loadMoreGames();
    }, { rootMargin: "600px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [serverGames?.cursor, loadMoreGames]);

  const filtered = useMemo(() => serverGames?.items ?? [], [serverGames]);

  const selectable = useMemo(() => filtered.filter(canPick), [filtered, canPick]);
  const pickedSet = selection?.picked;
  const pickedItems = useMemo(
    () => (pickedSet ? selectable.filter((it) => pickedSet.has(rowKeyOf(it))) : []),
    [pickedSet, selectable],
  );
  const keepOnly = selection?.keepOnly;
  useEffect(() => { keepOnly?.(selectable.map(rowKeyOf)); }, [keepOnly, selectable]);
  useEffect(() => { if (allPick && !pickedSet?.size) setAllPick(false); }, [allPick, pickedSet]);
  const bulkAll = useMemo<GameBulkAll | null>(() => {
    if (!allPick || !serverGames) return null;
    const exclude = serverGames.items.flatMap((it) => (
      it.kind === "gameResult" && !pickedSet?.has(rowKeyOf(it)) ? [it.gameResult.id] : []));
    return { filter: listQuery9, exclude, count: Math.max(0, serverGames.total - exclude.length) };
  }, [allPick, serverGames, pickedSet, listQuery9]);
  // 전체 선택 앞 수 — 서버 목록이면 아직 안 받은 판까지(받은 것 중 못 고르는 줄은 뺀다).
  // 받는 중이면 달 쪽은 그달 판 수(달 목록이 안다) — 줄이 먼저 서 있어도 수가 맞다(아래 ★ 선택 줄).
  const pickTotal = serverGames ? Math.max(0, serverGames.total - (filtered.length - selectable.length))
    : monIdx9 >= 0 ? monList9?.[monIdx9]?.count ?? 0 : selectable.length;

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  return (
    <div className="scr-feed-group-page">
      <div className="scr-v2-toolbar">
        <div className="scr-v2-toolbar-title-row">
          <h1 className="scr-title scr-v2-toolbar-title">게임</h1>
        </div>
      </div>
      {titleAction && <div className="scr-title-actions">{titleAction}</div>}
      {/* ★ 쇼츠 줄(2026-11-19, 요청: "쇼츠는 게임목록 최상단에 정사각형 형태로") — 모든 판의 쇼츠 새것부터 · 없으면 안 선다.
          고르기 중에도 그대로 둔다(2026-12-23, 지적: "게임 화면 전체 클릭시 쇼츠가 사라짐" · 옛: 고르기 중엔 걷어 목록이 위로 튀었다). */}
      <ShortsStrip key={gameTab === "fame" ? "fame" : "all"} fame={gameTab === "fame"} />
      <GameSearchForm
        value={gameForm}
        onApply={(next) => setFormRaw(encodeGameSearch(next))}
        members={suggestions.map((s9) => s9.member)}
        terms={gameOptions}
        maps={gameOptions.filter((o) => o.tag === "맵").map((o) => o.value)}
      />
      <SearchFilterBar
        count={monthMode9 ? (monList9 ?? []).reduce((n, m) => n + m.count, 0) : serverGames?.total ?? 0}
        countLabel="건"
        countLoading={monthMode9 ? !monList9 : serverBusy}
        heading={<GameTabs value={gameTab} onChange={onGameTabChange} />}
      />
      {/* ★ 받는 중에도 선택 줄을 세워 둔다(2026-11-05, 지적: "목록 로드 시 저 부분이 늦게 떠서 다른 레이아웃들이 한 번 움직임") — 옛: 받은 판이 있을 때만 서서
          다 받은 뒤 줄이 끼어들며 달 머리 · 표가 한 줄 밀렸다. 다 받았는데 판이 없을 때만 걷는다. */}
      {selection && (filtered.length > 0 || serverBusy || serverGames === null) && (
        <SelectionBar
          total={pickTotal} count={bulkAll ? bulkAll.count : pickedItems.length}
          onSelectAll={() => {
            if (serverGames) setAllPick(true);
            selection.setMany(selectable.map(rowKeyOf), true);
          }}
          onClear={selection.clear}
          /* 안내 줄(selectionNote)은 안 띄운다(2026-10-13, 요청: "안내 문구도 굳이 안 보여 주기") — 못 고르는 줄은 눌렀을 때의 풍선(disabledTitle)이 말한다. */
          mode={selection.mode} onExit={selection.exit}
        >
          <SelectionActions
            picked={pickedItems} all={bulkAll} onDelete={onDeleteItems} onHide={onHideItems}
            onUnfame={gameTab === "fame" ? onUnfameItems : undefined}
          />
        </SelectionBar>
      )}
      {/* 달 머리는 달 목록을 받는 중에도 자리를 잡아 둔다(같은 지적 — 늦게 서며 표를 밀지 않게) · 글은 빈칸. */}
      {monthMode9 && monCur9 === null && <div className="scr-gday-head" aria-hidden><span className="scr-gday-head-date">&nbsp;</span></div>}
      {monthMode9 && monCur9 && (
        <>
          <div className="scr-gday-head">
            <span className="scr-gday-head-date">{`${monCur9.slice(0, 4)}년 ${Number(monCur9.slice(5, 7))}월`}</span>
            {monIdx9 >= 0 && <span className="scr-gday-head-count">{monList9?.[monIdx9]?.count ?? 0}판</span>}
          </div>
          <div className="scr-gday-nav">
            <button
              type="button" className="scr-gday-btn is-older" disabled={!older9} onClick={() => goMonth9(older9)}
              aria-label="이전 달" title={older9 ? `${older9} 경기로` : "더 이전 경기가 없어요"}
            >
              <ChevronLeft size={22} strokeWidth={2} aria-hidden="true" />
            </button>
            <button
              type="button" className="scr-gday-btn is-newer" disabled={!newer9} onClick={() => goMonth9(newer9)}
              aria-label="다음 달" title={newer9 ? `${newer9} 경기로` : "더 최근 경기가 없어요"}
            >
              <ChevronRight size={22} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>
        </>
      )}
      <div className={cx("scr-feed-rows scr-feed-group-page-rows", !view.isMobile && "scr-gtab-list", view.leagueCol && "has-league")}>
        {!view.isMobile && filtered.length > 0 && <GameTableHead selecting={!!selection} leagueCol={view.leagueCol} />}
        {filtered.length === 0 ? (
          <div className="scr-empty">{serverBusy ? "찾는 중…" : "결과가 없어요"}</div>
        ) : (
          <GameNameHits.Provider value={nameHits}>{filtered.map((item) => {
            const { key, ...p } = rowPropsOf(item, { selecting: !!selection, canPick, picked: pickedSet ?? null });
            return <FeedRow key={key} {...p} minute={minute} view={view} act={act} />;
          })}</GameNameHits.Provider>
        )}
        {serverGames?.cursor && (
          <div ref={moreRef} className="scr-feed-more-sentinel">
            {moreBusy && <LoadingMark />}
          </div>
        )}
      </div>
    </div>
  );
});
