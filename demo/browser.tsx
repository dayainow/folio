import type { ReactNode } from "react";
import { FolderKanban, RotateCcw } from "lucide-react";
import { example } from "../src/app/api/openproject/example";

// The portable page has no server. Keep even the sample edits in this tab only.
const values = new Map<string, string>();
export const previewStorage = {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => values.set(key, value),
};
export async function csrfFetch() {
  return Response.json(example());
}
export function SpriteIcon() {
  return <FolderKanban size={19} />;
}
export default function Brand({
  children,
  className,
}: {
  children: ReactNode;
  className: string;
}) {
  return <span className={className}>{children}</span>;
}
export function ThemeToggle() {
  return (
    <button
      type="button"
      className="resetSample"
      title="예시 초기화"
      aria-label="예시 초기화"
      onClick={() => {
        if (confirm("이 탭에서 바꾼 내용을 모두 지우고 예시로 돌아갈까요?"))
          location.reload();
      }}
    >
      <RotateCcw size={16} />
    </button>
  );
}
