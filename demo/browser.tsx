import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { FolderKanban, RotateCcw } from "lucide-react";
import { example } from "../src/app/api/openproject/example";

// The portable page has no server. Keep even the sample edits in this tab only.
const values = new Map<string, string>();
export const previewStorage = {
  removeItem: (key: string) => { values.delete(key); },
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
  return <div className={className}>{children}</div>;
}
type Language = "ko" | "en";
const LanguageContext = createContext<{locale:Language;setLocale:(value:Language)=>void}>({
  locale:"ko", setLocale:()=>{},
});
export function PreviewLanguage({children}:{children:ReactNode}) {
  const [locale,choose]=useState<Language>(() => {
    const requested = new URLSearchParams(window.location.search).get("lang");
    if (requested === "ko" || requested === "en") return requested;
    return /^ko(-|$)/i.test(navigator.language) ? "ko" : "en";
  });
  useEffect(()=>{
    document.documentElement.lang=locale;
    document.title = locale === "en" ? "Folio · Project demo" : "Folio · 프로젝트 체험판";
  },[locale]);
  return <LanguageContext.Provider value={{locale,setLocale:choose}}>{children}</LanguageContext.Provider>;
}
export function useI18n() { return useContext(LanguageContext); }
export function ThemeToggle() {
  const en=useI18n().locale==="en";
  const label=en ? "Reset demo" : "예시 초기화";
  return (
    <button
      type="button"
      className="resetSample"
      title={label}
      aria-label={label}
      onClick={() => {
        if (confirm(en ? "Discard all changes in this tab and reset the demo?" : "이 탭에서 바꾼 내용을 모두 지우고 예시로 돌아갈까요?"))
          location.reload();
      }}
    >
      <RotateCcw size={16} />
    </button>
  );
}
