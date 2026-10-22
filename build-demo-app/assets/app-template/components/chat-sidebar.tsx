"use client"
import { useState, useRef, useEffect, useCallback } from "react"
import { Send, Sparkles, X, Plus, ChevronDown, ChevronRight, Table2, BarChart3, Maximize2, Minimize2, PanelLeftOpen, PanelLeftClose, Clock, Trash2, ArrowLeft } from "lucide-react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"

/* ── Types ─────────────────────────────────────────────────────── */

interface ResultSet {
  resultSetMetaData: {
    rowType: { name: string; type: string }[]
    numRows?: number
  }
  data: string[][]
}

interface ContentBlock {
  type: "text" | "thinking" | "status" | "table" | "chart" | "tool_status"
  text?: string
  status?: string
  message?: string
  toolName?: string
  toolType?: string
  resultSet?: ResultSet
  title?: string
  chartSpec?: string
}

interface Message {
  role: "user" | "assistant"
  content: string
  blocks?: ContentBlock[]
}

interface SavedChat {
  id: string
  title: string
  messages: Message[]
  createdAt: number
  updatedAt: number
}

/* ── localStorage helpers ──────────────────────────────────────── */

const STORAGE_KEY = "<CHAT_STORAGE_KEY>"

function loadChats(): SavedChat[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : []
  } catch { return [] }
}

function saveChats(chats: SavedChat[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(chats.slice(0, 50)))
  } catch { /* storage full */ }
}

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
}

function chatTitle(messages: Message[]): string {
  const first = messages.find(m => m.role === "user")
  if (!first) return "New chat"
  const text = first.content.slice(0, 60)
  return text.length < first.content.length ? text + "..." : text
}

function formatRelativeTime(ts: number): string {
  const diff = Date.now() - ts
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return "Just now"
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric" })
}

/* ── SSE Parser ────────────────────────────────────────────────── */

function parseSSEStream(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  onEvent: (eventType: string, data: string) => void,
  onDone: () => void,
) {
  const decoder = new TextDecoder()
  let buffer = ""
  let currentEvent = ""
  let currentData = ""

  function processLine(line: string) {
    if (line.startsWith("event: ")) {
      currentEvent = line.slice(7).trim()
    } else if (line.startsWith("data: ")) {
      currentData += (currentData ? "\n" : "") + line.slice(6)
    } else if (line === "") {
      if (currentEvent && currentData) {
        onEvent(currentEvent, currentData)
      }
      currentEvent = ""
      currentData = ""
    }
  }

  function pump() {
    reader.read().then(({ done, value }) => {
      if (done) {
        if (currentEvent && currentData) {
          onEvent(currentEvent, currentData)
        }
        onDone()
        return
      }
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split("\n")
      buffer = lines.pop() || ""
      for (const line of lines) {
        processLine(line)
      }
      pump()
    }).catch(() => onDone())
  }

  pump()
}

/* ── Expand Modal ──────────────────────────────────────────────── */

function ExpandModal({ children, title, onClose }: { children: React.ReactNode; title?: string; onClose: () => void }) {
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose() }
    document.addEventListener("keydown", handleEsc)
    return () => document.removeEventListener("keydown", handleEsc)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className="bg-card border border-border rounded-xl shadow-2xl w-[90vw] max-w-4xl max-h-[85vh] flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
          <span className="text-sm font-medium">{title || "Expanded View"}</span>
          <button onClick={onClose} className="p-1 rounded hover:bg-muted transition-colors">
            <Minimize2 size={16} className="text-muted-foreground" />
          </button>
        </div>
        <div className="flex-1 overflow-auto p-4">
          {children}
        </div>
      </div>
    </div>
  )
}

/* ── Sub-components ────────────────────────────────────────────── */

function ThinkingBlock({ text, collapsed, onToggle }: { text: string; collapsed: boolean; onToggle: () => void }) {
  return (
    <div className="my-1.5">
      <button onClick={onToggle} className="flex items-center gap-1.5 text-xs text-muted-foreground/70 hover:text-muted-foreground transition-colors">
        {collapsed ? <ChevronRight size={11} /> : <ChevronDown size={11} />}
        <span className="italic">Agent reasoning</span>
      </button>
      {!collapsed && (
        <div className="mt-1 pl-4 border-l-2 border-muted text-[11px] text-muted-foreground/60 italic leading-relaxed max-h-32 overflow-y-auto">
          {text}
        </div>
      )}
    </div>
  )
}

