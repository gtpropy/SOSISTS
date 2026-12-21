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

/**
 * One narrow jagged "crack" per letter, each confined to that letter's own
 * horizontal cell so slivers of individual letters show through with solid
 * wall between them — e.g. "C‑‑A‑‑T‑‑A" rather than cracks wandering across
 * letter boundaries and reading as plain noise.
 */
function letterCracks(letterCount: number, centerX: number, totalWidth: number, yTop: number, yBottom: number, width: number): string {
  const cellWidth = totalWidth / letterCount;
  const startX = centerX - totalWidth / 2;
  const midY = (yTop + yBottom) / 2;
  const paths: string[] = [];
  for (let i = 0; i < letterCount; i++) {
    const cx = startX + cellWidth * (i + 0.5);
    const jag = i % 2 === 0 ? 5 : -5;
    paths.push(`<path d="M${cx.toFixed(1)},${yTop} L${(cx + jag).toFixed(1)},${midY} L${cx.toFixed(1)},${yBottom}" fill="none" stroke="#000" stroke-width="${width}"/>`);
  }
  return paths.join("");
}

const TEASER_SVG = `<svg viewBox="0 0 600 180" width="100%" height="180" role="img" aria-label="Teaser: something is coming in 2027" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="catGlow" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ff6a3d"/>
      <stop offset="45%" stop-color="#ffd23f"/>
      <stop offset="75%" stop-color="#00c2d1"/>
      <stop offset="100%" stop-color="#2a5298"/>
    </linearGradient>
    <mask id="wallMask" maskUnits="userSpaceOnUse" x="0" y="0" width="600" height="180">
      <rect x="0" y="0" width="600" height="180" fill="#fff"/>
      ${letterCracks(8, 300, 370, 34, 80, 6)}
      ${letterCracks(4, 300, 180, 106, 152, 6)}
      <path d="M0,20 L40,14 L80,22 L120,12" fill="none" stroke="#000" stroke-width="3"/>
      <path d="M560,160 L585,150 L600,162" fill="none" stroke="#000" stroke-width="3"/>
    </mask>
  </defs>
  <rect x="0" y="0" width="600" height="180" fill="#101014"/>
  <text x="300" y="78" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="56" letter-spacing="6" fill="url(#catGlow)">CATALYST</text>
  <text x="300" y="150" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="56" letter-spacing="10" fill="url(#catGlow)">2027</text>
  <rect x="0" y="0" width="600" height="180" fill="#17171c" mask="url(#wallMask)"/>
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
    <div class="cat-hero">
      <span class="cat-pill cat-pill-good">✅ Finished</span>
      <h1 class="doodle-underline" style="margin-top:14px">${esc(cfg.event_name)}</h1>
      <p style="font-size:1.15rem;max-width:460px;margin:0 auto 20px">That's a wrap! Two days, dozens of teams, one unforgettable build sprint.</p>

      <div class="cat-prize-amount">🏆 NPR ${PRIZE_POOL}</div>
      <p class="cat-muted" style="margin-top:2px;margin-bottom:20px">awarded across four categories</p>

      <p style="margin-top:4px"><a href="/catalyst/login">Took part? Log in to your dashboard</a></p>
    </div>

    <div class="card">
      <h3>What was CATALYST?</h3>
      <p>CATALYST was a 2-day hackathon for school students in Pokhara. <strong>Day 1</strong> was a 14-hour build sprint — teams showed up with an idea (or none at all) and built a real project from scratch: an app, a website, a piece of hardware, anything. <strong>Day 2</strong> was a public showcase where judges watched every team demo, asked questions, and handed out NPR ${PRIZE_POOL} in prizes.</p>
    </div>

    <div class="card">
      <h3>🏆 View the winning projects</h3>
      <p class="cat-muted">Four categories, NPR 10,000 each — one team could win more than one.</p>
      ${WINNERS.map(
        (w) => `
        <div class="cat-winner-card">
          <span class="cat-chip">${w.icon} ${esc(w.category)}</span>
          <h4 class="cat-winner-title">${esc(w.team)} <span class="cat-muted">&mdash; &ldquo;${esc(w.project)}&rdquo;</span></h4>
          <p class="cat-muted cat-winner-meta">${esc(w.school)} &middot; ${esc(w.members)}</p>
          <p>${esc(w.description)}</p>
        </div>`,
      ).join("")}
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
      <p class="cat-muted" style="text-align:center;margin-top:10px">Something's cracking through the walls of SOS HGS Gandaki. Watch this space.</p>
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
    .cat-hero { text-align: center; padding: 10px 4px 4px; }
    .cat-prize-amount { font-family: var(--font-display); font-size: 2.6rem; font-weight: 700; color: var(--ink); margin-top: 6px; }
    .cat-winner-card {
      border: 1.5px solid var(--border-strong); border-radius: 12px; padding: 14px 16px; margin-top: 14px;
      background: #fffdf7;
    }
    .cat-winner-title { margin: 8px 0 2px; font-size: 1.15rem; }
    .cat-winner-meta { margin-bottom: 8px; font-size: 0.85rem; }
    .cat-teaser-card { background: #101014; border-color: #101014; }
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
