import { memo, useEffect, useReducer, useState, type ReactNode, type RefObject } from "react";
import { useReplayMapTick } from "scplay";
import { RowCheck } from "../../components/common/Selection";
import { cx } from "../../utils/format";
import { formatAgo, formatKoreanTime, formatWhen } from "../../utils/date";

/** 게임 줄의 때 — 날짜(오늘 · 어제 · 요일 · 날짜) 아래 줄에 시각(2026-11-04, 요청: "게임 목록 타임스탬프에 시각도 표시 · 시각은 날짜 아래 줄") —
 *  시작 시각을 아는 경기(withClock · gameStartedAt)만. 다른 줄(글 · 리그 예정)은 옛 한 줄 그대로. */
function whenNode(item: { kind: string; time: number; withClock: boolean }): ReactNode {
  if (item.kind !== "gameResult" || !item.withClock) return formatAgo(item.time);
  /* 시각이 아래 줄에 붙으니 날짜 칸은 '몇 분 · 몇 시간 전' 대신 "오늘"(2026-11-13, 요청: "몇 분 전 몇 시간 전 대신 오늘 · 옆에 시각이 붙으니까"). */
  const day = formatWhen(item.time);
  return <span className="scr-when2"><span>{day}</span><span className="scr-when2-clock">{formatKoreanTime(new Date(item.time))}</span></span>;
}
import { gamePlayable } from "../../utils/gamePlayable";
import { isSecretGame } from "../../utils/gameAccess";
import { GameRowNames, GameRowStatus, ListRow } from "../games/GameRow";
import { StartMapCell } from "../games/GameTable";
import { GameTableRow, UnhideRequestButton } from "../games/GameTable";
import { commentStatOf, subscribeComments } from "./Comments";
import { PostBadges, postWhenText } from "../board/PostCard";
import {
  commentTargetOf, rowFlagsOf, rowKeyOf, type DisplayItem,
} from "./feedItems";
import type { GameResult, Member } from "../../types";
import MatchNoCopy from "../games/MatchNoCopy";

/* ★ 목록 한 줄 — memo(2026-10-19, 요청: "…목록과 상세등 모두 컴포넌트 분리"). 게임 목록 · 게시판 목록이 같이 쓴다.
   손잡이는 늘 같은 그릇(act)으로 받고 누를 때 그릇 안의 최신 것을 부른다 — 그래서 고르기·새 글 표시·댓글 수처럼 제 것이 바뀔 때만 다시 그린다. */

export interface RowAct {
  open: (item: DisplayItem) => void;
  /** 한 판 숨기기(확인 창을 띄운다) — PC 게임 표의 링크 칸. */
  hide: (item: DisplayItem) => void;
  toggle: (key: string) => void;
  setMany: (keys: Iterable<string>, picked: boolean) => void;
}

export interface RowView {
  isMobile: boolean;
  memberOf: (id: string) => Member | undefined;
  /** 고르기 줄(체크) — 고르기를 못 하는 화면(홈)은 false. */
  selecting: boolean;
  /** 폰 선택 모드 — 켜진 동안 줄 누름은 열기가 아니라 고르기다. */
  selMode: boolean;
  selectionNote: string;
  /** PC 게임 표의 리그 칸 — 리그 탭에서만 선다(GameTable ★★ · 2026-10-20). */
  leagueCol: boolean;
}

function rowStatusOf(item: DisplayItem) {
  if (item.kind === "leagueMatch") {
    const done = item.match.setsWonA !== null && item.match.setsWonB !== null;
    return (
      <span className={cx("scr-feed-row-status", done && "scr-feed-row-status-faded")}>
        {done ? "Finish" : "Ready"}
      </span>
    );
  }
  if (item.kind === "gameResult") return <GameRowStatus game={item.gameResult} data play={gamePlayable(item.gameResult)} />;
  return null;
}

