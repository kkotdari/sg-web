import type { TruthMix } from "../utils/statsMix";
import type { ReplayMapGrid } from "scplay";

export type BaseRace = "테란" | "프로토스" | "저그";

import type { Race } from "scplay";

export type { Race };

export type GameOutcome = "team1" | "team2" | "draw" | "not_held" | "unknown";

export type GameType = "0101" | "0102" | "0103";
/** 통계 조회의 '전체'(팀전 + 1:1 · 2026-12-23) — 조회 조건(matchType)으로만 쓴다. 판의 종류가 아니다. */
export type StatsAllTypes = "0101,0102";

export type MemberStatus = "pending" | "active" | "suspended" | "withdrawn";

export type MemberRole = "0202" | "0203" | "0204";   // 0204 테스터(2026-11-03)

export interface Member {
  id: string;
  nickname: string;
  battletag: string;
  insta: string;
  avatar: string | null;
  rosterImage: string | null;
  replayAliases: string[];
  roles: MemberRole[];
  status: MemberStatus;
  createdAt: string;
  updatedAt: string;
  /** ★ 탈퇴한 때(2026-11-16 · sg-api members.withdrawn_at — 통계는 그 기간에 회원이던 사람만) · 탈퇴 안 했으면 null. */
  withdrawnAt?: string | null;
  /** ★ 상태 이력(2026-11-30 · sg-api member_status_periods) — [startedAt, endedAt) 동안 그 상태 · 끝이 없으면 지금. 통계는 그 기간에 active 토막이 겹친 사람만. */
  statusPeriods?: MemberStatusPeriod[];
}

export interface MemberStatusPeriod {
  status: MemberStatus;
  startedAt: string;
  endedAt: string | null;
}

export interface SignupPayload {
  id: string;
  password: string;
  nickname: string;
  battletag: string;
  replayAliases: string[];
  insta: string;
  avatar: string | null;
}

export interface MemberCreatePayload {
  id: string;
  password: string;
  nickname: string;
  battletag: string;
  replayAliases?: string[];
  insta: string;
  avatar: string | null;
}

export type ReplayNameKind = "computer" | "unregistered";
export interface ReplayNameClassificationEntry {
  rawName: string;
  kind: ReplayNameKind;
}

export type ReplayNameMappingKind = "member" | "computer" | "unregistered" | "unresolved";
export interface ReplayNameMappingMember {
  id: string;
  nickname: string;
  battletag: string;
  avatar: string | null;
}
export interface ReplayNameMappingEntry {
  rawName: string;
  kind: ReplayNameMappingKind;
  member: ReplayNameMappingMember | null;
  lastSeen: string | null;
  appearances?: number | null;
  hasMatches: boolean;
}

/** 게임 그래프의 한 사람(GET /api/game-results/{id}/curves · 2026-10-21) — 0분부터 1분 간격 · color 는 개인색 "#rrggbb"(못 읽었으면 null). */
export interface GameCurve {
  memberId: string;
  playerName: string;
  team: "team1" | "team2" | string;
  race: Race | "";
  color: string | null;
  wk: number[];
  /** 분마다 인구 · 일꾼 뺀 인구(2026-10-21 · 병력 가치 대신). */
  sp: number[];
  sx: number[];
  /** 분마다 쥔 미네랄 · 가스(자원 그래프 · PC). */
  rm: number[];
  rg: number[];
  /** 분마다 그 앞 1분 동안 캔 미네랄 · 가스(원작 채집 누적 · 참값 판 14 · 2026-10-22) — 누적은 화면이 더한다. 재분석 전 판은 빈 줄. */
  cm?: number[];
  cg?: number[];
  /** 인구 계단 [[초, 인구], …] — 바뀔 때만(건물 칩 팝오버의 그때 인구 · 2026-10-22). 재분석 전 판은 빈 줄. */
  spt?: [number, number][];
  /** 분마다 그 앞 1분 동안 준 · 입은 데미지(체력+실드 · 유닛+건물 · 2026-10-22) — 누적은 화면이 더한다. 옛 판(참값 판 13 아래)은 빈 줄. */
  dd?: number[];
  dt?: number[];
  /** 분마다 그 앞 1분 동안 가져간 · 잃은 자원(병력 + 건물 · 때린 비율로 나눈 몫 — 티어의 교환 이득과 같은 재료) · 가져간 · 잃은 서플라이(2026-11-09 · 덤퍼 ##VALM##).
   *  누적은 화면이 더한다. 재분석 전 판은 빈 줄. */
  vk?: number[];
  vl?: number[];
  sk?: number[];
  sl?: number[];
  /** ★ 분마다 그 앞 1분 동안의 WPA(점 = 이길 확률 %p · sg-api 2026-11-13 · 데이터 창 WPA 탭) — 누적은 화면이 더한다. 내전(팀전 · 1:1)이 아니거나 재료가 없으면 빈 줄. */
  wp?: number[];
  /** 모든 건물의 생애(초) — t 처음 종류 · s 짓기 시작 · d 다 지음(못 지었으면 null) · e 사라짐(끝까지 남았으면 null)
   *  · m 변태들 [새 종류, 변태 시작, 다 됨(못 됐으면 null)](해처리 → 레어 · 크립 → 성큰 …) · PC 건설 줄. */
  /** h — 애드온만: 붙어 있던 본 건물 [같은 사람 blds 안 차례, 붙은 초] · 본 건물이 바뀔 때마다 한 줄(2026-10-22). */
  blds: { t: number; s: number; d: number | null; e: number | null; m: [number, number, number | null][]; x: [number, number][]; h?: [number, number][] }[];
  /** 테크 건물 종류별 첫 한 채 — t 유닛 종류 · s 짓기 시작 초 · e 다 지은 초. */
  techs: { t: number; s: number; e: number }[];
}

