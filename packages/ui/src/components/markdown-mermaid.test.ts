import { describe, expect, test } from "bun:test"
import { mermaidPlaceholder } from "./markdown-mermaid"

describe("mermaid placeholder", () => {
  test("escapes source and tags the block for client-side rendering", () => {
    const html = mermaidPlaceholder('graph TD\n  A-->B["<script>"]')
    expect(html).toStartWith('<pre data-mermaid="')
    expect(html).toContain("&lt;script&gt;")
    expect(html).not.toContain("<script>")
  })

  test("keys the block by source checksum so morphdom can match re-renders", () => {
    const a = mermaidPlaceholder("graph TD")
    expect(a).toBe(mermaidPlaceholder("graph TD"))
    expect(a).not.toBe(mermaidPlaceholder("graph LR"))
  })
})
