import { memo, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { UserPlus, X, Monitor, CircleHelp, RotateCcw, ChevronDown, Flame, CalendarCheck, Eraser } from "lucide-react";
import Avatar from "../../components/common/Avatar";
import Pagination from "../../components/common/Pagination";
import SearchFilterBar from "../../components/common/SearchFilterBar";
import { useUrlState } from "../../hooks/useUrlState";
import PillTabs from "../../components/common/PillTabs";
import FilterItem from "../../components/common/FilterItem";
import Select from "../../components/common/Select";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { LoadingMark } from "../../components/common/Feedback";
import { showToast } from "../../components/common/Toast";
import CreateMemberModal from "../../modals/CreateMemberModal";
import MemberRosterImageField from "./MemberRosterImageField";
import MemberManageFields from "./MemberManageFields";
import ParticipationModal from "./ParticipationModal";
import { cx } from "../../utils/format";
import { useAppStore } from "../../store/appStore";
import { api } from "../../api/client";
import { ROLE_INFO, isAdminRole } from "../../constants/roles";
import type { Member, MemberRole, MemberStatus, ReplayNameMappingEntry, ReplayNameMappingKind } from "../../types";

const PAGE_SIZE = 20;

const ROLE_BADGE_ORDER: MemberRole[] = ["0202"];
const ROLE_BADGE_CLASS: Partial<Record<MemberRole, string>> = {
  "0202": "scr-status-admin",
};

function memberRoleBadges(roles: MemberRole[]): { role: MemberRole; label: string; className: string }[] {
  return ROLE_BADGE_ORDER
    .filter((r) => roles.includes(r))
    .map((r) => ({ role: r, label: ROLE_INFO[r], className: ROLE_BADGE_CLASS[r]! }));
}

type StatusFilter = "all" | MemberStatus;
const FILTER_OPTS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "전체" },
  { value: "pending", label: "승인대기" },
  { value: "active", label: "활성" },
  { value: "suspended", label: "정지" },
  { value: "withdrawn", label: "탈퇴" },
];

const STATUS_LABEL: Record<MemberStatus, string> = {
  pending: "승인대기",
  active: "활성",
  suspended: "정지",
  withdrawn: "탈퇴",
};

const FREQUENT_NON_MEMBER_MIN = 3;
/** 아래 목록(미매핑 · 자주 뛴 비회원)을 한 번에 그리는 줄 수 — [더 보기]마다 이만큼 더(★ 접기 버벅임 · 2026-12-01). */
const LIST_STEP = 100;

const KIND_PICK_OPTS: { value: ReplayNameMappingKind; label: string }[] = [
  { value: "member", label: "회원" },
  { value: "unregistered", label: "비회원" },
  { value: "computer", label: "컴퓨터" },
];

interface PendingAction {
  title: string;
  message: string;
  confirmLabel: string;
  run: () => void;
}