export interface GameResultSlot {
  memberId: string;
  race: Race | "";
  rawName?: string | null;
  apm: number | null;
  eapm: number | null;
  cmdCount: number | null;
  effectiveCmdCount: number | null;
  buildCount: number | null;
  /** 시작 위치(타일 · 2026-10-26 · 게임 목록 배치 칸) — 리플레이 MapData.StartLocations(그 슬롯) ÷ 32 · 서버가 반올림. */
  startX?: number | null;
  startY?: number | null;
  color?: string | null;
  observer?: boolean | null;
}

export interface Replay {
  id: number;
  originalName: string;
  displayName: string;
  url: string;
}

export interface ReplayUpload {
  originalName: string;
  displayName: string;
  url: string;
}

export interface GameResultAuthor {
  id: string;
  nickname: string;
}

export interface ItemCommentMention {
  memberId: string;
  nickname: string;
}

export interface ItemCommentAuthor {
  memberId: string;
  nickname: string;
  avatar: string | null;
}

export interface RankingShiftEntry {
  memberId: string;
  nickname: string;
  from: number | null;
  to: number;
  fromPoints?: number | null;
  toPoints?: number | null;
}
export interface RankingShiftSection {
  matchType: GameType;
  shifts: RankingShiftEntry[];
}
export interface RankingShift {
  id: number;
  reason: "daily" | "seed";
  createdAt: string;
  matchIds: number[];
  sections: RankingShiftSection[];
}

export type CommentTargetType =
  | "gameResult" | "rankingShift" | "leagueMatch" | "notice" | "post"
  /** 쇼츠 댓글(2026-11-21 · sg-api target "short" · id 는 쇼츠 id). */
  | "short";
export interface ItemComment {
  id: number;
  targetType: CommentTargetType;
  targetId: number;
  text: string;
  author: ItemCommentAuthor;
  createdAt: string;
  updatedAt: string;
  canEdit: boolean;
  mentions: ItemCommentMention[];
  /** ★ 댓글 첨부(2026-11-16 · sg-api attachments) — 사진 · 동영상(썸네일) · 파일. 옛 응답엔 없다. */
  attachments?: CommentAttachment[];
}
export interface CommentAttachment {
  id: string;
  kind: "photo" | "video" | "file";
  name: string;
  url: string;
  size: number;
  thumbUrl?: string | null;
}
/** 댓글 첨부 보내기 — 남길 옛 첨부는 id · 새 파일은 file(data URL). */
export type CommentAttachmentIn = { id: string } | { file: { name: string; data: string } };

