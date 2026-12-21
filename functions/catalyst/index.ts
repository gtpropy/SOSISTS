import type { Env, PagesFunction } from "./_lib/env";
import { getConfig } from "./_lib/config";
import { getParticipantSession } from "./_lib/auth";
import { esc, htmlResponse, page } from "./_lib/html";

// Matches the prize breakdown in rules.ts (4 categories x NPR 10,000) —
// not admin-configurable, same as that page's prize copy.
const PRIZE_POOL = "40,000";

interface Winner {
  category: string;
  icon: string;
  team: string;
  project: string;
  school: string;
  members: string;
  description: string;
}

const WINNERS: Winner[] = [
  {
    category: "Best Hardware Integration",
    icon: "🔧",
    team: "Chiya & Code",
    project: "Prometheus X",
    school: "Shree Shitaladevi Community Secondary School",
    members: "Aarav Baral, Prabin Kandel, Akarsha Acharya",
    description:
      "A wildfire early-warning system — sensor nodes track temperature, humidity, soil moisture, smoke and GPS, relaying readings over a long-range radio link to a base station. A machine-learning model trained on satellite fire data turns those readings into a live fire-risk forecast on a map dashboard.",
  },
  {
    category: "Best Technical Execution",
    icon: "⚙️",
    team: "Bamboo Pandas",
    project: "Synthetic Market",
    school: "Shree Barahi Secondary School, Tops Secondary School & SOS HGS Gandaki",
    members: "Kristal Poudel, Dipson Aryal, Pranawa Poudel",
    description:
      "A desktop app that lets a founder test a product idea before building it — describe the product and its price, and the app simulates up to 500 customer personalities reacting to it, giving a fast, data-backed read on demand before spending real money.",
  },
  {
    category: "Best Real-World Impact",
    icon: "🌍",
    team: "Cipher",
    project: "Sutra",
    school: "Gandaki Boarding School",
    members: "4 members",
    description:
      "A platform for reporting and tracking community problems — like missed waste collection — from report, to assignment, to a verified fix, with a privacy-conscious public status page residents can follow.",
  },
  {
    category: "Best Innovation / Originality",
    icon: "💡",
    team: "Ark",
    project: "Hamro Smart Pokhara",
    school: "Gurukul Bidhya Sadan Secondary School",
    members: "4 members",
    description:
      "A city companion app for Pokhara, in English and Nepali — residents can report civic issues with photos, follow live garbage-truck locations and ward collection schedules, find emergency numbers and blood-bank info, and get city alerts, all in one place.",
  },
];

// A single jagged fault line running left to right, zigzagging through the
// text's vertical band — steep zigzags read as wider openings than shallow
// ones, so the crack naturally varies how much it reveals without needing
// true stroke tapering. Two short forks branch off it for a shattered look.
const CRACK_PATH = "M0,70 L60,50 L100,85 L150,55 L190,95 L240,60 L280,100 L330,65 L370,105 L420,70 L460,100 L510,60 L560,90 L600,65";
const CRACK_FORK_1 = "M150,55 L165,20 L145,5";
const CRACK_FORK_2 = "M420,70 L440,110 L420,140";

