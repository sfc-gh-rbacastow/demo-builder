import { getServiceToken, getSnowflakeBaseUrl } from "@/lib/snowflake"

export const dynamic = "force-dynamic"
export const maxDuration = 120

const AGENT_PATH = "/api/v2/databases/<AGENT_DB>/schemas/<AGENT_SCHEMA>/agents/<AGENT_NAME>:run"

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const messages: { role: string; content: string }[] = body.messages || []

    const agentMessages = messages.map((m) => ({
      role: m.role,
      content: [{ type: "text" as const, text: m.content }],
    }))

    const baseUrl = getSnowflakeBaseUrl()
    if (!baseUrl) {
      return Response.json({ error: "Snowflake account URL not configured" }, { status: 500 })
    }

    const token = getServiceToken()
    if (!token) {
      return Response.json({ error: "No service token available" }, { status: 500 })
    }

    const agentUrl = `${baseUrl}${AGENT_PATH}`

    const upstream = await fetch(agentUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "X-Snowflake-Authorization-Token-Type": "OAUTH",
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify({
        messages: agentMessages,
        stream: true,
      }),
    })

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => "Unknown error")
      console.error("[agent] upstream error:", upstream.status, errText)
      return Response.json(
        { error: `Agent API returned ${upstream.status}: ${errText.slice(0, 500)}` },
        { status: upstream.status },
      )
    }

    if (!upstream.body) {
      return Response.json({ error: "No response body from agent" }, { status: 502 })
    }

    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    })
  } catch (e) {
    console.error("[agent] error:", e)
    return Response.json(
      { error: e instanceof Error ? e.message : "Agent request failed" },
      { status: 500 },
    )
  }
}