export interface GameResult {
  id: number;
  matchNo: string;
  date: string;
  team1: GameResultSlot[];
  team2: GameResultSlot[];
  result: GameOutcome;
  matchType: GameType;
  gameType?: number;
  replay: Replay | null;
  createdBy: GameResultAuthor | null;
  mapName: string | null;
  gameStartedAt: string | null;
  durationSeconds: number | null;
  mapHash: string | null;
  mapCanonName?: string | null;
  viewCount?: number;
  /** 추천 수 · 내가 추천했나(2026-10-22) · 명예의 전당 판인가(마감 때 추천 3 이상). */
  recommendCount?: number;
  recommended?: boolean;
  fame?: boolean;
  /** 댓글 수(2026-10-29 · 게임 목록 GET /api/game-results 만 싣는다 · 다른 자리는 0). */
  commentCount?: number;
  /** 예상 승리 확률(1팀 · 0~1 · 2026-11-17) — 서버가 판마다 **그 판 앞까지의 판**으로 셈해 둔 값(sg-api win_pred.py) · 게임 목록 · 활동 피드만 싣는다.
   *  못 냈거나(1:1 · 티어를 못 찾은 자리가 절반 넘음) 아직 안 셈한 판은 null. */
  winProb?: number | null;
  /** 편마다 인분 합 [1팀, 2팀](같은 날 · 예상 줄의 시소 — winProb 를 낸 그 인분들의 합) · 없으면 null. */
  teamInbun?: number[] | null;
  hasTruth?: boolean | null;
  hidden?: boolean;
  /** 내전(참가자 전원이 회원)인가 — 서버가 실어 준다(비공개 판은 팀이 비어 슬롯으로 못 가른다 · 2026-10-12). 옛 서버면 없다. */
  clan?: boolean;
  /** 유즈맵 판 — 기록만 남고 통계·재생기에서 빠진다(서버 game_result_ums · 2026-10-19). 옛 서버면 없다. */
  ums?: boolean;
  /** 리그 경기 세트로 쓰인 판이면 그 자리 — 리그 탭의 배지 "2026 팀리그 · 결승 · 1세트"(2026-10-19). 아니면 null · 옛 서버면 없다. */
  league?: GameLeagueTag | null;
}

export interface GameLeagueTag {
  leagueId: number;
  leagueName: string;
  roundName: string;
  /** 라운드 안 경기 번호(1부터 · 결승은 없다 · 2026-10-21). */
  matchInRound?: number | null;
  setNo: number;
}

export interface DeletedGameResult extends GameResult {
  deletedAt: string;
  deletedBy: GameResultAuthor | null;
}

/** 숨긴 경기 해제 요청(운영자 화면 · 서버 game_unhide_requests · 2026-10-19). */
export interface GameUnhideRequest {
  id: number;
  gameResultId: number;
  matchNo: string;
  gameDate: string;
  hiddenAt: string | null;
  requestedBy: string | null;
  createdAt: string;
  status: "pending" | "approved" | "rejected";
}

export type NewGameResult = Omit<GameResult, "id" | "matchNo" | "createdBy" | "replay" | "mapHash"> & {
  replay: ReplayUpload | null;
  mapData: ReplayMapGrid | null;
  chats?: { frame: number; text: string; name?: string }[];
  /** 리플레이 저장자(2026-10-26 · 팀챗/전체 가름). */
  chatSaver?: string | null;
  /** 업로더 한 번 되올리기(2026-11-05) — 보존한 내전 판에도 리플레이 · 기본 정보를 머지한다(서버 GameResultWrite.restore). */
  restore?: boolean;
  /** 명예의 전당에 손으로 넣기(2026-11-06 · 운영자) — 회원 없는 판도 등록 · 머지하고 표식을 단다(서버 GameResultWrite.fame). */
  fame?: boolean;
  /** 참값 없이 등록(2026-11-20 · 배치등록) — 참값만 빼고 다 만든다(통계 · 색인 · 곡선 — 재생만 안 된다 · 서버 GameResultWrite.noTruth → 참값 끔 표식). */
  noTruth?: boolean;
};

/** ★ 게임관리 화면(2026-11-20) — 판별 칸 O/X(sg-api repository.data_flags). protected = 리그 · 명예의 전당 · 쇼츠가 있는 판(참값 삭제 · 완전삭제가 건너뛴다). */
export interface GameDataFlags {
  replay: boolean; truth: boolean; stats: boolean; index: boolean; noTruth: boolean;
  hidden: boolean; deleted: boolean; fame: boolean; league: boolean; shorts: boolean; shared: boolean; protected: boolean;
}
/** 게임관리 거름의 '있다/없다' 칸 이름(서버 GAMES_MANAGE_HAS). */
export type GameManageHasKey = "replay" | "truth" | "stats" | "index" | "noTruth" | "hidden" | "fame" | "league" | "shorts" | "shared";
export interface GameManageQuery {
  /** 기간(경기일 "YYYY-MM-DD" · 비우면 거르지 않음). */
  dateFrom?: string; dateTo?: string;
  /** 체크박스 — 고른 것 중 하나라도(비우면 거르지 않음 · 2026-11-20 둘째). */
  kinds?: ("clan" | "pub" | "league")[];
  types?: ("1v1" | "team" | "ffa" | "ums")[];
  marks?: ("fame" | "shorts" | "shared")[];
  deleted?: "exclude" | "include" | "only";
  has?: Partial<Record<GameManageHasKey, boolean>>;
  page?: number; size?: number; idsOnly?: boolean;
}
export interface GameManagePage {
  total: number; page: number; size: number;
  items: GameResult[];
  flags: Record<string, GameDataFlags>;
  ids: number[] | null;
}

