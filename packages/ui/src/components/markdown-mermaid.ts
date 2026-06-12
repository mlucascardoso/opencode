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
  }
}