/** 게임 줄 이름 — 맵 이름이 늦게 오면(맵 받기) 이 줄만 다시 그린다. */
function GameNames({ game, memberOf, mobile }: { game: GameResult; memberOf: RowView["memberOf"]; mobile: boolean }) {
  useReplayMapTick();
  /* 예상 승리 확률 — 목록 응답에 실려 온 값(서버가 그 판 앞까지로 셈해 둔 것 · 2026-11-17 · 옛: 화면이 12달 티어를 따로 받아 셈해 늦게 떴다). */
  return <GameRowNames game={game} memberOf={memberOf} mobile={mobile} playable={gamePlayable(game)} winP={game.winProb ?? null} />;
}

function rowDesc(item: DisplayItem, view: RowView) {
  if (item.kind === "leagueMatch") {
    const m = item.match;
    const sideText = (t: typeof m.teamA) => (
      t === null ? "미정"
        : t.name?.trim() ? t.name.trim()   // 팀 이름(외부 팀 · 2026-12-17)
          : t.members.length === 1 ? t.members[0].nickname
            : t.members.length > 1 ? `${t.label}팀`
              : t.label
    );
    return (
      <>
        <span className="scr-feed-row-name scr-feed-row-name-clip">
          <span className="scr-feed-row-name-main">{sideText(m.teamA)}</span>
        </span>
        <span className="scr-feed-row-arrow scr-feed-row-colon" aria-hidden>:</span>
        <span className="scr-feed-row-name scr-feed-row-name-clip">
          <span className="scr-feed-row-name-main">{sideText(m.teamB)}</span>
        </span>
      </>
    );
  }
  if (item.kind === "post") {
    return (
      <span className="scr-feed-row-names scr-feed-row-name-clip">
        <PostBadges post={item.post} />
        <span className="scr-feed-row-em">{item.post.title}</span>
        {item.post.category === "schedule" && item.post.scheduledDate && (
          <span className="scr-post-when">{postWhenText(item.post.scheduledDate, item.post.scheduledTime)}</span>
        )}
      </span>
    );
  }
  return <GameNames game={item.gameResult} memberOf={view.memberOf} mobile={view.isMobile} />;
}