export interface GameResultPage {
  items: GameResult[];
  nextCursor: string | null;
  hasMore: boolean;
  total: number | null;
}

export interface MemberStats {
  plays: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
  bests: number;
  lostBests?: number;
  avgApm: number | null;
  avgEapm: number | null;
  avgCmd: number | null;
  avgEcmd: number | null;
  avgBuild: number | null;
  truthMix: TruthMix | null;
  buildMix?: TruthMix | null;
  avgWorker5: number | null;
  mixPlays: number | null;
  mixSeconds: number | null;
  upPlays: number | null;
  kills?: number | null;
  deaths?: number | null;
  /** 인구 K/D — 잡은·잃은 유닛의 인구 합(저글링 0.5). 새 덤퍼로 구운 경기에만 있다. */
  killSupply?: number | null;
  deathSupply?: number | null;
  kdPlays?: number | null;
  /** 준·입은 데미지 — 체력+실드 점수 합. 유닛·건물로 나눠 오고 화면은 합쳐 보인다. dmgPlays = 그 값이 있는 경기 수. */
  dmgDealtUnit?: number | null;
  dmgDealtBldg?: number | null;
  dmgTakenUnit?: number | null;
  dmgTakenBldg?: number | null;
  dmgPlays?: number | null;
  /** 경기 평균 대비 %(준·입은) — 내 합 ÷ 그 경기들의 '평균 선수' 합 · 100 = 평균. 화면은 '평균의 1.1배 입힘 / 0.8배 입음'.
   *  판 수·길이·팀 인원이 지워진 공평한 자. */
  dmgDealtRel?: number | null;
  dmgTakenRel?: number | null;
  dmgRelPlays?: number | null;
  /** 생산 — 뽑은 병력 값(미네랄 + 가스) 합 · 그 판들의 길이 합(초) · 화면은 분당 값(prodOf · 2026-11-06). */
  prodValue?: number | null;
  prodSeconds?: number | null;
  /** 전투 — 분당 (준 − 입은) 데미지 · 0 = 본전 · +는 남김(sg-api 2026-11-06 밤). */
  fight?: number | null;
  fightPlays?: number | null;
  /** ★ 가치 교환(sg-api 2026-11-08 밤 · 표의 교환 이득 · 교전 참여 칸) — 가져간 · 잃은 · 길이 기대 자원값의 합(새 덤퍼 판만 · valPlays). 교환 이득 = 가져간 ÷ 잃은 · 교전 참여 = 가져간 ÷ 기대. */
  valTaken?: number | null;
  valLost?: number | null;
  valExpected?: number | null;
  valPlays?: number | null;
}

export interface MemberStatsEntry {
  memberId: string;
  overall: MemberStats;
  byRace: Record<BaseRace, MemberStats>;
  mostPlayedRace: Race | null;
  /** 주종족(sg-api · 2026-11-04) — 그 조회 판의 30% 이상을 한 종족(판 많은 순 · 여러 개 가능 · 없으면 최다 하나). 티어는 이 종족 판으로만. */
  mainRaces?: BaseRace[] | null;
  /** 주종족 판을 합친 줄(평균 줄은 사람마다 제 주종족 판을 합친 것). */
  main?: MemberStats | null;
  sortOrder: number | null;
  tieGroup: number | null;
  personScore: number | null;
  superiorCount: number | null;
  equalCount: number | null;
  inferiorCount: number | null;
  rankScore: number | null;
  mu: number | null;
  sigma: number | null;
  ratingGames: number | null;
  provisional: boolean | null;
  /** 티어(sg-api tier.py · 2026-10-27) — 화면은 통계 '전체'(팀전 + 1:1 · 2026-12-23) 조회의 값을 쓴다 · 1 이 가장 높다. */
  tier?: TierEntry | null;
  /** 주종 티어(sg-api mainTier · 2026-11-23) — 주종족 판만 합친 종합(tier 는 전 종족). */
  mainTier?: TierEntry | null;
  /** 주종족(티어 조회 · sg-api mainRace · 2026-11-23) — 10판 넘은 종족 가운데 인분이 가장 높은 종족(없으면 가장 많이 한 종족). */
  mainRace?: BaseRace | null;
  /** 종족별 인분(sg-api tierByRace=true 일 때만 · 2026-10-31) — 그 종족으로 한 판만으로 잰 티어. */
  tierByRace?: Record<string, TierEntry> | null;
}

