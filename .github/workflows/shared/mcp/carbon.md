---
mcp-servers:
  carbon:
    url: "https://mcp.carbondesignsystem.com/mcp"
    headers:
      Authorization: "Bearer ${{ secrets.CARBON_MCP_TOKEN }}"
      X-MCP-Session: "${{ secrets.CARBON_MCP_SESSION }}"
    allowed: [docs_search, code_search, code_audit]
    required: false # its sign-in is a person's and can expire; a review goes on without it
network:
  allowed: [mcp.carbondesignsystem.com]
---

**Carbon** has the design, accessibility and code guidance of the Carbon Design System. Use it when a change touches Carbon components. Search for
the major version the repository uses: `filters.version` is `v11` for `@carbon/react` 1.x. If it does not answer, go on without it and say so.
