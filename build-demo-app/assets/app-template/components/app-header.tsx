import { APP_TITLE, LOGO_SRC, APP_SUBTITLE } from "@/lib/constants"
import { ThemeToggle } from "@/components/theme-toggle"

export function AppHeader() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-border text-white" style={{ backgroundColor: "var(--brand-nav-bg)" }}>
      <div className="w-full px-4 h-14 flex items-center gap-3">
        <img
          src={LOGO_SRC}
          alt={APP_TITLE}
          className="h-9 shrink-0"
        />
        <div className="h-5 w-px bg-white/20" />
        <span className="text-xs font-medium text-white/60 tracking-wider uppercase">
          {APP_SUBTITLE}
        </span>
        <div className="ml-auto">
          <ThemeToggle />
        </div>
      </div>
    </header>
  )
}
