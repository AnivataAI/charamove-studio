// What the user pastes for each AI's program to start the studio's tools: the studio's own program,
// with `--mcp`; or, to an AI that can write files, what it needs to add that by itself. The studio
// does not touch those programs' files itself.

import type { words } from './copy.ts'

export interface Setup {
  name: string
  /** Where it goes: words.agentsWhere. */
  where: 'terminal' | 'desktop' | 'codex' | 'cursor'
  /** The file it goes in, where `where` does not say it. */
  file?: string
  text: string
}

const NAME = 'charamove-studio'

export function setupsFor(program: string): Setup[] {
  const json = JSON.stringify({ mcpServers: { [NAME]: { command: program, args: ['--mcp'] } } }, null, 2)
  // Within single quotes a shell reads nothing but the quote itself; Windows' has only double ones.
  const quoted = program.startsWith('/') ? `'${program.replaceAll("'", `'\\''`)}'` : `"${program}"`
  const desktop = program.startsWith('/') ? '~/Library/Application Support/Claude/claude_desktop_config.json' : '%APPDATA%\\Claude\\claude_desktop_config.json'
  // TOML's basic strings escape as JSON's do.
  const toml = `[mcp_servers.${NAME}]\ncommand = ${JSON.stringify(program)}\nargs = ["--mcp"]\ntool_timeout_sec = 120`
  return [
    { name: 'Claude Code', where: 'terminal', text: `claude mcp add --scope user --transport stdio ${NAME} -- ${quoted} --mcp` },
    { name: 'Claude Desktop', where: 'desktop', file: desktop, text: json },
    { name: 'Codex', where: 'codex', text: toml },
    { name: 'Cursor', where: 'cursor', text: json },
  ]
}

/** What is said to an AI for it to add the studio by itself, in the page's language. */
export function askedOfAgent(program: string, { agentsWords, agentsWhere }: Pick<typeof words, 'agentsWords' | 'agentsWhere'>): string {
  const setups = setupsFor(program).map(({ name, where, file, text }) => `${[name, agentsWhere[where], file].filter(Boolean).join(' · ')}\n\`\`\`\n${text}\n\`\`\``)
  return agentsWords(NAME, program, setups.join('\n\n'))
}