function AgentActivityDropdown({ steps, isStreaming }: { steps: string[]; isStreaming?: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const lastStep = steps[steps.length - 1] || "Working..."

  return (
    <div className="my-1.5">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1.5 text-xs text-muted-foreground/70 hover:text-muted-foreground transition-colors w-full"
      >
        {isStreaming && <div className="w-1.5 h-1.5 rounded-full bg-[var(--brand-primary)] animate-pulse shrink-0" />}
        {expanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
        <span className="truncate italic">{lastStep}</span>
        {steps.length > 1 && <span className="text-[10px] text-muted-foreground/40 ml-auto shrink-0">{steps.length} steps</span>}
      </button>
      {expanded && (
        <div className="mt-1 pl-5 space-y-0.5 max-h-28 overflow-y-auto">
          {steps.map((step, i) => (
            <div key={i} className="text-[11px] text-muted-foreground/50 flex items-center gap-1.5">
              <div className="w-1 h-1 rounded-full bg-muted-foreground/30 shrink-0" />
              <span className="truncate">{step}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function DataTable({ resultSet, title, compact }: { resultSet: ResultSet; title?: string; compact?: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const cols = resultSet.resultSetMetaData.rowType
  const rows = resultSet.data || []
  if (cols.length === 0) return null

  const maxRows = compact ? 50 : 200

  const tableContent = (fullWidth?: boolean) => (
    <div className={`rounded-lg border border-border overflow-hidden ${fullWidth ? "" : "my-2"}`}>
      {title && (
        <div className="px-3 py-1.5 bg-muted/50 border-b border-border flex items-center gap-1.5">
          <Table2 size={12} className="text-muted-foreground" />
          <span className="text-xs font-medium flex-1">{title}</span>
          {!fullWidth && (
            <button onClick={() => setExpanded(true)} className="p-0.5 rounded hover:bg-muted transition-colors" title="Expand table">
              <Maximize2 size={11} className="text-muted-foreground" />
            </button>
          )}
        </div>
      )}
      <div className={`overflow-x-auto ${fullWidth ? "max-h-[70vh]" : "max-h-52"}`}>
        <table className={`w-full ${fullWidth ? "text-sm" : "text-xs"}`}>
          <thead className="bg-muted/30 sticky top-0">
            <tr>
              {cols.map((c, i) => (
                <th key={i} className={`${fullWidth ? "px-3 py-2" : "px-2 py-1.5"} text-left font-medium text-muted-foreground whitespace-nowrap`}>
                  {c.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, maxRows).map((row, ri) => (
              <tr key={ri} className="border-t border-border/50 hover:bg-muted/20">
                {row.map((cell, ci) => (
                  <td key={ci} className={`${fullWidth ? "px-3 py-1.5" : "px-2 py-1"} whitespace-nowrap`}>{cell ?? ""}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > maxRows && (
        <div className="px-3 py-1 text-xs text-muted-foreground border-t border-border">
          Showing {maxRows} of {rows.length} rows
        </div>
      )}
    </div>
  )

  return (
    <>
      {tableContent()}
      {expanded && (
        <ExpandModal title={title || "Table"} onClose={() => setExpanded(false)}>
          {tableContent(true)}
        </ExpandModal>
      )}
    </>
  )
}

function ChartBlock({ chartSpec }: { chartSpec: string }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const expandedContainerRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    if (!containerRef.current || loaded) return
    let cancelled = false
    async function render() {
      try {
        const vegaEmbed = (await import("vega-embed")).default
        if (cancelled || !containerRef.current) return
        const spec = JSON.parse(chartSpec)
        spec.width = "container"
        spec.height = 200
        spec.background = "transparent"
        spec.config = {
          ...spec.config,
          axis: { labelColor: "#94a3b8", titleColor: "#94a3b8", gridColor: "#334155" },
          legend: { labelColor: "#94a3b8", titleColor: "#94a3b8" },
        }
        await vegaEmbed(containerRef.current, spec, { actions: false, renderer: "svg", theme: "dark" })
        if (!cancelled) setLoaded(true)
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Chart render failed")
      }
    }
    render()
    return () => { cancelled = true }
  }, [chartSpec, loaded])

  useEffect(() => {
    if (!expanded || !expandedContainerRef.current) return
    let cancelled = false
    async function render() {
      try {
        const vegaEmbed = (await import("vega-embed")).default
        if (cancelled || !expandedContainerRef.current) return
        const spec = JSON.parse(chartSpec)
        spec.width = "container"
        spec.height = 450
        spec.background = "transparent"
        spec.config = {
          ...spec.config,
          axis: { labelColor: "#94a3b8", titleColor: "#94a3b8", gridColor: "#334155", labelFontSize: 12, titleFontSize: 13 },
          legend: { labelColor: "#94a3b8", titleColor: "#94a3b8", labelFontSize: 12 },
        }
        await vegaEmbed(expandedContainerRef.current, spec, { actions: false, renderer: "svg", theme: "dark" })
      } catch { /* expanded render failed */ }
    }
    render()
    return () => { cancelled = true }
  }, [expanded, chartSpec])

  if (error) {
    return (
      <div className="my-2 p-3 rounded-lg border border-border bg-muted/30 text-xs text-muted-foreground flex items-center gap-2">
        <BarChart3 size={14} />
        <span>Chart could not be rendered: {error}</span>
      </div>
    )
  }

  return (
    <>
      <div className="my-2 rounded-lg border border-border overflow-hidden bg-card/50 p-2 relative group">
        <button
          onClick={() => setExpanded(true)}
          className="absolute top-2 right-2 p-1 rounded bg-card/80 border border-border opacity-0 group-hover:opacity-100 transition-opacity z-10"
          title="Expand chart"
        >
          <Maximize2 size={11} className="text-muted-foreground" />
        </button>
        <div ref={containerRef} className="w-full" />
      </div>
      {expanded && (
        <ExpandModal title="Chart" onClose={() => setExpanded(false)}>
          <div ref={expandedContainerRef} className="w-full" />
        </ExpandModal>
      )}
    </>
  )
}

function AssistantMessage({ blocks, isStreaming }: { blocks: ContentBlock[]; isStreaming?: boolean }) {
  const [thinkingCollapsed, setThinkingCollapsed] = useState(true)

  const activitySteps: string[] = []
  const renderBlocks: { block: ContentBlock; idx: number }[] = []

  blocks.forEach((block, idx) => {
    if (block.type === "status") {
      const labels: Record<string, string> = {
        planning: "Planning next steps",
        executing_tool: block.message || "Executing tool",
        reasoning_agent_stop: "Reviewing results",
        proceeding_to_answer: "Forming answer",
      }
      activitySteps.push(labels[block.status || ""] || block.message || block.status || "Working...")
    } else if (block.type === "tool_status") {
      activitySteps.push(block.message || `Using ${block.toolName || "tool"}`)
    } else {
      renderBlocks.push({ block, idx })
    }
  })

  return (
    <div className="space-y-0.5">
      {activitySteps.length > 0 && (
        <AgentActivityDropdown steps={activitySteps} isStreaming={isStreaming} />
      )}
      {renderBlocks.map(({ block, idx }) => {
        switch (block.type) {
          case "thinking":
            return block.text ? (
              <ThinkingBlock key={idx} text={block.text} collapsed={thinkingCollapsed} onToggle={() => setThinkingCollapsed(!thinkingCollapsed)} />
            ) : null
          case "table":
            return block.resultSet ? <DataTable key={idx} resultSet={block.resultSet} title={block.title} compact /> : null
          case "chart":
            return block.chartSpec ? <ChartBlock key={idx} chartSpec={block.chartSpec} /> : null
          case "text":
            return block.text ? (
              <div key={idx} className="prose prose-sm prose-invert max-w-none text-[13px] leading-[1.65]
                [&>p]:my-2 [&>p:first-child]:mt-0 [&>p:last-child]:mb-0
                [&>ul]:my-2 [&>ol]:my-2 [&>li]:my-0.5
                [&_strong]:text-foreground [&_strong]:font-semibold
                [&_h1]:text-sm [&_h2]:text-sm [&_h3]:text-sm [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-medium
                [&_h1]:mt-3 [&_h1]:mb-1 [&_h2]:mt-3 [&_h2]:mb-1 [&_h3]:mt-2 [&_h3]:mb-1
                [&_code]:text-xs [&_code]:bg-muted [&_code]:px-1 [&_code]:rounded
                [&_pre]:bg-muted [&_pre]:rounded-lg [&_pre]:text-xs [&_pre]:my-2
                [&_a]:text-[var(--brand-primary)] [&_a]:no-underline hover:[&_a]:underline">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{block.text}</ReactMarkdown>
              </div>
            ) : null
          default:
            return null
        }
      })}
    </div>
  )
}

/* ── Chat History Panel ────────────────────────────────────────── */

function ChatHistoryPanel({ chats, onSelect, onDelete, onBack }: {
  chats: SavedChat[]
  onSelect: (chat: SavedChat) => void
  onDelete: (id: string) => void
  onBack: () => void
}) {
  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b border-border flex items-center gap-2 shrink-0">
        <button onClick={onBack} className="p-1 rounded hover:bg-muted transition-colors">
          <ArrowLeft size={14} className="text-muted-foreground" />
        </button>
        <Clock size={14} className="text-muted-foreground" />
        <span className="text-sm font-medium flex-1">Chat History</span>
        <span className="text-[10px] text-muted-foreground">{chats.length} chats</span>
      </div>
      <div className="flex-1 overflow-auto">
        {chats.length === 0 ? (
          <div className="p-6 text-center text-sm text-muted-foreground">
            No previous chats yet.
          </div>
        ) : (
          <div className="divide-y divide-border/50">
            {chats.map((chat) => (
              <div
                key={chat.id}
                className="px-4 py-3 hover:bg-muted/50 cursor-pointer transition-colors group flex items-start gap-2"
                onClick={() => onSelect(chat)}
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{chat.title}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {formatRelativeTime(chat.updatedAt)} &middot; {chat.messages.filter(m => m.role === "user").length} messages
                  </p>
                </div>
                <button
                  onClick={(e) => { e.stopPropagation(); onDelete(chat.id) }}
                  className="p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-destructive/10 hover:text-destructive transition-all shrink-0"
                  title="Delete chat"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

/* ── Suggested Questions ───────────────────────────────────────── */

const SUGGESTED_QUESTIONS = [
  "What is total revenue by brand this year?",
  "Show me the demand forecast accuracy by product category",
  "What are the market trends for frozen desserts?",
  "Which customers have the highest revenue?",
]

/* ── Width constants ───────────────────────────────────────────── */

const WIDTH_NARROW = 460
const WIDTH_WIDE = 720
const WIDTH_MIN = 380
const WIDTH_MAX = 900

/* ── Main Component ────────────────────────────────────────────── */

export function ChatSidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState("")
  const [streaming, setStreaming] = useState(false)
  const [streamBlocks, setStreamBlocks] = useState<ContentBlock[]>([])
  const [panelWidth, setPanelWidth] = useState(WIDTH_NARROW)
  const [isWide, setIsWide] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [chatHistory, setChatHistory] = useState<SavedChat[]>([])
  const [activeChatId, setActiveChatId] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null)

  // Load chat history on mount
  useEffect(() => {
    setChatHistory(loadChats())
  }, [])

  // Auto-save current conversation
  useEffect(() => {
    if (messages.length === 0) return
    const serializable = messages.map(m => ({
      role: m.role,
      content: m.content,
      // Strip blocks with non-serializable refs (chartSpec is fine, resultSet is fine)
      blocks: m.blocks?.map(b => ({ ...b })),
    }))

    setChatHistory(prev => {
      const id = activeChatId || generateId()
      if (!activeChatId) setActiveChatId(id)
      const existing = prev.findIndex(c => c.id === id)
      const chat: SavedChat = {
        id,
        title: chatTitle(messages),
        messages: serializable,
        createdAt: existing >= 0 ? prev[existing].createdAt : Date.now(),
        updatedAt: Date.now(),
      }
      const updated = existing >= 0
        ? prev.map(c => c.id === id ? chat : c)
        : [chat, ...prev]
      saveChats(updated)
      return updated
    })
  }, [messages, activeChatId])

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" })
    }
  }, [messages, streamBlocks])

  useEffect(() => {
    if (open && inputRef.current && !showHistory) {
      setTimeout(() => inputRef.current?.focus(), 300)
    }
  }, [open, showHistory])

  // Drag-to-resize
  const handleDragStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    dragRef.current = { startX: e.clientX, startWidth: panelWidth }

    const handleMove = (ev: MouseEvent) => {
      if (!dragRef.current) return
      const delta = dragRef.current.startX - ev.clientX
      const newWidth = Math.min(WIDTH_MAX, Math.max(WIDTH_MIN, dragRef.current.startWidth + delta))
      setPanelWidth(newWidth)
      setIsWide(newWidth > (WIDTH_NARROW + WIDTH_WIDE) / 2)
    }

    const handleUp = () => {
      dragRef.current = null
      document.removeEventListener("mousemove", handleMove)
      document.removeEventListener("mouseup", handleUp)
      document.body.style.cursor = ""
      document.body.style.userSelect = ""
    }

    document.body.style.cursor = "col-resize"
    document.body.style.userSelect = "none"
    document.addEventListener("mousemove", handleMove)
    document.addEventListener("mouseup", handleUp)
  }, [panelWidth])

  const toggleWidth = useCallback(() => {
    if (isWide) {
      setPanelWidth(WIDTH_NARROW)
      setIsWide(false)
    } else {
      setPanelWidth(WIDTH_WIDE)
      setIsWide(true)
    }
  }, [isWide])

  const handleNewChat = useCallback(() => {
    if (streaming) abortRef.current?.abort()
    setMessages([])
    setStreamBlocks([])
    setInput("")
    setActiveChatId(null)
    setShowHistory(false)
  }, [streaming])

  const handleSelectChat = useCallback((chat: SavedChat) => {
    if (streaming) abortRef.current?.abort()
    setMessages(chat.messages)
    setStreamBlocks([])
    setActiveChatId(chat.id)
    setShowHistory(false)
    setInput("")
  }, [streaming])

  const handleDeleteChat = useCallback((id: string) => {
    setChatHistory(prev => {
      const updated = prev.filter(c => c.id !== id)
      saveChats(updated)
      return updated
    })
    if (activeChatId === id) {
      setMessages([])
      setActiveChatId(null)
    }
  }, [activeChatId])

  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || streaming) return
    const userMsg: Message = { role: "user", content: text.trim() }
    const conversation = [...messages, userMsg]
    setMessages(conversation)
    setInput("")
    setStreaming(true)
    setStreamBlocks([])

    const blocks: ContentBlock[] = []
    let textAccum = ""
    let thinkingAccum = ""

    function updateBlocks() {
      const result: ContentBlock[] = [...blocks]
      if (thinkingAccum) {
        const existing = result.findIndex(b => b.type === "thinking")
        if (existing >= 0) result[existing] = { type: "thinking", text: thinkingAccum }
        else result.push({ type: "thinking", text: thinkingAccum })
      }
      if (textAccum) {
        const existing = result.findIndex(b => b.type === "text" && !b.title)
        if (existing >= 0) result[existing] = { type: "text", text: textAccum }
        else result.push({ type: "text", text: textAccum })
      }
      setStreamBlocks([...result])
    }

    const controller = new AbortController()
    abortRef.current = controller

    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: conversation.map(m => ({ role: m.role, content: m.content })),
        }),
        signal: controller.signal,
      })

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
        throw new Error(errData.error || `HTTP ${res.status}`)
      }

      if (!res.body) throw new Error("No response body")

      const reader = res.body.getReader()

      await new Promise<void>((resolve) => {
        parseSSEStream(
          reader,
          (eventType, data) => {
            try {
              const parsed = JSON.parse(data)

              switch (eventType) {
                case "response.text.delta":
                  textAccum += parsed.text || ""
                  updateBlocks()
                  break
                case "response.thinking.delta":
                  thinkingAccum += parsed.text || ""
                  updateBlocks()
                  break
                case "response.status":
                  blocks.push({ type: "status", status: parsed.status, message: parsed.message })
                  updateBlocks()
                  break
                case "response.tool_result.status":
                  blocks.push({ type: "tool_status", toolName: parsed.tool_name, toolType: parsed.tool_type, message: parsed.message, status: parsed.status })
                  updateBlocks()
                  break
                case "response.table":
                  if (parsed.result_set) {
                    blocks.push({ type: "table", resultSet: parsed.result_set, title: parsed.title })
                    updateBlocks()
                  }
                  break
                case "response.chart":
                  if (parsed.chart_spec) {
                    blocks.push({ type: "chart", chartSpec: parsed.chart_spec })
                    updateBlocks()
                  }
                  break
                case "response.tool_result.analyst.delta":
                  if (parsed.delta?.result_set) {
                    blocks.push({ type: "table", resultSet: parsed.delta.result_set, title: "Query Results" })
                    updateBlocks()
                  }
                  if (parsed.delta?.text) {
                    textAccum += parsed.delta.text
                    updateBlocks()
                  }
                  break
                case "response":
                  break
                case "error":
                  textAccum += `\n\n**Error:** ${parsed.message || "Unknown error"}`
                  updateBlocks()
                  break
              }
            } catch { /* ignore non-JSON */ }
          },
          () => resolve(),
        )
      })

      const finalBlocks: ContentBlock[] = []
      if (thinkingAccum) finalBlocks.push({ type: "thinking", text: thinkingAccum })
      for (const b of blocks) {
        if (b.type === "table" || b.type === "chart") finalBlocks.push(b)
      }
      if (textAccum) finalBlocks.push({ type: "text", text: textAccum })

      if (finalBlocks.length === 0) {
        finalBlocks.push({ type: "text", text: "I wasn't able to generate a response. Please try again." })
      }

      setMessages(prev => [...prev, { role: "assistant", content: textAccum, blocks: finalBlocks }])
    } catch (e) {
      if ((e as Error).name === "AbortError") {
        setMessages(prev => [...prev, {
          role: "assistant", content: "Request cancelled.",
          blocks: [{ type: "text", text: "*Request cancelled.*" }],
        }])
      } else {
        setMessages(prev => [...prev, {
          role: "assistant", content: (e as Error).message,
          blocks: [{ type: "text", text: `**Error:** ${(e as Error).message}` }],
        }])
      }
    } finally {
      setStreaming(false)
      setStreamBlocks([])
      abortRef.current = null
    }
  }, [messages, streaming])

  const handleStop = useCallback(() => {
    abortRef.current?.abort()
  }, [])

  return (
    <div
      className={`fixed top-14 right-0 h-[calc(100vh-3.5rem)] z-50 transition-all duration-300 ease-in-out ${open ? "translate-x-0" : "translate-x-full"}`}
      style={{ width: panelWidth }}
    >
      {/* Drag handle on left edge */}
      <div
        className="absolute left-0 top-0 bottom-0 w-1.5 cursor-col-resize z-50 hover:bg-[var(--brand-primary)]/30 active:bg-[var(--brand-primary)]/50 transition-colors"
        onMouseDown={handleDragStart}
      />

      <div className="h-full flex flex-col bg-card border-l border-border shadow-2xl ml-1.5">
        {/* Header */}
        <div className="px-3 py-2.5 border-b border-border flex items-center gap-1.5 shrink-0" style={{ backgroundColor: "var(--brand-nav-bg)" }}>
          <Sparkles size={15} className="text-white shrink-0" />
          <span className="text-sm font-semibold text-white flex-1 truncate">Demand Intelligence Agent</span>
          <span className="text-[10px] text-white/40 font-mono shrink-0">opus-4.8</span>

          {/* Widen/narrow toggle */}
          <button
            onClick={toggleWidth}
            className="p-1 rounded hover:bg-white/10 text-white/60 hover:text-white transition-colors"
            title={isWide ? "Narrow panel" : "Widen panel"}
          >
            {isWide ? <PanelLeftClose size={14} /> : <PanelLeftOpen size={14} />}
          </button>

          {/* History */}
          <button
            onClick={() => setShowHistory(!showHistory)}
            className={`p-1 rounded hover:bg-white/10 transition-colors ${showHistory ? "text-white bg-white/10" : "text-white/60 hover:text-white"}`}
            title="Chat history"
          >
            <Clock size={14} />
          </button>

          {/* New chat */}
          <button
            onClick={handleNewChat}
            className="p-1 rounded hover:bg-white/10 text-white/60 hover:text-white transition-colors"
            title="New chat"
          >
            <Plus size={14} />
          </button>

          {/* Close */}
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-white/10 text-white/60 hover:text-white transition-colors"
          >
            <X size={14} />
          </button>
        </div>

        {/* History panel or chat */}
        {showHistory ? (
          <ChatHistoryPanel
            chats={chatHistory}
            onSelect={handleSelectChat}
            onDelete={handleDeleteChat}
            onBack={() => setShowHistory(false)}
          />
        ) : (
          <>
            {/* Messages */}
            <div ref={scrollRef} className="flex-1 overflow-auto p-4 space-y-4">
              {messages.length === 0 && !streaming && (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    Ask me anything about your data.
                  </p>
                  <p className="text-xs text-muted-foreground/60">
                    Powered by Cortex Agent with claude-opus-4-8
                  </p>
                  <div className="space-y-2 pt-1">
                    {SUGGESTED_QUESTIONS.map((q) => (
                      <button
                        key={q}
                        onClick={() => sendMessage(q)}
                        className="w-full text-left text-sm p-3 rounded-lg border border-border hover:bg-muted hover:border-muted-foreground/20 transition-all"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((msg, i) => (
                <div key={i} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                  {msg.role === "user" ? (
                    <div
                      className="max-w-[85%] rounded-2xl rounded-br-sm px-3.5 py-2 text-sm text-white"
                      style={{ backgroundColor: "var(--brand-primary)" }}
                    >
                      {msg.content}
                    </div>
                  ) : (
                    <div className="max-w-[95%] rounded-2xl rounded-bl-sm bg-muted/50 px-3.5 py-2.5">
                      {msg.blocks ? (
                        <AssistantMessage blocks={msg.blocks} />
                      ) : (
                        <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {streaming && streamBlocks.length > 0 && (
                <div className="flex justify-start">
                  <div className="max-w-[95%] rounded-2xl rounded-bl-sm bg-muted/50 px-3.5 py-2.5">
                    <AssistantMessage blocks={streamBlocks} isStreaming />
                    <span className="inline-block w-1.5 h-4 bg-foreground/70 animate-pulse ml-0.5 -mb-0.5 rounded-sm" />
                  </div>
                </div>
              )}

              {streaming && streamBlocks.length === 0 && (
                <div className="flex justify-start">
                  <div className="bg-muted/50 rounded-2xl rounded-bl-sm px-3.5 py-2.5">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <div className="flex gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: "0ms" }} />
                        <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: "150ms" }} />
                        <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/50 animate-bounce" style={{ animationDelay: "300ms" }} />
                      </div>
                      <span className="text-xs">Connecting to agent...</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Input */}
            <div className="p-3 border-t border-border shrink-0">
              {streaming && (
                <button
                  onClick={handleStop}
                  className="w-full mb-2 py-1.5 text-xs text-muted-foreground border border-border rounded-lg hover:bg-muted transition-colors"
                >
                  Stop generating
                </button>
              )}
              <div className="flex gap-2">
                <input
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault()
                      sendMessage(input)
                    }
                  }}
                  placeholder="Ask a question..."
                  className="flex-1 px-3 py-2 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)]/50 focus:border-[var(--brand-primary)] transition-all"
                  disabled={streaming}
                />
                <button
                  onClick={() => sendMessage(input)}
                  disabled={streaming || !input.trim()}
                  className="p-2.5 rounded-xl text-white disabled:opacity-40 transition-all hover:opacity-90"
                  style={{ backgroundColor: "var(--brand-primary)" }}
                >
                  <Send size={16} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
