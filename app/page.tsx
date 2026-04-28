const mcpUrl = `${process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000'}/api/mcp`

const mcpConfig = `{
  "mcpServers": {
    "design-to-marketing": {
      "url": "${mcpUrl}"
    }
  }
}`

const steps = [
  { n: '01', label: 'Create a project', desc: 'Name it. Paste a Figma URL.' },
  { n: '02', label: 'Import the design', desc: 'Opens your file in Figma Desktop and reads it.' },
  { n: '03', label: 'Confirm the content', desc: 'Say which text is the headline, which is body copy.' },
  { n: '04', label: 'Choose your sizes', desc: 'Instagram, LinkedIn, banner ads, print — pick any.' },
  { n: '05', label: 'Generate', desc: 'The agent builds an SVG layout for each format.' },
  { n: '06', label: 'Download', desc: 'PNG 1×/2×/3×, JPG, SVG, and PDF — ready to use.' },
]

const presets = [
  { cat: 'Social', items: ['Instagram Post · 1080×1080', 'Instagram Story · 1080×1920', 'Twitter/X · 1200×675', 'LinkedIn · 1200×627', 'Facebook · 1200×630'] },
  { cat: 'Digital', items: ['Email Header · 600×200', 'Web Hero · 1920×600', 'Medium Rectangle · 300×250', 'Leaderboard · 728×90'] },
  { cat: 'Print', items: ['Business Card · 3.5×2 in', 'Flyer US Letter · 8.5×11 in', 'Poster A3 · 11.7×16.5 in'] },
]

export default function Home() {
  return (
    <div className="min-h-screen bg-black text-white overflow-x-hidden">

      {/* Background glow */}
      <div className="fixed inset-0 pointer-events-none" aria-hidden>
        <div className="absolute inset-0 glow-purple" />
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[500px] rounded-full opacity-10"
          style={{ background: 'radial-gradient(ellipse, rgba(139,92,246,0.6) 0%, transparent 70%)' }} />
      </div>

      {/* Nav */}
      <nav className="relative z-10 flex items-center px-8 py-5 max-w-6xl mx-auto">
        <span className="text-sm font-semibold tracking-wide text-white/90">Design to Marketing</span>
      </nav>

      {/* Hero */}
      <section className="relative z-10 flex flex-col items-center text-center pt-24 pb-20 px-6">
        <h1 className="text-gradient text-6xl md:text-7xl font-bold tracking-tight leading-none mb-6 max-w-3xl">
          Figma to marketing.<br />In seconds.
        </h1>

        <p className="text-white/45 text-lg max-w-lg leading-relaxed mb-10">
          Give your AI agent a Figma URL. It returns finished assets — every size, every format.
        </p>

        <div className="flex items-center gap-3 flex-wrap justify-center">
          <span className="text-sm text-white/25">Works with</span>
          {['Claude Desktop', 'Windsurf', 'Cursor'].map(tool => (
            <span key={tool} className="badge px-3 py-1 rounded-md text-xs text-white/55">{tool}</span>
          ))}
        </div>
      </section>

      {/* MCP Config card */}
      <section className="relative z-10 max-w-2xl mx-auto px-6 pb-20">
        <div className="glass-card rounded-2xl p-6">
          <p className="text-xs text-white/40 uppercase tracking-widest mb-4 font-medium">Connect</p>
          <p className="text-sm text-white/55 mb-3">Paste this into your MCP config file, then restart your AI tool.</p>
          <pre className="bg-white/[0.03] border border-white/[0.06] rounded-xl p-5 text-sm text-violet-200/80 overflow-x-auto leading-relaxed font-mono">
            {mcpConfig}
          </pre>
          <p className="mt-3 text-xs text-white/25">Config file location: <span className="font-mono">~/Library/Application Support/Claude/claude_desktop_config.json</span></p>
        </div>
      </section>

      {/* Pipeline steps */}
      <section className="relative z-10 max-w-4xl mx-auto px-6 pb-24">
        <h2 className="text-center text-xs text-white/30 uppercase tracking-widest mb-10 font-medium">Six steps</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {steps.map(s => (
            <div key={s.n} className="glass-card rounded-xl p-5 group hover:border-white/20 transition-all duration-200">
              <span className="text-xs font-mono text-violet-400/60 mb-2 block">{s.n}</span>
              <p className="text-sm font-semibold text-white/85 mb-1">{s.label}</p>
              <p className="text-xs text-white/35 leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Presets */}
      <section className="relative z-10 max-w-4xl mx-auto px-6 pb-32">
        <h2 className="text-center text-xs text-white/30 uppercase tracking-widest mb-10 font-medium">Every format, built in</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {presets.map(group => (
            <div key={group.cat} className="glass-card rounded-xl p-5">
              <p className="text-xs font-semibold text-violet-400/80 uppercase tracking-widest mb-4">{group.cat}</p>
              <ul className="space-y-2">
                {group.items.map(item => (
                  <li key={item} className="text-xs text-white/45 leading-relaxed">{item}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/[0.06] py-8 text-center">
        <p className="text-xs text-white/20">
          No database. No API keys. Runs on your machine.
        </p>
      </footer>

    </div>
  )
}