/** 티어(sg-api tier.py · 2026-10-28 처음부터 다시) — tier/score 는 판이 열 미만이면 null. 인분 = 그 기간 EAPM ÷ 120 × 교환비 보정(cbt) × 승패 보정(adj · 그 기간 판으로). 옛 모형의 칸(dmg · wk · res · sup · prod · skill · eco · arm · expWin · level)은 늘 null. */
export interface TierEntry {
  tier: number | null;
  tiers: number;
  score: number | null;
  plays: number;
  win: number | null;
  dmg: number | null;
  wk: number | null;
  res: number | null;
  sup: number | null;
  /** 생산 값(병력 미네랄+가스) · 스킬 쓴 횟수 — 같은 편 동료 대비 배수(sg-api tier.py · 2026-10-28). */
  /** 생산 보정 배수(인분 = EAPM 인분 × cbt × prod × adj · 같은 편보다 병력을 더 뽑은 정도 · 2026-11-06 다시 씀). */
  prod?: number | null;
  skill?: number | null;
  /** 교환비 보정 배수(그 기간 · 티어 팝업의 근거값 · 인분 = EAPM ÷ 120 × cbt × adj · 2026-10-28). */
  cbt?: number | null;
  /** 생산·인구 한 항목(티어 점수 칸) — 같은 편 동료 대비 배수(2026-10-28). */
  eco?: number | null;
  /** 병력 유지(분마다 일꾼 뺀 인구 평균) — 같은 편 동료 대비 배수(2026-10-28). */
  arm?: number | null;
  /** 승패 보정 몫(인분 − EAPM 인분) · 옛 조합 예상 승률(늘 null). */
  ops?: number | null;
  /** 승패 보정 배수(인분 = EAPM 인분 × adj · 티어 팝업의 근거값 · 2026-10-28). */
  adj?: number | null;
  expWin?: number | null;
  /** 그 기간 평균 EAPM(인분의 바탕). */
  eapm?: number | null;
  /** 몇 인분(티어의 잣대 · 편의 힘은 인분의 합) · EAPM 만으로 본 인분(EAPM ÷ 120). */
  inbun?: number | null;
  statInbun?: number | null;
  /** = inbun(정렬이 쓴다). */
  stdInbun?: number | null;
  /** 보정 교환비(그 기간 · 표의 교환비 칸 · 2026-10-28) — 종족 몫 · 상대 세기 몫을 뺀 교환비(1 = 보통 · 맵 탭과 상관없이 전체 맵 판). */
  ex?: number | null;
  /** 주종족(2026-11-04) — 이 티어를 낸 종족들(그 기간 판 30% 이상). */
  mains?: string[] | null;
  /** ★ 경기 수준 배수(sg-api quality.py · 2026-11-16 · 그 기간 모두 같다 · inbun 은 이미 곱한 값) · levelPct = 판들의 초반 운영 ½ + EAPM ½ 이 2026년 7월보다 몇 % 좋은가. 잰 판이 없으면 null. */
  level?: number | null;
  levelPct?: number | null;
  /** 셈 과정 표(2026-11-06 저녁 · sg-api tier calc) — EAPM · 전투 · 생산 · 승패 · 인분 줄 · 인분 = 배수(mult)의 곱. 2026-11-12 부터 WPA · 승패 · 인분 줄. */
  calc?: TierCalcRow[] | null;
  /** ★ 판당 WPA(승리 확률 %p · sg-api wpa.py · 2026-11-12) — 보정 전 원점수(통계 표의 WPA 칸 · 티어 칸이 없는 조회는 이 값 그대로). */
  wpa?: number | null;
  /** ★ 판당 WPA 의 몫 [공격 · 생존 · 합류 · 정찰](점 = %p · 합 = wpa · sg-api 2026-11-13 · 생존에 몰매 때 당한 제 몫 포함 · 장악은 걷음 — 옛 응답은 [… · 장악 · 정찰] 다섯) — WPA 팝업. */
  wpaParts?: number[] | null;
  /** ★ WPA 몫의 인분 [방어 · 공격 · 합류 · 정찰](1 = 그 조회 판 평균 · sg-api 2026-11-13 · 합류 = 옛 헬프 · 장악은 걷음 — 옛 응답은 [… · 장악 · 정찰] 다섯) — WPA 팝업. */
  wpaInbun?: number[] | null;
  /** ★ 위아래 표로 더한 인분(2026-11-16 · sg-api tier.VOTE_STEP · 11월 유형 전체 · 맵 전체만) — inbun · stdInbun · tier 는 이미 더한 값. */
  vote?: number | null;
}

