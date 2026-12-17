/* 리그 팀 이름(2026-12-17, 요청: "리그에 외부 친선경기도 · 상대팀은 이름을 인풋으로 · 대진표도 그대로 하되 외부인 추가 가능") —
   팀에 이름을 달면 그 이름 · 비면 옛 꼴('A팀' · 짧게는 'A'). */
type Named = { label: string; name?: string };

/** 'A팀' 또는 팀 이름 */
export const teamTitle = (t: Named): string => t.name?.trim() || `${t.label}팀`;
/** 'A' 또는 팀 이름 — 대진 칸 머리 · 고르기 짧은 글 */
export const teamTag = (t: Named): string => t.name?.trim() || t.label;