export default function MembersScreen() {
  const members = useAppStore((s) => s.members);
  const currentUser = useAppStore((s) => s.user);
  const [filterRaw, setFilterRaw] = useUrlState("st", "all");
  const filter = filterRaw as StatusFilter;
  const setFilter = setFilterRaw as (v: StatusFilter) => void;
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [partOpen, setPartOpen] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const toggleExpanded = useCallback((id: string) => setExpandedIds((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  }), []);
  const isAdmin = !!currentUser && isAdminRole(currentUser.roles);

  const [entries, setEntries] = useState<ReplayNameMappingEntry[]>([]);
  const [mapLoading, setMapLoading] = useState(true);
  const [mapError, setMapError] = useState("");
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.listReplayNameMappings()
      .then(setEntries)
      .catch((e) => setMapError(e instanceof Error ? e.message : "게임아이디 목록을 불러오지 못했어요."))
      .finally(() => setMapLoading(false));
  }, []);

  const rows = useMemo(() => {
    const list = members.filter((m) => filter === "all" || m.status === filter);
    return [...list].sort((a, b) => {
      const aTime = filter === "all" ? a.createdAt : a.updatedAt;
      const bTime = filter === "all" ? b.createdAt : b.updatedAt;
      return bTime.localeCompare(aTime);
    });
  }, [members, filter]);

  useEffect(() => { setPage(1); setExpandedIds(new Set()); }, [filter]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const idsByMember = useMemo(() => {
    const map = new Map<string, ReplayNameMappingEntry[]>();
    for (const e of entries) {
      if (e.kind !== "member" || !e.member) continue;
      const list = map.get(e.member.id) ?? [];
      list.push(e);
      map.set(e.member.id, list);
    }
    for (const list of map.values()) list.sort((a, b) => (b.lastSeen ?? "").localeCompare(a.lastSeen ?? ""));
    return map;
  }, [entries]);

  const byRecency = (a: ReplayNameMappingEntry, b: ReplayNameMappingEntry) =>
    (b.lastSeen ?? "").localeCompare(a.lastSeen ?? "");

  const [unresolvedSort, setUnresolvedSort] = useState<"recent" | "count">("recent");
  const unresolvedRows = useMemo(() => {
    const list = entries.filter((e) => e.kind === "unresolved");
    if (unresolvedSort === "count") {
      return [...list].sort((a, b) =>
        (b.appearances ?? 0) - (a.appearances ?? 0) || byRecency(a, b));
    }
    return [...list].sort(byRecency);
  }, [entries, unresolvedSort]);
  const nonMemberRows = useMemo(() => {
    return entries.filter((e) => e.kind === "unregistered").sort(byRecency);
  }, [entries]);
  const frequentNonMemberRows = useMemo(
    () => nonMemberRows.filter((e) => (e.appearances ?? 0) >= FREQUENT_NON_MEMBER_MIN),
    [nonMemberRows],
  );
  const computerRows = useMemo(
    () => entries.filter((e) => e.kind === "computer").sort(byRecency),
    [entries],
  );

  const memberOptions = useMemo(
    () => members
      .filter((m) => m.status === "active")
      .map((m) => ({ value: m.id, label: `${m.nickname} (${m.battletag})` }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    [members],
  );

  const applyMapping = useCallback(async (rawName: string, kind: ReplayNameMappingKind, memberId?: string) => {
    setMapError("");
    setBusy(true);
    try {
      const saved = await api.setReplayNameMapping(rawName, kind, memberId);
      setEntries((prev) => prev.map((p) => (p.rawName === saved.rawName ? saved : p)));
    } catch (e) {
      setMapError(e instanceof Error ? e.message : "저장에 실패했어요.");
    } finally {
      setBusy(false);
    }
  }, []);

  /* ★ 안 쓰는 아이디 정리(2026-11-30, 요청: "미매핑 아이디는 대부분 공방이라 공방 데이터 삭제 시 안 쓰는 데이터가 돼 · 그거 정리하는 버튼") — 미매핑 목록은 남은 판에서
     그때그때 뽑아 판을 지우면 저절로 빠진다. 남는 것은 비회원 · 컴퓨터로 분류해 둔 이름 — 남은 판 어디에도 안 나오는 것을 센 뒤(dryRun) 확인 받고 지운다. 회원 아이디는 안 건드린다. */
  const cleanupIds = useCallback(async () => {
    setMapError("");
    try {
      const dry = await api.cleanupReplayNameMappings(true);
      if (dry.count === 0) { showToast("정리할 아이디가 없어요."); return; }
      const ex = dry.names.slice(0, 5).join(", ") + (dry.count > 5 ? ` 외 ${dry.count - 5}개` : "");
      setPending({
        title: "안 쓰는 아이디 정리",
        message: `비회원 · 컴퓨터로 분류해 둔 아이디 ${dry.count}개가 남은 경기 어디에도 안 나와요(${ex}). 분류 기록을 지울까요? 나중에 그 아이디가 다시 나오면 미매핑으로 떠요.`,
        confirmLabel: "정리",
        run: () => void (async () => {
          setBusy(true);
          try {
            const done = await api.cleanupReplayNameMappings(false);
            setEntries(await api.listReplayNameMappings());
            showToast(`아이디 ${done.count}개를 정리했어요.`);
          } catch (e) {
            setMapError(e instanceof Error ? e.message : "정리에 실패했어요.");
          } finally {
            setBusy(false);
          }
        })(),
      });
    } catch (e) {
      setMapError(e instanceof Error ? e.message : "정리할 아이디를 세지 못했어요.");
    }
  }, []);

  const memberLabel = useCallback((id: string) => memberOptions.find((o) => o.value === id)?.label ?? "회원", [memberOptions]);
  /* ★ 펼치고 접을 때 버벅임(2026-11-30, 지적: "회원 상세 접고 펼 때 너무 버벅임") — 옛: 한 줄을 펼칠 때마다 화면 전체를 다시 그려 접힌 스무 줄 각각의 '+ 아이디 연결'
     고르기(미매핑 · 비회원 아이디 전부)와 아래 미매핑 · 비회원 목록(줄마다 회원 고르기)까지 매번 새로 만들었다. 이제 회원 줄은 memo 조각(MemberRowItem)이라 그 줄만 ·
     상세는 처음 펼칠 때 만든다 · 아래 두 목록은 자료가 바뀔 때만 다시 짓는다(펼침 상태와 무관). */
  const addOptions = useMemo(() => [...unresolvedRows, ...nonMemberRows].map((e) => ({ value: e.rawName, label: e.rawName })), [unresolvedRows, nonMemberRows]);
  const onLink = useCallback((rawName: string, m: Member) => setPending({
    title: "연결 확인",
    message: `"${rawName}"을(를) "${m.nickname}"에게 연결할까요?`,
    confirmLabel: "연결",
    run: () => void applyMapping(rawName, "member", m.id),
  }), [applyMapping]);
  const onUnlink = useCallback((rawName: string, m: Member) => setPending({
    title: "연결 해제",
    message: `"${rawName}"을(를) ${m.nickname}에게서 떼어 미지정으로 되돌릴까요?`,
    confirmLabel: "해제",
    run: () => void applyMapping(rawName, "unresolved"),
  }), [applyMapping]);

  const nonMemberRowOf = useCallback((e: ReplayNameMappingEntry) => (
    <NonMemberRow
      key={e.rawName}
      entry={e}
      isAdmin={isAdmin}
      busy={busy}
      memberOptions={memberOptions}
      memberLabel={memberLabel}
      onPick={(kind, memberId) => setPending({
        title: "연결 확인",
        message: `"${e.rawName}"을(를) "${kind === "member" && memberId ? memberLabel(memberId) : kind === "computer" ? "컴퓨터" : "비회원"}"(으)로 연결할까요?`,
        confirmLabel: "연결",
        run: () => void applyMapping(e.rawName, kind, memberId),
      })}
      onRevert={() => setPending({
        title: "매핑 되돌리기",
        message: `"${e.rawName}" 연결을 지우고 미지정으로 되돌릴까요?`,
        confirmLabel: "되돌리기",
        run: () => void applyMapping(e.rawName, "unresolved"),
      })}
    />
  ), [isAdmin, busy, memberOptions, memberLabel, applyMapping]);
  /* ★ 아래 두 목록은 100줄씩(2026-12-01, 지적: "아직도 회원 접기 느려") — 미매핑 아이디가 수만 줄이면 위에서 무엇 하나만 바뀌어도 브라우저가 그 수만 줄의 스타일을
     다시 봤다(2만5천 줄 · 폰 속도에서 누를 때마다 약 0.5초 멈춤). 처음 LIST_STEP 줄만 그리고 [더 보기]로 늘린다(정렬 · 거름은 전체에서 그대로). */
  const [unresN, setUnresN] = useState(LIST_STEP);
  const [freqN, setFreqN] = useState(LIST_STEP);
  const unresolvedList = useMemo(() => unresolvedRows.slice(0, unresN).map(nonMemberRowOf), [unresolvedRows, unresN, nonMemberRowOf]);
  const frequentList = useMemo(() => frequentNonMemberRows.slice(0, freqN).map(nonMemberRowOf), [frequentNonMemberRows, freqN, nonMemberRowOf]);
  const [nonN, setNonN] = useState(LIST_STEP);
  const nonMemberList = useMemo(() => nonMemberRows.slice(0, nonN).map(nonMemberRowOf), [nonMemberRows, nonN, nonMemberRowOf]);

  return (
    <div className="scr-screen scr-members-screen-v2">
      <div className="scr-v2-toolbar scr-members-toolbar">
        <h1 className="scr-title scr-v2-toolbar-title">회원</h1>
      </div>

      {isAdmin && (
        <div className="scr-v2-primary-row">
          <button type="button" className="scr-rect-btn" onClick={() => setCreating(true)}>
            <UserPlus size={14} /> 생성
          </button>
          {/* 참여현황(2026-11-20, 요청: "회원관리 맨 위에 버튼으로 참여현황 보기 메뉴 추가") — ParticipationModal. */}
          <button type="button" className="scr-rect-btn" onClick={() => setPartOpen(true)}>
            <CalendarCheck size={14} /> 참여현황
          </button>
          <button type="button" className="scr-rect-btn" onClick={() => void cleanupIds()} disabled={busy || mapLoading}
            title="비회원 · 컴퓨터로 분류해 둔 아이디 가운데 남은 경기에 안 나오는 것을 지워요(공방 정리 뒤 남는 기록)">
            <Eraser size={14} /> 아이디 정리
          </button>
        </div>
      )}
      {isAdmin && partOpen && <ParticipationModal onClose={() => setPartOpen(false)} />}

      <SearchFilterBar
        count={rows.length}
        countLabel="명"
        filterPanel={
          <FilterItem label="상태">
            <PillTabs options={FILTER_OPTS} value={filter} onChange={setFilter} aria-label="회원 상태" />
          </FilterItem>
        }
      />

      <div className="scr-members-list-v2">
        {rows.length === 0 && <div className="scr-empty">회원이 없어요</div>}

        <div className="scr-member-rows">
          {pageRows.map((m) => (
            <MemberRowItem
              key={m.id} m={m} ids={idsByMember.get(m.id) ?? NO_IDS} expanded={expandedIds.has(m.id)} isAdmin={isAdmin} busy={busy}
              mapLoading={mapLoading} addOptions={addOptions} onToggle={toggleExpanded} onLink={onLink} onUnlink={onUnlink}
            />
          ))}
        </div>

        <Pagination page={page} totalPages={totalPages} onChange={setPage} />
      </div>

      {mapError && <div className="scr-err">{mapError}</div>}

      {!mapLoading && unresolvedRows.length > 0 && (
        <div className="scr-members-sublist">
          <div className="scr-members-sublist-head">
            <CircleHelp size={13} /> 미매핑 게임아이디 <span className="scr-members-sublist-count">{unresolvedRows.length}</span>
            <span className="scr-members-sublist-sort">
              {([["recent", "최근 등장순"], ["count", "등장횟수순"]] as const).map(([v, label]) => (
                <button
                  key={v} type="button"
                  className={cx("scr-compact-rect-btn", unresolvedSort !== v && "is-secondary")}
                  onClick={() => setUnresolvedSort(v)}
                >
                  {label}
                </button>
              ))}
            </span>
          </div>
          <div className="scr-member-rows">
            {unresolvedList}
            {unresolvedRows.length > unresN && (
              <button type="button" className="scr-compact-rect-btn is-secondary scr-members-more" onClick={() => setUnresN((n) => n + LIST_STEP)}>
                더 보기 ({(unresolvedRows.length - unresN).toLocaleString()}개 남음)
              </button>
            )}
          </div>
        </div>
      )}

      {!mapLoading && frequentNonMemberRows.length > 0 && (
        <div className="scr-members-sublist">
          <div className="scr-members-sublist-head">
            <Flame size={13} /> {FREQUENT_NON_MEMBER_MIN}판 이상 뛴 비회원 <span className="scr-members-sublist-count">{frequentNonMemberRows.length}</span>
            <span className="scr-members-sublist-note">최근 플레이순</span>
          </div>
          <div className="scr-member-rows">
            {frequentList}
            {frequentNonMemberRows.length > freqN && (
              <button type="button" className="scr-compact-rect-btn is-secondary scr-members-more" onClick={() => setFreqN((n) => n + LIST_STEP)}>
                더 보기 ({(frequentNonMemberRows.length - freqN).toLocaleString()}개 남음)
              </button>
            )}
          </div>
        </div>
      )}

      {!mapLoading && nonMemberRows.length > 0 && (
        <div className="scr-members-sublist">
          <div className="scr-members-sublist-head">
            <CircleHelp size={13} /> 비회원 플레이어 <span className="scr-members-sublist-count">{nonMemberRows.length}</span>
          </div>
          <div className="scr-member-rows">
            {nonMemberList}
            {nonMemberRows.length > nonN && (
              <button type="button" className="scr-compact-rect-btn is-secondary scr-members-more" onClick={() => setNonN((n) => n + LIST_STEP)}>
                더 보기 ({(nonMemberRows.length - nonN).toLocaleString()}개 남음)
              </button>
            )}
          </div>
        </div>
      )}

      {!mapLoading && computerRows.length > 0 && (
        <div className="scr-members-sublist">
          <div className="scr-members-sublist-head">
            <Monitor size={13} /> 컴퓨터 플레이어 <span className="scr-members-sublist-count">{computerRows.length}</span>
          </div>
          <div className="scr-member-rows">
            {computerRows.slice(0, LIST_STEP * 3).map((e) => (
              <div key={e.rawName} className="scr-member-row scr-member-row-static">
                <span className="scr-member-row-cluster">
                  <span className="scr-mono scr-member-gameid-name">{e.rawName}</span>
                  {isAdmin && (
                    <button
                      type="button" className="scr-icon-btn scr-member-gameid-unlink"
                      disabled={busy}
                      onClick={() => setPending({
                        title: "미지정으로 되돌리기",
                        message: `"${e.rawName}"은(는) 컴퓨터가 아닌가요? 미지정으로 되돌릴까요?`,
                        confirmLabel: "되돌리기",
                        run: () => void applyMapping(e.rawName, "unresolved"),
                      })}
                      title="컴퓨터 아님 — 미지정으로 되돌리기" aria-label="미지정으로 되돌리기"
                    >
                      <RotateCcw size={13} />
                    </button>
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {pending && (
        <ConfirmDialog
          title={pending.title}
          message={pending.message}
          confirmLabel={pending.confirmLabel}
          onConfirm={() => { const { run } = pending; setPending(null); run(); }}
          onCancel={() => setPending(null)}
        />
      )}

      {creating && <CreateMemberModal onClose={() => setCreating(false)} />}
    </div>
  );
}

const NO_IDS: ReplayNameMappingEntry[] = [];

/** 회원 한 줄(★ 위 펼침 버벅임) — memo 라 펼친 줄만 다시 그린다 · 상세(관리 칸 · 사진 · 게임아이디 · 연결 고르기)는 펼칠 때 만들고 다 접힌 뒤 걷는다(접는 움직임 동안은 둔다). */
const MemberRowItem = memo(function MemberRowItem({ m, ids, expanded, isAdmin, busy, mapLoading, addOptions, onToggle, onLink, onUnlink }: {
  m: Member;
  ids: ReplayNameMappingEntry[];
  expanded: boolean;
  isAdmin: boolean;
  busy: boolean;
  mapLoading: boolean;
  addOptions: { value: string; label: string }[];
  onToggle: (id: string) => void;
  onLink: (rawName: string, m: Member) => void;
  onUnlink: (rawName: string, m: Member) => void;
}) {
  /* 상세는 펼친 동안만 둔다(접으면 다음 틱에 걷는다 · 다시 펴면 새로 — 안 저장한 고침은 비운다). */
  const [opened, setOpened] = useState(expanded);
  useEffect(() => {
    if (expanded) { setOpened(true); return undefined; }
    const t = window.setTimeout(() => setOpened(false), 0);   // 접힘은 바로(높이 애니메이션 걷음 · 2026-12-01) — 다음 틱에 속을 걷는다
    return () => window.clearTimeout(t);
  }, [expanded]);
  let body: ReactNode = null;
  if (opened || expanded) {
    body = (
      <div className="scr-member-gameids">
        {/* 접는 동안에도 둔다 — 옛: 접는 순간 관리 칸 · 사진이 빠져 판 높이가 툭 줄고 나서야 접혔다(같은 날 버벅임 ★). */}
        {isAdmin && <MemberManageFields member={m} />}
        {isAdmin && <MemberRosterImageField member={m} />}
        <div className="scr-member-gameids-head">
          <span>게임아이디 {ids.length > 0 && <b>{ids.length}</b>}</span>
        </div>
        {mapLoading ? (
          <LoadingMark />
        ) : ids.length === 0 ? (
          <div className="scr-member-gameids-empty">게임아이디가 없어요</div>
        ) : (
          ids.map((e) => (
            <div key={e.rawName} className="scr-member-gameid-item">
              <span className="scr-mono scr-member-gameid-name">{e.rawName}</span>
              {isAdmin && (
                <button
                  type="button" className="scr-icon-btn scr-member-gameid-unlink"
                  disabled={busy}
                  onClick={() => onUnlink(e.rawName, m)}
                  aria-label="연결 해제" title="연결 해제 (미지정으로)"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          ))
        )}
        {isAdmin && addOptions.length > 0 && (
          <div className="scr-member-gameid-add">
            <Select
              size="sm" className="scr-member-gameid-add-select"
              value="" placeholder="+ 아이디 연결"
              options={addOptions}
              onChange={(rawName) => onLink(rawName, m)}
              disabled={busy}
              minDropWidth={220}
            />
          </div>
        )}
      </div>
    );
  }
  return (
    <div className={cx("scr-member-row-wrap", expanded && "scr-member-row-wrap-open")}>
      <button type="button" className="scr-member-row" onClick={() => onToggle(m.id)}>
        <span className="scr-member-row-cluster">
          <Avatar member={m} size={36} />
          <div className="scr-member-row-main">
            <span className="scr-member-row-name">{m.nickname}</span>
            <span className="scr-member-row-tag scr-mono">{m.battletag}</span>
          </div>
          {memberRoleBadges(m.roles).map((badge) => (
            <span key={badge.role} className={cx("scr-status-badge", badge.className)}>{badge.label}</span>
          ))}
          <span className={cx("scr-status-badge", `scr-status-${m.status}`)}>{STATUS_LABEL[m.status]}</span>
          <ChevronDown size={14} className={cx("scr-member-row-chevron", expanded && "scr-member-row-chevron-open")} />
        </span>
      </button>
      <div className={cx("scr-member-gameids-clip", expanded && "scr-member-gameids-clip-open")} aria-hidden={!expanded}>
        <div className="scr-member-gameids-clip-inner">{body}</div>
      </div>
    </div>
  );
});

function NonMemberRow({ entry, isAdmin, busy, memberOptions, onPick, onRevert }: {
  entry: ReplayNameMappingEntry;
  isAdmin: boolean;
  busy: boolean;
  memberOptions: { value: string; label: string }[];
  memberLabel: (id: string) => string;
  onPick: (kind: ReplayNameMappingKind, memberId?: string) => void;
  onRevert: () => void;
}) {
  const [showMemberSelect, setShowMemberSelect] = useState(false);
  return (
    <div className="scr-member-row scr-member-row-static">
      <span className="scr-member-row-cluster">
        <span className="scr-mono scr-member-gameid-name">{entry.rawName}</span>
        <span className={cx("scr-status-badge", entry.kind === "unresolved" ? "scr-status-pending" : "scr-status-suspended")}>
          {entry.kind === "unresolved" ? "미지정" : "비회원"}
        </span>
        {entry.appearances != null && (
          <span className="scr-member-gameid-meta">
            {entry.appearances}경기{entry.lastSeen ? ` · ${entry.lastSeen.slice(5).replace("-", ".")}` : ""}
          </span>
        )}
        {isAdmin && (
          showMemberSelect ? (
            <span className="scr-member-row-mapctl">
              <Select
                size="sm" className="scr-member-gameid-add-select"
                value="" options={memberOptions} placeholder="회원 선택"
                onChange={(id) => { setShowMemberSelect(false); onPick("member", id); }}
                disabled={busy} minDropWidth={280}
              />
              <button
                type="button" className="scr-icon-btn scr-member-gameid-unlink" disabled={busy}
                onClick={() => setShowMemberSelect(false)} aria-label="취소" title="취소"
              >
                <X size={13} />
              </button>
            </span>
          ) : (
            <span className="scr-member-row-mapctl">
              <Select
                size="sm" className="scr-member-gameid-kind-select"
                value="" options={KIND_PICK_OPTS} placeholder="연결"
                onChange={(v) => {
                  if (v === "member") setShowMemberSelect(true);
                  else onPick(v as ReplayNameMappingKind);
                }}
                disabled={busy}
              />
              {entry.kind !== "unresolved" && (
                <button
                  type="button" className="scr-icon-btn scr-member-gameid-unlink" disabled={busy}
                  onClick={onRevert} aria-label="미지정으로 되돌리기" title="미지정으로 되돌리기"
                >
                  <RotateCcw size={13} />
                </button>
              )}
            </span>
          )
        )}
      </span>
    </div>
  );
}