export interface TierCalcRow { name: string; score: string; adj: string; mult: number }

export interface ClanBreakdownEntry {
  label: string;
  plays: number;
  ratio: number;
}

export interface ClanCompEntry {
  format: string;
  label: string;
  plays: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
}

/** 종족 구성 맞대결 전적(서버 ClanCompVsEntry · 2026-10-24) — 판 꼴(format)에서 구성 a 가 b 를 만난 판·a 승·b 승·무. a ≤ b 로 한 번만(거꾸로 만난 판은 뒤집어 읽는다). */
export interface ClanCompVsEntry {
  format: string;
  a: string;
  b: string;
  plays: number;
  aWins: number;
  bWins: number;
  draws: number;
}

/** 팀 구성하기의 인분(sg-api TeamBuildTier · 2026-12-25) — month = 그 값이 나온 달("YYYY-MM") · "all" 전체 기간. */
export interface TeamBuildTier { inbun: number; tier: number | null; plays: number; month: string }
export interface TeamBuildEntry {
  memberId: string;
  /** 가장 많이 한 종족 · 그다음 종족. */
  race: BaseRace | null;
  alt: { race: BaseRace; plays: number; winRate: number } | null;
  /** 종합 인분 · 종족별 인분. */
  pick: TeamBuildTier | null;
  byRace: Partial<Record<string, TeamBuildTier>>;
}

/** 요약 문장의 토막(sg-api summary.py · 2026-12-24) — tone: up 좋음 · dn 나쁨 · strong 굵게. */
export interface SummaryPart { text: string; tone?: "up" | "dn" | "strong" | null }

export interface GameResultStatsResponse {
  members: MemberStatsEntry[];
  clan: MemberStatsEntry;
  clanMaps: ClanBreakdownEntry[];
  clanFormats: ClanBreakdownEntry[];
  clanComps?: ClanCompEntry[];
  clanCompVs?: ClanCompVsEntry[];
  /** 이 조회의 경기 수(2026-12-23) — 옛 서버의 응답엔 없다. */
  clanGames?: number | null;
  /** 달별 변화("YYYY-MM" → 사람 줄들) — trendMonths 를 줬을 때만(2026-10-24 · 통계 변화 그래프). */
  trend?: Record<string, MemberStatsEntry[]> | null;
  /** 달별 평균 줄 · 달별 경기 수(2026-10-25 · 평균 행의 변화 그래프) — trend 와 같은 열쇠. */
  trendClan?: Record<string, MemberStatsEntry> | null;
  trendGames?: Record<string, number> | null;
  /** 그 달 요약 문장들(통계 맨 위 요약존) — 한 달 조회에 trendMonths 를 줬을 때만. */
  summary?: SummaryPart[][] | null;
}

/* 옛 "activity"(활동) 화면은 게임 · 게시판 두 화면이 됐다(2026-10-26, 요청: "활동 화면 제거 · 게임 게시판 두개의 메뉴로"). */
export type ScreenKey = "games" | "board" | "ladder" | "clan" | "members" | "leagues" | "minimaps" | "control"
  | "catalog" | "explore" | "placement" | "practice" | "gameManage";

export interface ExtShareList {
  id: number;
  name: string;
  gameCount: number;
  locked: boolean;
  password?: string;
  sortOrder?: number;
}

export interface ExtShareAddResult {
  added: number;
  already: number;
  skipped: number;
}

export type AppVersion = string;

export interface AppVersionStatus {
  activeVersion: AppVersion;
  noticeEnabled: boolean;
}

export interface AppVersionInfo {
  number: AppVersion;
  notes: string;
}

export type LeagueMode = "team" | "individual";
export type LeagueStatus = "setup" | "active" | "completed";
export type LeagueMatchSide = "a" | "b";

export type LeaguePoolKind = "member" | "guest" | "computer";

