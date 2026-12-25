import { useEffect, useRef, useState } from "react";
import DayRangePicker, { FIRST_DAY } from "./DayRangePicker";
import { cx } from "../../utils/format";
import { todayStr } from "../../utils/date";

/* ★ 시작일 · 종료일 입력칸 + 달력 아이콘 한 벌(2026-12-25, 요청: "기간선택 모듈 아이콘과 쌍으로 연동되는 인풋칸 시작일 종료일 컴포넌트도 만들고 게임관리에 추가") —
   칸에 여덟 숫자가 차면(20260701 · 2026.07.01 아무 꼴) 바로 값이 되고, 달력(DayRangePicker iconOnly)에서 고르면 두 칸이 채워진다. 값은 밖이 하나로 쥔다(from · to).
   비운 칸은 그쪽 끝이 없다(시작만 = 그날부터 · 둘 다 빈 칸 = 전체). 없는 날 · 덜 쓴 날은 칸을 떠날 때 앞 값으로 돌아간다. 오늘 뒤는 오늘로.
   시작이 끝보다 늦어지면 다른 칸을 같은 날로 당긴다(두 칸을 맞바꾸면 방금 쓴 칸이 바뀌어 헷갈린다).
   input type=date 를 안 쓴다 — 크롬이 달만 넘겨도 값을 보내고 제 달력을 따로 띄운다(DayRangePicker 머리 옛 ★). */

interface DayRangeFieldProps {
  /** "YYYY-MM-DD" · 빈 글자면 그쪽 끝 없음. */
  from: string;
  to: string;
  onChange: (from: string, to: string) => void;
  className?: string;
}

const dot = (s: string): string => s.replace(/-/g, ".");
/** 쓰는 동안의 꼴 — 숫자만 추려 2026.07.01 로 끊는다. */
const shape = (s: string): string => {
  const d = s.replace(/\D/g, "").slice(0, 8);
  return [d.slice(0, 4), d.slice(4, 6), d.slice(6, 8)].filter(Boolean).join(".");
};
/** 여덟 숫자 → "YYYY-MM-DD" · 없는 날이면 null. */
const parse = (s: string): string | null => {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(s.replace(/\D/g, ""));
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number(m[1]) >= 2000 && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? `${m[1]}-${m[2]}-${m[3]}` : null;
};

function DayInput({ value, label, onCommit }: { value: string; label: string; onCommit: (v: string) => void }) {
  const [text, setText] = useState(dot(value));
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { setText(dot(value)); }, [value]);
  const type = (raw: string): void => {
    const next = shape(raw);
    setText(next);
    if (next === "") { if (value) onCommit(""); return; }
    const v = parse(next);
    if (!v) return;
    const day = v > todayStr() ? todayStr() : v;
    if (day !== value) onCommit(day);
    if (day !== v) setText(dot(day));
  };
  return (
    <input
      ref={ref} type="text" inputMode="numeric" autoComplete="off" maxLength={10}
      className="scr-input scr-input-sm scr-drf-input" placeholder={label} aria-label={label} value={text}
      onChange={(e) => type(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={() => setText(dot(value))}
      onKeyDown={(e) => { if (e.key === "Enter") ref.current?.blur(); }}
    />
  );
}

export default function DayRangeField({ from, to, onChange, className }: DayRangeFieldProps) {
  const today = todayStr();
  return (
    <div className={cx("scr-drf", className)}>
      <DayInput value={from} label="시작일" onCommit={(v) => onChange(v, v && to && v > to ? v : to)} />
      <span aria-hidden>~</span>
      <DayInput value={to} label="종료일" onCommit={(v) => onChange(v && from && v < from ? v : from, v)} />
      <DayRangePicker
        iconOnly from={from || (to && to < FIRST_DAY ? to : FIRST_DAY)} to={to || today} max={today} all={!from && !to}
        onChange={onChange} onAll={() => onChange("", "")}
      />
    </div>
  );
}
