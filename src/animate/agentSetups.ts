// What the user pastes for each AI's program to start the studio's tools: the studio's own program,
// with `--mcp`. The studio does not touch those programs' files itself.

export interface Setup {
  name: string
  /** Where it goes: words.agentsWhere. */
  where: 'terminal' | 'desktop' | 'codex' | 'cursor'
  text: string
}

const NAME = 'charamove-studio'

export function setupsFor(program: string): Setup[] {
  const json = JSON.stringify({ mcpServers: { [NAME]: { command: program, args: ['--mcp'] } } }, null, 2)
  // Within single quotes a shell reads nothing but the quote itself; Windows' has only double ones.
  const quoted = program.startsWith('/') ? `'${program.replaceAll("'", `'\\''`)}'` : `"${program}"`
  // TOML's basic strings escape as JSON's do.
  const toml = `[mcp_servers.${NAME}]\ncommand = ${JSON.stringify(program)}\nargs = ["--mcp"]\ntool_timeout_sec = 120`
  return [
    { name: 'Claude Code', where: 'terminal', text: `claude mcp add --transport stdio ${NAME} -- ${quoted} --mcp` },
    { name: 'Claude Desktop', where: 'desktop', text: json },
    { name: 'Codex', where: 'codex', text: toml },
    { name: 'Cursor', where: 'cursor', text: json },
  ]
}
