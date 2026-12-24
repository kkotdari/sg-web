import { combinedTier, type TrendEntry } from "./StatTrend";
import type { ClanBreakdownEntry, MemberStatsEntry } from "../../types";

/* ★ 통계 맨 위 요약존의 셈(2026-12-24, 요청: "통계 맨 위에 요약존을 만들어줘 · AI처럼 현재달의 상태를 요약 · 특별히 실력상승이나 하강, APM이 많이 올랐다거나 변화 감지 ·
   승률이 엄청 높거나 낮은 거 · 대체로 어떤 경기와 맵을 하고 있는지") — 외부 AI 를 부르지 않는다. 통계 응답 하나(사람 줄 · 달별 변화 · 맵 · 편성)에서 아래 문턱을 넘은 것만 고른다.
   늘 클랜 전체의 이야기다 — 유저 검색 칩과 무관(표의 클랜 전체 줄과 같은 규칙).
   되물림(같은 날, 요청: "너무 길어 1/4정도로 분량을 줄여줘"): 항목마다 문장 네 줄(방향마다 두 명 · 앞 달 값 → 이 달 값 · 티어 이동 · 하루 평균 · 최다 게임 · "크게 달라진 사람이 없어요")
   → 방향마다 한 명 · 달라진 만큼만 · 특별한 것이 없는 항목은 뺀다. */
/** 이 판 수를 채운 사람만 이름을 든다(티어 문턱과 같은 10판 · 앞 달과 견줄 땐 두 달 다). */
export const SUM_MIN_GAMES = 10;
/** 실력 변화 — 인분이 이만큼 넘게 달라짐(티어 보정이 앞 달을 섞어 달마다 천천히 움직이므로 0.1 이면 큰 변화다). */
export const SUM_INBUN = 0.1;
/** '일대일만'은 티어가 없어 승률로 본다 — 앞 달보다 이만큼(%p). */
export const SUM_RATE_DIFF = 15;
/** APM 변화 — 앞 달보다 이 비율. */
export const SUM_APM = 0.1;
/** 유난히 높은 · 낮은 승률(%). */
export const SUM_RATE_HI = 65;
export const SUM_RATE_LO = 35;

export interface SumPerson { id: string; name: string; dir: "up" | "dn"; note: string }
export interface StatSummaryData {
  games: number;
  /** 가장 많이 한 유형 · 맵(없으면 null). */
  format: string | null;
  map: string | null;
  /** 눈에 띄는 것이 있는 항목만. */
  notes: { key: "실력" | "APM" | "승률"; people: SumPerson[] }[];
}

type Cand = SumPerson & { by: number };
const signed = (v: number, text: string): string => `${v > 0 ? "+" : "−"}${text}`;
const cand = (id: string, name: string, by: number, note: string): Cand => ({ id, name, dir: by > 0 ? "up" : "dn", note, by });

/** 가장 크게 오른 한 사람 · 가장 크게 내린 한 사람(같으면 이름 차례). */
function pick(list: Cand[]): SumPerson[] {
  return (["up", "dn"] as const).flatMap((dir) => {
    const top = list.filter((p) => p.dir === dir).sort((a, b) => Math.abs(b.by) - Math.abs(a.by) || a.name.localeCompare(b.name))[0];
    return top ? [{ id: top.id, name: top.name, dir, note: top.note }] : [];
  });
}

/** 표 칸과 같은 인분 — 티어가 안 선 사람은 표도 인분을 안 보이므로 null. */
function inbunOf(e: MemberStatsEntry): number | null {
  const t = e.tier ?? combinedTier(e.tierByRace);
  const v = t?.stdInbun ?? t?.inbun;
  return typeof t?.tier === "number" && typeof v === "number" ? v : null;
}

export function statSummary(src: {
  solo: boolean;
  stats: Record<string, MemberStatsEntry>;
  prev: Record<string, TrendEntry> | undefined;
  games: number;
  formats: ClanBreakdownEntry[];
  maps: ClanBreakdownEntry[];
  nameOf: (id: string) => string | undefined;
}): StatSummaryData {
  const skill: Cand[] = []; const apm: Cand[] = []; const rate: Cand[] = [];
  for (const [id, e] of Object.entries(src.stats)) {
    const name = src.nameOf(id);
    const s = e.overall;
    if (!name || s.plays < SUM_MIN_GAMES) continue;
    if (s.winRate >= SUM_RATE_HI || s.winRate <= SUM_RATE_LO) rate.push(cand(id, name, s.winRate - 50, `${Math.round(s.winRate)}%`));
    const before = src.prev?.[id];
    if (!before || before.overall.plays < SUM_MIN_GAMES) continue;
    const p = before.overall;
    if (s.avgApm && p.avgApm) {
      const d = s.avgApm - p.avgApm;
      if (Math.abs(d) / p.avgApm >= SUM_APM) apm.push(cand(id, name, d, signed(d, String(Math.abs(Math.round(d))))));
    }
    if (src.solo) {
      const d = s.winRate - p.winRate;
      if (Math.abs(d) >= SUM_RATE_DIFF) skill.push(cand(id, name, d, `승률 ${signed(d, String(Math.abs(Math.round(d))))}%p`));
      continue;
    }
    const v1 = inbunOf(e); const v0 = inbunOf(before);
    if (v1 === null || v0 === null) continue;
    const d = v1 - v0;
    if (Math.abs(d) >= SUM_INBUN - 1e-9) skill.push(cand(id, name, d, `${signed(d, Math.abs(d).toFixed(2))}인분`));
  }
  const notes: StatSummaryData["notes"] = [{ key: "실력" as const, people: pick(skill) }, { key: "APM" as const, people: pick(apm) }, { key: "승률" as const, people: pick(rate) }];
  return { games: src.games, format: src.formats[0]?.label ?? null, map: src.maps[0]?.label ?? null, notes: notes.filter((n) => n.people.length > 0) };
}