export const FeedRow = memo(function FeedRow({ item, flag, notes, pickable, picked, minute, view, act }: {
  item: DisplayItem;
  flag: "new" | "update" | null;
  notes: number;
  pickable: boolean;
  picked: boolean;
  /** 분 단위 시계 — '몇 분 전'이 흐르게 분마다 바뀐다. */
  minute: number;
  view: RowView;
  act: RefObject<RowAct>;
}) {
  void minute;
  const key = rowKeyOf(item);
  const { isMobile, selecting, selMode } = view;
  const secret = item.kind === "gameResult" && isSecretGame(item.gameResult);
  const check = selecting && (
    <RowCheck
      checked={picked} disabled={!pickable}
      disabledTitle={secret ? "숨긴 경기는 고를 수 없어요" : view.selectionNote}
      onChange={() => act.current.toggle(key)}
    />
  );
  /* PC 게임 줄은 표 한 줄(GameTable ★★ · 2026-10-19) — 머리 줄은 목록이 단다(GameListPage). */
  if (!isMobile && item.kind === "gameResult") {
    const lg = item.gameResult.league;
    return (
      <GameTableRow
        game={item.gameResult} memberOf={view.memberOf}
        check={check} picked={picked} disabled={secret}
        onClick={() => act.current.open(item)}
        when={whenNode(item)}
        onHide={() => act.current.hide(item)}
        leagueCol={view.leagueCol}
        league={lg ? { name: lg.leagueName, round: `${lg.roundName}${lg.matchInRound ? ` ${lg.matchInRound}경기` : ""} ${lg.setNo}세트` } : null}
      />
    );
  }
  return (
    <ListRow
      check={selecting && (
        <RowCheck
          checked={picked} disabled={!pickable}
          disabledTitle={secret ? "숨긴 경기는 고를 수 없어요" : view.selectionNote}
          onChange={() => act.current.toggle(key)}
        />
      )}
      picked={picked}
      className={cx(
        item.kind === "gameResult" && "scr-feed-row-game scr-gm",
        secret && "scr-feed-row-secret",
      )}
      disabled={secret && !(isMobile && selMode)}
      onClick={() => {
        /* 폰 선택 모드에서는 줄 전체가 고르기다(Selection.tsx ★) — 못 고르는 줄은 그대로 둔다. */
        if (isMobile && selMode) { if (pickable) act.current.toggle(key); return; }
        act.current.open(item);
      }}
      onLongPress={isMobile && selecting ? () => {
        if (pickable) act.current.toggle(key);
        else act.current.setMany([], true);
      } : undefined}
      status={rowStatusOf(item)}
      lead={item.kind === "gameResult" && !secret ? <StartMapCell game={item.gameResult} memberOf={view.memberOf} /> : undefined}
      above={item.kind === "gameResult" && item.gameResult.league ? (
        /* 리그 판 배지 — 리그 이름 · 라운드 · 세트(요청: "위에 별도 배지로 리그명 라운드명 세트번호(2026 팀리그 · 결승 · 1세트)"). */
        <span className="scr-league-tag">
          {item.gameResult.league.leagueName} · {item.gameResult.league.roundName}{item.gameResult.league.matchInRound ? ` ${item.gameResult.league.matchInRound}경기` : ""} · {item.gameResult.league.setNo}세트
        </span>
      ) : undefined}
      desc={<>
        {rowDesc(item, view)}
        {secret && <UnhideRequestButton game={item.gameResult} inRow />}
        {/* 게임 줄은 줄 아래 가운데 '댓글 N'(GameRow GameDataButton · 2026-10-29)이 맡아 [N] 을 걷는다(요청: "이거도 댓글 표시 아녀? 제거"). */}
        {notes > 0 && item.kind !== "gameResult" && (
          <span className="scr-feed-row-notes" title={`댓글 ${notes}개`}>[{notes}]</span>
        )}
      </>}
      top={flag && (
        <span className={cx("scr-feed-row-flag", `scr-feed-row-flag-${flag}`)}>
          {flag === "new" ? "NEW" : "UPDATE"}
        </span>
      )}
      side={whenNode(item)}
      corner={item.kind === "gameResult" && item.gameResult.matchNo ? <MatchNoCopy no={item.gameResult.matchNo} /> : undefined}   /* 오버레이 · 누르면 복사(2026-11-19) */
    />
  );
});

/** 목록 화면의 시계 — 분마다(‘몇 분 전’·NEW) 그리고 댓글 수가 바뀔 때 목록을 다시 셈한다. 줄은 제 값이 바뀐 것만 다시 그린다. */
export function useRowClock(): number {
  const [minute, setMinute] = useState(() => Math.floor(Date.now() / 60_000));
  useEffect(() => {
    const t = setInterval(() => setMinute(Math.floor(Date.now() / 60_000)), 60_000);
    return () => clearInterval(t);
  }, []);
  const [, bumpComments] = useReducer((n: number) => n + 1, 0);
  useEffect(() => subscribeComments(bumpComments), []);
  return minute;
}

/** 줄 하나를 그릴 값 — 홈·묶음 목록이 같이 쓴다. */
export function rowPropsOf(item: DisplayItem, pick: { selecting: boolean; canPick: (it: DisplayItem) => boolean; picked: ReadonlySet<string> | null }) {
  const key = rowKeyOf(item);
  const target = commentTargetOf(item);
  const pickable = pick.selecting && pick.canPick(item);
  return {
    key,
    item,
    flag: rowFlagsOf(item)[0] ?? null,
    notes: commentStatOf(target.type, target.id).count,
    pickable,
    picked: pickable && !!pick.picked?.has(key),
  };
}