export interface LeagueRosterMember {
  poolId: number;
  kind: LeaguePoolKind;
  memberId: string;
  nickname: string;
  battletag: string;
  avatar: string | null;
  rosterImage: string | null;
  position: number;
}

export interface LeaguePoolMember {
  id: number;
  kind: LeaguePoolKind;
  memberId: string;
  nickname: string;
  battletag: string;
  avatar: string | null;
  rosterImage: string | null;
}

export interface LeagueTeam {
  id: number;
  label: string;
  /** 팀 이름(외부 팀 · 2026-12-17) — 비면 'A팀' 꼴(utils/leagueTeam). */
  name?: string;
  size: number;
  roster: LeagueRosterMember[];
}

export interface LeagueMatchTeamRef {
  id: number;
  label: string;
  name?: string;
}

/** 경기 한 판의 세트 — 그 세트로 친 게임 결과(고른 것이 있으면)와 이긴 쪽("draw" 무승부 · 2026-10-19) · 손으로 적은 글(게임을 안 이은 세트). */
export interface LeagueMatchSet {
  gameResultId: number | null;
  winner: LeagueMatchSide | "draw" | null;
  memo: string;
}

/* ★ 배치고사(2026-10-23) — 회차(1차 · 2차 …)마다 참가자 명단과 대진 세트가 따로다. 세트 꼴은 리그 세트와 같다(a = 대진의 앞사람). */
export interface PlacementPlayer {
  memberId: string;
  nickname: string;
  /** 세트 승패로 맞춘 점수(1500 기준 · 브래들리-테리). */
  rating: number;
  /** 1 ~ 4 · 세트를 placedMin 만큼 못 친 사람은 null(미배치). */
  tier: number | null;
  won: number;
  lost: number;
  drawn: number;
  /** 한 세트라도 친 상대 수. */
  met: number;
}
export interface PlacementPair {
  /** 회원 pk 작은 쪽 — 세트의 a. */
  a: string;
  b: string;
  sets: LeagueMatchSet[];
}
export interface PlacementRound {
  id: number;
  name: string;
  createdAt: string;
  /** 점수 높은 차례. */
  players: PlacementPlayer[];
  pairs: PlacementPair[];
  placedMin: number;
  tierCount: number;
}
export interface PlacementRoundBrief {
  id: number;
  name: string;
  createdAt: string;
  players: number;
}

export interface LeagueMatch {
  id: number;
  round: number;
  slotInRound: number;
  teamA: LeagueMatchTeamRef | null;
  teamB: LeagueMatchTeamRef | null;
  isDead: boolean;
  scheduledAt: string | null;
  setsWonA: number | null;
  setsWonB: number | null;
  winnerTeamId: number | null;
  note: string;
  sets: LeagueMatchSet[];
}

export interface League {
  id: number;
  name: string;
  mode: LeagueMode;
  status: LeagueStatus;
  drawSize: number | null;
  plannedTeams: number | null;
  bracketLocked: boolean;
  pool: LeaguePoolMember[];
  teams: LeagueTeam[];
  matches: LeagueMatch[];
  createdAt: string;
}

export interface LeagueListItem {
  id: number;
  name: string;
  mode: LeagueMode;
  status: LeagueStatus;
  teamCount: number;
}

export interface LeagueCreatePayload {
  name: string;
  mode: LeagueMode;
}

export interface LeagueUpdatePayload {
  name?: string;
}

export interface LeagueTeamCompositionEntry {
  id: number | null;
  size?: number;
  roster: (number | null)[];
  /** 팀 이름(2026-12-17) — 빈 글이면 지운다. */
  name?: string;
}

export interface MapCanon {
  id: number;
  name: string;
  matches?: number;
}

export interface MapCatalogEntry {
  hash: string;
  name: string | null;
  width: number;
  height: number;
  matches: number;
  sharedMatches?: number;
  orphan?: boolean;
  canonId: number | null;
  hasTerrain?: boolean;
}

export interface MapCatalog {
  maps: MapCatalogEntry[];
  canons: MapCanon[];
}

export interface LeagueMatchMember {
  memberId: string;
  nickname: string;
}

export interface LeagueMatchTeam {
  label: string;
  name?: string;
  members: LeagueMatchMember[];
}

export interface LeagueMatchEntry {
  id: number;
  leagueId: number;
  leagueName: string;
  roundName: string;
  teamA: LeagueMatchTeam | null;
  teamB: LeagueMatchTeam | null;
  scheduledAt: string | null;
  setsWonA: number | null;
  setsWonB: number | null;
  winnerSide: "a" | "b" | null;
  postedAt: string;
  updatedAt: string;
}