const TEASER_SVG = `<svg viewBox="0 0 600 160" width="100%" height="160" role="img" aria-label="Teaser: a crack in the void reveals CATALYST-2027" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="catGlow2" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#ff6a3d"/>
      <stop offset="40%" stop-color="#ffd23f"/>
      <stop offset="70%" stop-color="#00e0c6"/>
      <stop offset="100%" stop-color="#3d7bff"/>
    </linearGradient>
    <filter id="catGlowBlur" x="-20%" y="-100%" width="140%" height="300%">
      <feGaussianBlur stdDeviation="5"/>
    </filter>
    <mask id="crackMask" maskUnits="userSpaceOnUse" x="0" y="0" width="600" height="160">
      <rect width="600" height="160" fill="#fff"/>
      <path d="${CRACK_PATH}" fill="none" stroke="#000" stroke-width="15" stroke-linejoin="round" stroke-linecap="round"/>
      <path d="${CRACK_FORK_1}" fill="none" stroke="#000" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>
      <path d="${CRACK_FORK_2}" fill="none" stroke="#000" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/>
    </mask>
  </defs>
  <rect width="600" height="160" fill="#000"/>
  <text x="300" y="95" text-anchor="middle" font-family="ui-monospace, 'SF Mono', Menlo, Consolas, monospace" font-weight="700" font-size="46" letter-spacing="2" fill="url(#catGlow2)">CATALYST-2027</text>
  <rect width="600" height="160" fill="#030303" mask="url(#crackMask)"/>
  <path d="${CRACK_PATH}" fill="none" stroke="url(#catGlow2)" stroke-width="10" stroke-linejoin="round" stroke-linecap="round" filter="url(#catGlowBlur)" opacity="0.55"/>
</svg>`;

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const session = await getParticipantSession(request, env.SESSION_SECRET);
  if (session) return Response.redirect(new URL("/catalyst/dashboard", request.url).toString(), 303);

  const cfg = await getConfig(env.CATALYST_DB);
  const mapQuery = encodeURIComponent("SOS Hermann Gmeiner Secondary School Gandaki, Pokhara, Nepal");

  const [teamCount, participantCount, schoolCount] = await Promise.all([
    env.CATALYST_DB.prepare("SELECT COUNT(*) as n FROM teams").first<{ n: number }>(),
    env.CATALYST_DB.prepare("SELECT COUNT(*) as n FROM participants WHERE removed_at IS NULL").first<{ n: number }>(),
    env.CATALYST_DB.prepare("SELECT COUNT(DISTINCT school) as n FROM participants WHERE removed_at IS NULL").first<{ n: number }>(),
  ]);

  const body = `
    <p class="cat-term-comment">// ${esc(cfg.event_name)}</p>

    <div class="cat-terminal">
      <div class="cat-terminal-bar">
        <span class="cat-term-dot cat-term-dot-r"></span><span class="cat-term-dot cat-term-dot-y"></span><span class="cat-term-dot cat-term-dot-g"></span>
        <span class="cat-terminal-title">ists-catalyst — zsh</span>
      </div>
      <div class="cat-terminal-body">
        <p class="cat-term-line"><span class="cat-term-prompt">$</span> node catalyst_program.js</p>
        <p class="cat-term-big">CATALYST_PROGRAM<span class="cat-term-dim">.</span>finished()</p>
        <p class="cat-term-line cat-term-ok">✔ exit code 0 — NPR ${PRIZE_POOL} awarded across 4 categories</p>

        <p class="cat-term-line" style="margin-top:18px"><span class="cat-term-prompt">$</span> cat winners.json</p>
        ${WINNERS.map(
          (w) => `<pre class="cat-term-json">{
  <span class="cat-term-key">"category"</span>: <span class="cat-term-str">"${w.icon} ${esc(w.category)}"</span>,
  <span class="cat-term-key">"team"</span>: <span class="cat-term-str">"${esc(w.team)}"</span>,
  <span class="cat-term-key">"project"</span>: <span class="cat-term-str">"${esc(w.project)}"</span>,
  <span class="cat-term-key">"school"</span>: <span class="cat-term-str">"${esc(w.school)}"</span>,
  <span class="cat-term-key">"members"</span>: <span class="cat-term-str">"${esc(w.members)}"</span>,
  <span class="cat-term-key">"summary"</span>: <span class="cat-term-str">"${esc(w.description)}"</span>
}</pre>`,
        ).join("")}

        <p class="cat-term-line" style="margin-top:14px"><span class="cat-term-prompt">$</span> <span class="cat-term-cursor">▌</span></p>
      </div>
    </div>
    <p style="text-align:center;margin-top:10px"><a href="/catalyst/login">Took part? Log in to your dashboard</a></p>

    <div class="card">
      <h3>What was CATALYST?</h3>
      <p>CATALYST was a 2-day hackathon for school students in Pokhara. <strong>Day 1</strong> was a 14-hour build sprint — teams showed up with an idea (or none at all) and built a real project from scratch: an app, a website, a piece of hardware, anything. <strong>Day 2</strong> was a public showcase where judges watched every team demo, asked questions, and handed out NPR ${PRIZE_POOL} in prizes.</p>
    </div>

    <div class="card" style="text-align:center">
      <h3>By the numbers</h3>
      <div class="cat-grid-3" style="margin-top:10px">
        <div class="cat-chip">🧑‍🤝‍🧑 ${teamCount?.n ?? 0} teams</div>
        <div class="cat-chip">🙋 ${participantCount?.n ?? 0} participants</div>
        <div class="cat-chip">🏫 ${schoolCount?.n ?? 0} schools</div>
      </div>
    </div>

    <div class="card cat-teaser-card">
      <p class="cat-teaser-eyebrow">UPCOMING</p>
      <div class="cat-teaser-wall">${TEASER_SVG}</div>
      <p class="cat-muted" style="text-align:center;margin-top:10px">A crack in the void. Something's coming. Watch this space.</p>
    </div>

    <div class="card">
      <h3>Who organized this</h3>
      <p>Organized by ISTSSOS at SOS Hermann Gmeiner Secondary School Gandaki, Pokhara. Supported by BPC.</p>
    </div>

    <div class="card">
      <h3>Venue</h3>
      <p><strong>SOS Hermann Gmeiner Secondary School Gandaki</strong><br />Pokhara Metropolitan City, Nepal</p>
      <div style="margin:12px 0;border-radius:10px;overflow:hidden;border:1px solid var(--border)">
        <iframe
          src="https://www.google.com/maps?q=${mapQuery}&output=embed"
          width="100%"
          height="220"
          style="border:0;display:block"
          loading="lazy"
          referrerpolicy="no-referrer-when-downgrade"
          title="Map to SOS Hermann Gmeiner Secondary School Gandaki"
        ></iframe>
      </div>
      <p style="text-align:center"><a href="https://www.google.com/maps/search/?api=1&query=${mapQuery}" target="_blank" rel="noopener noreferrer">📍 Open in Google Maps</a></p>
    </div>

    <p style="text-align:center"><a href="/catalyst/rules">Read the Rules &amp; Conditions from CATALYST 2026 &rarr;</a></p>
  `;

  const head = `<style>
    /* This page swaps the whole warm "notebook" theme for a dark/techy one.
       Redeclaring the shared :root custom properties (loaded after
       notebook.css's own :root, so these win) cascades the new palette
       through every rule that already references var(--ink)/var(--border)/
       etc. — cards, chips, header, footer, links, pills — without having
       to restyle each one by hand. Scoped to this page's own <style> only;
       nothing elsewhere on the site reads this. */
    :root {
      --paper: #05070a;
      --paper-card: #0d1117;
      --ink: #e6edf3;
      --ink-soft: #9aa4b2;
      --ink-faint: #6e7681;
      --border: #272e3a;
      --border-strong: #30363d;
      --amber: #58a6ff;
      --amber-light: #79c0ff;
      --amber-bg: #112132;
      --good: #39d98a;
      --good-bg: #0f2a1d;
      --bad: #ff7b72;
      --bad-bg: #2d1214;
      --warn: #ffa657;
      --warn-bg: #2b1d0a;
      --font-display: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
    }
    body { background-image: radial-gradient(rgba(255,255,255,0.035) 1px, transparent 1px); }
    .doodle-underline::after { display: none; }
    .cat-term-comment {
      font-family: var(--font-display); color: var(--ink-faint);
      font-size: 0.95rem; margin: 0 0 10px;
    }

    .cat-terminal {
      border-radius: 12px; overflow: hidden; background: #0d1117; border: 1px solid #272e3a;
      box-shadow: 3px 4px 0 0 var(--border-strong);
    }
    .cat-terminal-bar {
      display: flex; align-items: center; gap: 7px; padding: 10px 14px;
      background: #161b22; border-bottom: 1px solid #272e3a;
    }
    .cat-term-dot { width: 11px; height: 11px; border-radius: 50%; display: inline-block; }
    .cat-term-dot-r { background: #ff5f56; } .cat-term-dot-y { background: #ffbd2e; } .cat-term-dot-g { background: #27c93f; }
    .cat-terminal-title {
      margin-left: 8px; color: #8b949e; font-size: 0.75rem;
      font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
    }
    .cat-terminal-body {
      padding: 18px 16px 20px; font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
      font-size: 0.82rem; line-height: 1.6; color: #c9d1d9; overflow-x: auto;
    }
    .cat-term-line { margin: 0 0 4px; }
    .cat-term-prompt { color: #27c93f; margin-right: 8px; }
    .cat-term-big {
      font-size: 1.4rem; font-weight: 700; color: #39d98a; margin: 10px 0 8px;
      text-shadow: 0 0 18px rgba(57, 217, 138, 0.45); word-break: break-word;
    }
    .cat-term-dim { color: #8b949e; }
    .cat-term-ok { color: #39d98a; }
    .cat-term-json {
      background: #11161d; border: 1px solid #1f2733; border-radius: 8px; padding: 12px 14px;
      margin: 10px 0; white-space: pre-wrap; word-break: break-word; font-size: 0.78rem;
      font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
    }
    .cat-term-key { color: #79c0ff; }
    .cat-term-str { color: #ffa657; }
    .cat-term-cursor { animation: catBlink 1s steps(1) infinite; }
    @keyframes catBlink { 50% { opacity: 0; } }

    .cat-teaser-card { background: #000; border-color: #000; }
    .cat-teaser-eyebrow {
      text-align: center; letter-spacing: 0.3em; font-size: 0.75rem; font-weight: 700;
      color: #8f97b3; margin-bottom: 10px;
    }
    .cat-teaser-wall { border-radius: 10px; overflow: hidden; line-height: 0; }
    .cat-teaser-wall svg { display: block; width: 100%; height: auto; }
    .cat-teaser-card .cat-muted { color: #8f97b3; }
  </style>`;

  return htmlResponse(page({ title: `${cfg.event_name} — Results`, body, head }));
};
