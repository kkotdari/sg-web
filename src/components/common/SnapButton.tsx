import { useState } from "react";
import { Camera } from "lucide-react";
import { cx } from "../../utils/format";
import { copySnap, type SnapPart } from "../../utils/snapImage";
import { showToast } from "./Toast";

/** 그림 복사 단추(2026-11-30 · utils/snapImage) — 누르면 parts()(요소 · 조건 글줄)를 한 장 그림으로 클립보드에 · 안 되면 PNG 저장. 단추 자신은 그림에 안 든다(data-snap-skip). */
export default function SnapButton({ parts, fileName, className, label = "그림 복사" }: {
  parts: () => SnapPart[];
  fileName: string;
  className?: string;
  label?: string;
}) {
  const [busy, setBusy] = useState(false);
  const run = (): void => {
    if (busy) return;
    setBusy(true);
    showToast("그림 만드는 중…", { ms: 1200, faint: true });   // 큰 표는 몇 초 걸린다(2026-12-01) — 눌렸다는 표시
    copySnap(parts, fileName)
      .then((how) => showToast(how === "copied" ? "그림을 복사했어요 — 붙여넣기 하세요." : "그림 파일로 저장했어요."))
      .catch((e) => showToast(e instanceof Error ? e.message : "그림을 만들지 못했어요.", { kind: "warn" }))
      .finally(() => setBusy(false));
  };
  return (
    <button type="button" className={cx("scr-icon-btn scr-snap-btn", className)} onClick={run} disabled={busy}
      aria-label={label} title={`${label}(표를 그림으로 클립보드에 · 안 되면 파일 저장)`} data-snap-skip="">
      <Camera size={15} aria-hidden />
    </button>
  );
}
