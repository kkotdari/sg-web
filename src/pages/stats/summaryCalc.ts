import { combinedTier, type TrendEntry } from "./StatTrend";
import type { ClanBreakdownEntry, MemberStatsEntry } from "../../types";

/* ★ 통계 맨 위 요약존의 셈(2026-12-24, 요청: "통계 맨 위에 요약존을 만들어줘 · AI처럼 현재달의 상태를 요약 · 특별히 실력상승이나 하강, APM이 많이 올랐다거나 변화 감지 ·
   승률이 엄청 높거나 낮은 거 · 대체로 어떤 경기와 맵을 하고 있는지") — 외부 AI 를 부르지 않는다. 통계 응답 하나(사람 줄 · 달별 변화 · 맵 · 편성)에서 아래 문턱을 넘은 것만 고른다.
   늘 클랜 전체의 이야기다 — 유저 검색 칩과 무관(표의 클랜 전체 줄과 같은 규칙).
   되물림(같은 날, 요청: "너무 길어 1/4정도로 분량을 줄여줘"): 항목마다 문장 네 줄(방향마다 두 명 · 앞 달 값 → 이 달 값 · 티어 이동 · 하루 평균 · 최다 게임 · "크게 달라진 사람이 없어요")
   → 항목마다 가장 눈에 띄는 한 사람 · 달라진 만큼만 · 특별한 것이 없는 항목은 뺀다. 그때 한 번 숫자만 나열했다가("실력 A +0.25인분 B −0.26인분") 짧은 문장으로 되돌렸다
   (요청: "아니 내용을 줄이고 문장으로 표현은 해야지"). */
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

/** 한 문장 — "{key}은 {name}님이 {text}." */
export interface SumNote { key: "실력" | "APM" | "승률"; name: string; dir: "up" | "dn"; text: string }
export interface StatSummaryData {
  games: number;
  /** 가장 많이 한 유형 · 맵(없으면 null). */
  format: string | null;
  map: string | null;
  /** 눈에 띄는 것이 있는 항목만. */
  notes: SumNote[];
}

type Cand = { name: string; by: number; text: string };

/** 가장 크게 달라진(벗어난) 한 사람(같으면 이름 차례). */
function pick(key: SumNote["key"], list: Cand[]): SumNote[] {
  const top = [...list].sort((a, b) => Math.abs(b.by) - Math.abs(a.by) || a.name.localeCompare(b.name))[0];
  return top ? [{ key, name: top.name, dir: top.by > 0 ? "up" : "dn", text: top.text }] : [];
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
    if (s.winRate >= SUM_RATE_HI || s.winRate <= SUM_RATE_LO) rate.push({ name, by: s.winRate - 50, text: `${Math.round(s.winRate)}%로 ${s.winRate > 50 ? "높아요" : "낮아요"}` });
    const before = src.prev?.[id];
    if (!before || before.overall.plays < SUM_MIN_GAMES) continue;
    const p = before.overall;
    if (s.avgApm && p.avgApm) {
      const d = s.avgApm - p.avgApm;
      if (Math.abs(d) / p.avgApm >= SUM_APM) apm.push({ name, by: d, text: `${Math.abs(Math.round(d))} ${d > 0 ? "늘었어요" : "줄었어요"}` });
    }
    if (src.solo) {
      const d = s.winRate - p.winRate;
      if (Math.abs(d) >= SUM_RATE_DIFF) skill.push({ name, by: d, text: `승률 ${Math.abs(Math.round(d))}%p ${d > 0 ? "올랐어요" : "내렸어요"}` });
      continue;
    }
    const v1 = inbunOf(e); const v0 = inbunOf(before);
    if (v1 === null || v0 === null) continue;
    const d = v1 - v0;
    if (Math.abs(d) >= SUM_INBUN - 1e-9) skill.push({ name, by: d, text: `${Math.abs(d).toFixed(2)}인분 ${d > 0 ? "올랐어요" : "내렸어요"}` });
  }
  return {
    games: src.games, format: src.formats[0]?.label ?? null, map: src.maps[0]?.label ?? null,
    notes: [...pick("실력", skill), ...pick("APM", apm), ...pick("승률", rate)],
  };
}