export interface SchedulePhoto {
  id: string;
  url: string;
  name: string;
  size: number;
  /** 긴 변 240 썸네일(사진 · 동영상 첫 장면 · 2026-10-19) — 작은 사진·옛 서버·풀 수 없는 동영상은 없다(원본으로 내려간다). */
  thumbUrl?: string | null;
  file?: File;
}

export interface ScheduleBlock {
  id: string;
  kind: "text" | "list" | "photo" | "photos" | "slides" | "file";
  text: string;
  title: string;
  items: string[];
  url: string;
  name: string;
  size: number;
  photos: SchedulePhoto[];
  collapsed?: boolean;
  indent?: number;
  levels?: number[];
  /** 화면만 쓰는 표식 — 아직 비어 있는 새 제목 요소(저장하지 않는다 · 제목 글자가 생기면 title 로 안다). */
  heading?: boolean;
}

/** 사진을 담는 요소 — 사진 목록(photos · 격자)과 사진 슬라이드(slides · 큰 액자)(2026-10-22, 요청: "요소를 사진 목록과 사진 슬라이드로 나눔"). */
export const isPhotoSet = (b: { kind: ScheduleBlock["kind"] }): b is { kind: "photos" | "slides" } => b.kind === "photos" || b.kind === "slides";

export type ScheduleBlockWrite = (
  | { kind: "text"; id?: string; title: string; text: string }
  | { kind: "list"; id?: string; title: string; items: string[]; levels: number[] }
  | { kind: "photos" | "slides"; id?: string; title: string; photos: ({ id: string } | { file: { name: string; data: string } })[] }
  | { kind: "photo" | "file"; id: string }
  | { kind: "photo" | "file"; file: { name: string; data: string } }
) & { collapsed?: boolean; indent?: number };

/** 게시판 꼭지 — 잡담 · 질문 · 공략(2026-10-26, 요청: "꼭지(분류) 고를수있음 잡담 질문 공략") · 일정(같은 날 "일정도 하나의 글로").
 *  공지는 꼭지가 아니라 따로 붙는 속성(notice). */
export type PostCategory = "chat" | "question" | "guide" | "schedule";

/** 자유게시판 글 — 본문은 일정과 같은 블록 문서(ScheduleBlock). */
export interface Post {
  id: number;
  title: string;
  /** 안 골랐으면 null(요청: "카테고리 픽은 필수 아닌 선택으로"). */
  category: PostCategory | null;
  notice: boolean;
  /** 보는 사람이 쓴 글인가(고치기·지우기). */
  mine?: boolean;
  /** 꼭지 '일정' 글의 일시(YYYY-MM-DD · HH:MM) — 그 밖의 글은 null. */
  scheduledDate: string | null;
  scheduledTime: string | null;
  blocks: ScheduleBlock[];
  createdBy: { id: string; nickname: string; avatar: string | null };
  createdAt: string;
  updatedAt: string;
}

export interface PostWrite {
  title: string;
  category: PostCategory | null;
  /** 운영자만 먹는다(서버가 다른 사람의 값은 무시). */
  notice?: boolean;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  blocks?: ScheduleBlockWrite[];
}

export interface FeedNotice {
  id: number;
  kind: string;
  payload: {
    reason?: RankingShift["reason"];
    matchIds?: number[];
    sections?: RankingShiftSection[];
  };
  createdAt: string;
}

export interface FeedEntry {
  key: string;
  kind: "gameResultPost" | "leagueMatch" | "notice" | "post";
  gameResults: GameResult[];
  leagueMatch?: LeagueMatchEntry | null;
  post?: Post | null;
  notice?: FeedNotice | null;
  comments: ItemComment[];
}

export interface FeedPage {
  total: number;
  totalActivities: number;
  items: FeedEntry[];
  nextCursor: string | null;
}

/* ── 설문(sg-api /polls · 공통 양식 polls/defs — 2026-11-16 제어판 '설문 결과') ── */
/** 답이 든 설문 한 줄(운영자). */
export interface PollSummary {
  key: string;
  total: number;
  firstAt: string;
  lastAt: string;
}
/** 설문 결과(운영자) — counts[i] = i+1 번을 고른 사람 수 · 답은 최근 차례. */
export interface PollResult {
  counts: number[];
  total: number;
  answers: { nickname: string; choice: number; comment: string; createdAt: string }[];
}
