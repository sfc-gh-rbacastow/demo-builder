"use client"
import { useState } from "react"
import { BarChart3, MessageCircle, X } from "lucide-react"
import { DashboardTab } from "@/components/tabs/dashboard"
import { ChatSidebar } from "@/components/chat-sidebar"

export const dynamic = "force-dynamic"

const TABS = [
  { id: "dashboard", label: "Dashboard", icon: BarChart3 },
  // Add more tabs here: { id: "forecast", label: "Forecast", icon: TrendingUp },
] as const

type TabId = (typeof TABS)[number]["id"]

export default function Home() {
  const [activeTab, setActiveTab] = useState<TabId>("dashboard")
  const [chatOpen, setChatOpen] = useState(false)

  return (
    <div className="flex h-[calc(100vh-56px)]">
      <main className="flex-1 flex flex-col overflow-hidden">
        <nav className="flex border-b border-border bg-card px-4 gap-1 shrink-0">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.id
                  ? "border-[var(--brand-primary)] text-[var(--brand-primary)]"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
              }`}
            >
              <tab.icon size={16} />
              {tab.label}
            </button>
          ))}
        </nav>
        <div className="flex-1 overflow-auto p-6 bg-[var(--background)]">
          {activeTab === "dashboard" && <DashboardTab />}
        </div>
      </main>

      <button
        onClick={() => setChatOpen(!chatOpen)}
        className="fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full shadow-lg flex items-center justify-center transition-all hover:scale-105"
        style={{ backgroundColor: "var(--brand-primary)", color: "white" }}
      >
        {chatOpen ? <X size={22} /> : <MessageCircle size={22} />}
      </button>

      <ChatSidebar open={chatOpen} onClose={() => setChatOpen(false)} />
    </div>
  )
}
