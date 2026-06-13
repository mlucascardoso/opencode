import { checksum } from "@opencode-ai/core/util/encode"

type Mermaid = typeof import("mermaid").default

let counter = 0
let loader: Promise<Mermaid> | undefined
const rendered = new Map<string, string>()

function load() {
  if (!loader)
    loader = import("mermaid").then(({ default: mermaid }) => {
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        theme: "dark",
        fontFamily: "inherit",
      })
      return mermaid
    })
  return loader
}

function escape(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

export function mermaidPlaceholder(code: string) {
  return `<pre data-mermaid="${checksum(code) ?? ""}"><code>${escape(code)}</code></pre>`
}

export async function renderMermaidBlocks(root: HTMLElement) {
  const blocks = Array.from(root.querySelectorAll("pre[data-mermaid]")).filter(
    (el): el is HTMLPreElement => el instanceof HTMLPreElement && !el.hasAttribute("data-mermaid-rendered"),
  )
  if (blocks.length === 0) return

  const mermaid = await load()
  for (const block of blocks) {
    const source = block.textContent ?? ""
    if (!source.trim()) continue

    const key = block.getAttribute("data-mermaid") || checksum(source) || source
    let svg = rendered.get(key)
    if (!svg) {
      // Incomplete diagrams (e.g. still streaming) fail to parse; keep the
      // source visible and retry on the next pass.
      const valid = await mermaid.parse(source, { suppressErrors: true }).catch(() => false)
      if (!valid) continue
      try {
        const result = await mermaid.render(`mermaid-${++counter}`, source)
        svg = result.svg
      } catch {
        continue
      }
      rendered.set(key, svg)
    }

    if (!block.isConnected) continue
    block.setAttribute("data-mermaid-rendered", "true")
    block.innerHTML = svg
    enablePanZoom(block)
  }
}

// Ctrl/cmd+wheel zooms anchored at the cursor (trackpad pinch sends
// ctrlKey wheel events, so pinch works too); plain wheel keeps scrolling
// the page. Drag pans when zoomed in, double-click resets.
function enablePanZoom(block: HTMLPreElement) {
  const svg = block.querySelector("svg")
  if (!svg) return

  let scale = 1
  let x = 0
  let y = 0
  let pointer: { id: number; x: number; y: number } | undefined

  block.style.overflow = "hidden"
  block.style.touchAction = "none"
  svg.style.transformOrigin = "0 0"

  const apply = () => {
    svg.style.transform = scale === 1 ? "" : `translate(${x}px, ${y}px) scale(${scale})`
    block.style.cursor = scale > 1 ? (pointer ? "grabbing" : "grab") : ""
  }

  block.addEventListener(
    "wheel",
    (event) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const rect = block.getBoundingClientRect()
      const px = event.clientX - rect.left
      const py = event.clientY - rect.top
      const next = Math.min(10, Math.max(1, scale * Math.exp(-event.deltaY * 0.002)))
      x = px - ((px - x) * next) / scale
      y = py - ((py - y) * next) / scale
      scale = next
      if (scale === 1) {
        x = 0
        y = 0
      }
      apply()
    },
    { passive: false },
  )

  block.addEventListener("pointerdown", (event) => {
    if (scale === 1) return
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY }
    block.setPointerCapture(event.pointerId)
    apply()
  })

  block.addEventListener("pointermove", (event) => {
    if (!pointer || event.pointerId !== pointer.id) return
    x += event.clientX - pointer.x
    y += event.clientY - pointer.y
    pointer = { id: pointer.id, x: event.clientX, y: event.clientY }
    apply()
  })

  const release = (event: PointerEvent) => {
    if (!pointer || event.pointerId !== pointer.id) return
    pointer = undefined
    apply()
  }
  block.addEventListener("pointerup", release)
  block.addEventListener("pointercancel", release)

  block.addEventListener("dblclick", () => {
    scale = 1
    x = 0
    y = 0
    apply()
  })
}
