/* 이 요소에 포커스가 가면 화면 키보드가 뜨나(2026-12-21, 지적: "회원 상세 열고 체크박스 클릭 시 탭바가 사라져") —
   옛: input 이면 다 '입력 중'으로 쳐서 체크박스 · 라디오 · 단추 꼴 input 을 눌러도 탭바 · 떠 있는 단추가 숨었다. 키보드가 안 뜨는 꼴은 뺀다. */
const NO_KEYBOARD = new Set(["checkbox", "radio", "button", "submit", "reset", "range", "color", "file", "image", "hidden"]);

export function opensKeyboard(el: Element | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el instanceof HTMLInputElement) return !NO_KEYBOARD.has(el.type);
  const tag = el.tagName;
  return tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}
