#!/usr/bin/env node
// Builds index.html and resume.html from content/profile.json. No dependencies.
// Run: node tools/build-site.cjs   (or `npm run build:site` inside tools/)
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const d = JSON.parse(fs.readFileSync(path.join(root, 'content/profile.json'), 'utf8'));
const { person, evidence: ev, experience, systems, skills, projects, education, certifications, languages, aiSdlc, meta } = d;

const e = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&rsquo;');
const n = (v) => Number(v).toLocaleString('en-US');
const measured = new Date(meta.measuredOn + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const site = `https://${person.website}/`;
const peak = ev.monthly.reduce((a, b) => (b.commits > a.commits ? b : a));
const peakName = new Date(peak.month + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

const chapters = [
  { id: 'top', key: 'desk', label: 'Desk', side: 'left' },
  { id: 'systems', key: 'systems', label: 'Systems', side: 'right' },
  { id: 'path', key: 'path', label: 'Career', side: 'left' },
  { id: 'method', key: 'method', label: 'Method', side: 'left' },
  { id: 'agents', key: 'agents', label: 'Agents', side: 'right' },
  { id: 'records', key: 'records', label: 'Records', side: 'left' },
  { id: 'evidence', key: 'evidence', label: 'Numbers', side: 'left' },
  { id: 'contact', key: 'contact', label: 'Contact', side: 'right' },
];

// Set the theme and the mode before first paint. Without JavaScript the page is the plain document.
const boot = `(function(){var d=document.documentElement,t,m;try{t=localStorage.getItem('theme');m=localStorage.getItem('mode')}catch(e){}
if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';d.dataset.theme=t;
if(d.hasAttribute('data-room')){var ok=location.protocol!=='file:'&&'WebGL2RenderingContext' in window&&!/[?&]lite\\b/.test(location.search)&&!matchMedia('(prefers-reduced-data: reduce)').matches;
d.dataset.mode=d.dataset.want=ok&&m!=='lite'?'room':'lite'}})();`;

// Lighting buttons and the print button work on every page without the module script.
const controls = `(function(){var d=document.documentElement,q=function(s){return [].slice.call(document.querySelectorAll(s))};
window.siteTheme=function(t,save){d.dataset.theme=t;q('[data-theme-set]').forEach(function(b){b.setAttribute('aria-pressed',String(b.getAttribute('data-theme-set')===t))});
if(save!==false){try{localStorage.setItem('theme',t)}catch(e){}}document.dispatchEvent(new CustomEvent('themechange',{detail:t}))};
q('[data-theme-set]').forEach(function(b){b.addEventListener('click',function(){window.siteTheme(b.getAttribute('data-theme-set'))})});
window.siteTheme(d.dataset.theme||'light',false);
q('[data-print]').forEach(function(b){b.hidden=false;b.addEventListener('click',function(){print()})})})();`;
// If the module never runs (blocked, offline, opened from disk) the page falls back to the plain view.
const watchdog = `setTimeout(function(){if(!window.__site){document.documentElement.dataset.mode='lite';window.__late=1}},4000)`;

const head = ({ title, description, url, room }) => `<!doctype html>
<html lang="en"${room ? ' data-room' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(title)}</title>
<meta name="description" content="${e(description)}">
<link rel="canonical" href="${url}">
<meta name="theme-color" content="#0f2a22">
<meta property="og:type" content="profile">
<meta property="og:title" content="${e(title)}">
<meta property="og:description" content="${e(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${site}assets/images/og-card.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="assets/images/favicon.svg" type="image/svg+xml">
<link rel="preload" href="assets/fonts/archivo-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="assets/fonts/literata-var.woff2" as="font" type="font/woff2" crossorigin>
<script>${boot}</script>
<link rel="stylesheet" href="assets/css/site.css">`;

const tools = (resumeLink) => `<div class="bar__tools">
    ${resumeLink}
    <div class="seg" role="group" aria-label="Lighting">
      <button type="button" data-theme-set="light" aria-pressed="false">Day</button>
      <button type="button" data-theme-set="dark" aria-pressed="false">Night</button>
    </div>`;

const ledger = (rows) => `<dl class="ledger">
${rows.map(([k, v]) => `        <div><dt>${k}</dt><dd>${v}</dd></div>`).join('\n')}
      </dl>`;

/* ------------------------------------------------------------------ index */
const jsonLd = {
  '@context': 'https://schema.org', '@type': 'Person', name: person.name, url: site,
  jobTitle: 'Technical Architect', description: person.headline,
  knowsAbout: ['Banking systems architecture', 'Agentic engineering', 'Spec-driven development', 'Test-driven development', 'Java', 'Spring Boot', 'Kubernetes', 'Enterprise integration'],
  address: { '@type': 'PostalAddress', addressLocality: 'Navi Mumbai', addressCountry: 'IN' },
  sameAs: [`https://${person.linkedin}`, `https://${person.github}`],
};

const index = `${head({
  title: `${person.name} · Banking systems architect and agentic engineer`,
  description: `I'm ${person.name}, a technical architect with 14 years in enterprise software. I build banking systems used in 20+ countries, and I build them with agentic engineering: spec-driven and test-driven development with AI agents.`,
  url: site, room: true,
})}
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body>
<a class="skip" href="#top">Skip to content</a>

<header class="bar">
  <a class="bar__name" href="#top">${e(person.name)}</a>
  ${tools('<a class="bar__link" href="resume.html">Résumé</a>')}
    <button type="button" class="bar__mode" data-mode-toggle hidden>Plain view</button>
  </div>
</header>

<div class="stage" aria-hidden="true">
  <div class="poster"></div>
  <canvas id="room"></canvas>
</div>
<div class="scrim" aria-hidden="true"></div>

<div class="pins" aria-hidden="true">
${chapters.slice(1).map((c) => `  <span class="pin" data-pin="${c.key}">${c.label}</span>`).join('\n')}
  <span class="pin" data-pin="lamp">Switch day and night</span>
</div>

<main>
  <section class="ch ch--hero" id="top" data-chapter="desk" data-side="left">
    <div class="ch__text">
      <h1>I architect banking systems and build them with AI agents.</h1>
      <p class="lede">I&rsquo;m ${e(person.name)}, a technical architect with 14 years in enterprise software, the last ten in banking. My systems run lending, end-of-day operations and reporting for a bank&rsquo;s offices in more than 20 countries. I build them by agentic engineering: spec first, test first, and nothing merges until it passes review and tests.</p>
      <p class="actions"><a class="btn" href="resume.html">View résumé</a> <a class="btn btn--quiet" href="#contact">Write to me</a></p>
      <p class="hint">Scroll, or click an object in the room.</p>
    </div>
  </section>

  <section class="ch" id="systems" data-chapter="systems" data-side="right">
    <div class="ch__text">
      <h2>What I&rsquo;ve built at State Bank of India.</h2>
      <p>I joined SBI&rsquo;s Global IT Centre in August 2016. I&rsquo;m the architect and lead developer of the five systems below, and the bank&rsquo;s offices in more than 20 countries use them.<span class="in-room"> The model shows each one as you read it.</span></p>
      <ul class="works">
${systems.map((s) => `        <li><b>${e(s.name)}</b><br>${e(s.text)}</li>`).join('\n')}
      </ul>
      <p>Around these I&rsquo;ve delivered work on Finacle core banking, trade finance, SWIFT payments, AML/CFT, and mobile and internet banking. I directed 7+ vendor teams, delivered to stakeholders in 15+ countries, and I handle the security audits, VA/PT closure and business-continuity drills for my systems.</p>
      <p class="note">I&rsquo;ve named only the systems that are already on my public profile. I don&rsquo;t publish their code or their design.</p>
    </div>
  </section>

  <section class="ch" id="path" data-chapter="path" data-side="left">
    <div class="ch__text">
      <h2>14 years in enterprise software.</h2>
      <p>I&rsquo;ve spent ten of them in banking at SBI. Before that I implemented a pricing platform for Barclays Bank UK and built EDI integrations for Amazon and ASML.</p>
      <ol class="roles" reversed>
${experience.map((r) => `        <li><span class="when">${e(r.period)}</span><b>${e(r.title)}</b>, ${e(r.org)}<br>${e(r.line)}</li>`).join('\n')}
      </ol>
      <dl class="tiers tiers--stack">
${skills.filter((g) => g.group !== 'Agentic engineering').map((g) => `        <div><dt>${e(g.group)}</dt><dd>${g.items.map(e).join(', ')}</dd></div>`).join('\n')}
      </dl>
      <p>I studied ${e(education[0].degree.replace('B.E. ', ''))} at ${e(education[0].school)} and graduated in ${e(education[0].period.split(' ').pop())}. My <a href="resume.html">résumé</a> has the rest.</p>
    </div>
  </section>

  <section class="ch" id="method" data-chapter="method" data-side="left">
    <div class="ch__text">
      <h2>How I build: spec first, test first, then agents.</h2>
      <p>This is agentic engineering as I practise it. AI agents write the code. I set the intent before they start, automated reviewers and tests check every change, and I decide what merges. I&rsquo;ve put ${n(ev.pullRequestsByAgent)} pull requests through these five steps.</p>
      <ol class="steps">
        <li><b>Spec.</b> Spec-driven development: I write down the problem, the constraints and how I&rsquo;ll know it&rsquo;s done. No code yet.</li>
        <li><b>Plan.</b> I break the spec into tasks small enough for one agent to finish and test. I&rsquo;ve written ${n(ev.specsAndPlans)} specs and plans so far.</li>
        <li><b>Build.</b> Test-driven development: each task starts with a failing test or check that I set, and an agent writes code until it passes.</li>
        <li><b>Review.</b> Two AI reviewers run in parallel, one for code and one for security, next to secret, static-analysis and dependency scanners. Anything rated medium or higher goes back to build.</li>
        <li><b>Verify.</b> The build and the tests run again before I merge.</li>
      </ol>
      <p class="in-room">The marble run above my desk is this pipeline.<span class="in-motion"> Watch the fourth gate: sometimes it turns amber and sends a marble back.</span></p>
    </div>
  </section>

  <section class="ch" id="agents" data-chapter="agents" data-side="right">
    <div class="ch__text">
      <h2>I orchestrate teams of agents and pick a model for every task.</h2>
      <p>For each piece of work I decide how many agents it needs, which model each one runs and what check it has to pass.</p>
      <dl class="tiers">
        <div><dt>Scouts</dt><dd>Haiku. I use it to search the codebase and fetch context.</dd></div>
        <div><dt>Workers</dt><dd>Sonnet. It implements the tasks in a plan.</dd></div>
        <div><dt>Reviewers</dt><dd>Opus. It does code review, security review and architecture.</dd></div>
      </dl>
      <p>I start with the smallest thing that works: one tool call, then parallel calls, then one subagent, then several, then a scripted workflow. If a long run stops halfway, I resume it from git and the open pull request.</p>
      <p>I&rsquo;ve used Claude Code since it was released in 2025, and Cursor, Windsurf, Antigravity, Gemini CLI, Jules and Copilot before and alongside it.</p>
      <p>Outside the bank I&rsquo;ve built two LLM systems of my own:</p>
      <ul class="works">
${projects.map((x) => `        <li><b>${e(x.name)}</b><br>${e(x.text.replace(/^Built /, 'I built '))}</li>`).join('\n')}
      </ul>
    </div>
  </section>

  <section class="ch" id="records" data-chapter="records" data-side="left">
    <div class="ch__text">
      <h2>I&rsquo;ve written ${ev.decisionRecords} decision records and ${n(ev.specsAndPlans)} specs and plans.</h2>
      <p>When I choose a database, a framework or a service boundary, I write an architecture decision record: the options, my choice and the reason. There are ${ev.decisionRecords} so far.<span class="in-room"> The bookcase next to this text holds one numbered volume for each of them, 01 to ${ev.decisionRecords}.</span></p>
      <p>Context engineering works the same way. My instructions to the agents live in the repositories: ${n(ev.ruleFiles)} rule files, plus project guides, hooks, custom subagents, skills and commands. When I change a rule, it is a commit and it gets reviewed like code.</p>
      <p>All of it lives in ${ev.repositories} repositories. ${ev.privateRepositories} are private, and agents have committed to ${ev.repositoriesWithAgentCommits} of them.<span class="in-room"> They are the ${ev.repositories} boxes on the bottom shelf: locked when private, tagged green where an agent has worked.</span></p>
      ${ledger([
        ['Architecture decision records', n(ev.decisionRecords)],
        ['Specs and implementation plans', n(ev.specsAndPlans)],
        ['Rule files under version control', n(ev.ruleFiles)],
      ])}
    </div>
  </section>

  <section class="ch" id="evidence" data-chapter="evidence" data-side="left">
    <div class="ch__text">
      <h2>Two years of agentic engineering, in numbers.</h2>
      <p>Between 21 December 2024 and 21 December 2026 I made ${n(ev.commits)} commits across ${ev.repositories} repositories and merged ${n(ev.pullRequestsMerged)} pull requests. ${n(ev.agentCoauthoredCommits)} of those commits were co-authored by Claude.</p>
      ${ledger([
        ['Commits', n(ev.commits)],
        ['Co-authored with an AI agent', `${n(ev.agentCoauthoredCommits)} <span>(${ev.agentSharePercent}%)</span>`],
        ['Pull requests I opened', n(ev.pullRequestsOpened)],
        ['Pull requests merged', n(ev.pullRequestsMerged)],
        ['Repositories', `${ev.repositories} <span>(${ev.privateRepositories} private)</span>`],
        ['Days I committed, past twelve months', n(ev.activeDays2026)],
      ])}
      <p>My busiest month was ${peakName}: ${n(peak.commits)} commits, ${n(peak.agent)} of them with an agent.</p>
      <p class="note">These figures cover my GitHub account only. Most of my earlier work with these tools isn&rsquo;t marked as co-authored, so it isn&rsquo;t counted. ${ev.privateRepositories} of the ${ev.repositories} repositories are private, so I show totals and no code.</p>
    </div>
  </section>

  <section class="ch ch--last" id="contact" data-chapter="contact" data-side="right">
    <div class="ch__text">
      <h2>Write to me.</h2>
      <p>Email is the fastest way to reach me. I&rsquo;m in Navi Mumbai, on India Standard Time.</p>
      <ul class="links">
        <li><span>Email</span><a href="mailto:${e(person.email)}">${e(person.email)}</a></li>
        <li><span>LinkedIn</span><a href="https://${e(person.linkedin)}" rel="me">${e(person.linkedin)}</a></li>
        <li><span>GitHub</span><a href="https://${e(person.github)}" rel="me">${e(person.github)}</a></li>
        <li><span>Résumé</span><span class="links__set"><a href="resume.html">Read online</a> <a href="assets/resume/Devanand-K-Resume.pdf" download>Download PDF</a></span></li>
      </ul>
      <footer class="colophon">
        <p>I measured these figures on ${measured}. The room is drawn live with three.js. The chair, the plant and the surface textures are CC0 assets from Poly Haven, and the typefaces are Archivo and Literata. No trackers, no cookies. <a href="credits.html">Credits and licences</a>.</p>
      </footer>
    </div>
  </section>
</main>

<nav class="timeline" aria-label="Chapters">
  <ol>
${chapters.map((c, i) => `    <li><a href="#${c.id}" data-go="${c.key}"><span class="n">${i + 1}</span><span class="t">${c.label}</span></a></li>`).join('\n')}
  </ol>
  <span class="timeline__mark"></span>
</nav>
<p class="loading" role="status" hidden></p>

<script>${controls}</script>
<script type="module" src="assets/js/site.js" onerror="document.documentElement.dataset.mode='lite'"></script>
<script>${watchdog}</script>
</body>
</html>
`;

/* ----------------------------------------------------------------- résumé */
const resume = `${head({
  title: `Résumé · ${person.name}`,
  description: `Résumé of ${person.name}: ${person.headline}. ${experience[0].title} at ${experience[0].org}.`,
  url: `${site}resume.html`, room: false,
})}
</head>
<body class="doc">
<a class="skip" href="#resume">Skip to résumé</a>
<header class="bar">
  <a class="bar__name" href="./">${e(person.name)}</a>
  ${tools('<a class="bar__link" href="./">The room</a>')}
  </div>
</header>

<main class="resume" id="resume">
  <header class="resume__head">
    <h1>${e(person.name)}</h1>
    <p class="resume__title">${e(person.headline)}</p>
    <p class="resume__contact">${e(person.location)} <span>·</span> <a href="mailto:${e(person.email)}">${e(person.email)}</a> <span>·</span> <a href="https://${e(person.linkedin)}">${e(person.linkedin)}</a> <span>·</span> <a href="https://${e(person.github)}">${e(person.github)}</a></p>
    <p class="actions"><a class="btn" href="assets/resume/Devanand-K-Resume.pdf" download>Download PDF</a> <button type="button" class="btn btn--quiet" data-print hidden>Print</button></p>
  </header>

  <section>
    <h2>Professional summary</h2>
    <p>${e(person.summary)}</p>
  </section>

  <section>
    <h2>Core skills</h2>
    <dl class="skills">
${skills.map((s) => `      <div><dt>${e(s.group)}</dt><dd>${s.items.map(e).join(', ')}</dd></div>`).join('\n')}
    </dl>
  </section>

  <section>
    <h2>Professional experience</h2>
${experience.map((r) => `    <article class="job">
      <h3>${e(r.title)}</h3>
      <p class="job__meta"><span>${e(r.org)}, ${e(r.location)}</span> <span>${e(r.period)}</span></p>
      <ul>
${r.bullets.map((b) => `        <li>${e(b)}</li>`).join('\n')}
      </ul>
    </article>`).join('\n')}
  </section>

  <section>
    <h2>${e(aiSdlc.title)}</h2>
    <ul>
${aiSdlc.bullets.map((b) => `      <li>${e(b)}</li>`).join('\n')}
    </ul>
  </section>

  <section>
    <h2>Selected projects</h2>
${projects.map((p) => `    <article class="job">
      <h3>${e(p.name)}</h3>
      <p class="job__meta"><span>${e(p.kind)}</span></p>
      <p>${e(p.text)}</p>
    </article>`).join('\n')}
  </section>

  <section>
    <h2>Education</h2>
${education.map((x) => `    <p><b>${e(x.degree)}</b><br>${e(x.school)}, ${e(x.period)}</p>`).join('\n')}
  </section>

  <section>
    <h2>Certifications</h2>
    <ul>
${certifications.map((c) => `      <li>${e(c)}</li>`).join('\n')}
    </ul>
  </section>

  <section>
    <h2>Languages</h2>
    <p>${languages.map((l) => `${e(l.name)} (${e(l.level)})`).join(', ')}</p>
  </section>

  <footer class="colophon"><p>I measured these figures on ${measured} from my git history and pull requests. <a href="./#evidence">How I counted them</a>.</p></footer>
</main>
<script>${controls}</script>
</body>
</html>
`;

/* ------------------------------------------------------- small pages */
const small = ({ title, description, url, body, base = '' }) => `${head({ title, description, url, room: false }).replace('<meta charset="utf-8">', `<meta charset="utf-8">${base}`)}
</head>
<body class="doc">
<a class="skip" href="#page">Skip to content</a>
<header class="bar">
  <a class="bar__name" href="./">${e(person.name)}</a>
  ${tools('<a class="bar__link" href="resume.html">Résumé</a>')}
  </div>
</header>
<main class="page" id="page">
${body}
</main>
<script>${controls}</script>
</body>
</html>
`;

const credits = small({
  title: `Credits · ${person.name}`,
  description: 'Software, 3D assets and typefaces used on this site, with their licences.',
  url: `${site}credits.html`,
  body: `  <h1>Credits</h1>
  <p>I built this site with Claude Code, the same way I build everything else on it. Everything it loads is served from this domain.</p>
  <h2>Software</h2>
  <ul>
    <li><a href="https://threejs.org/">three.js</a> r188, MIT licence. The licence text is at <a href="assets/lib/THREE-LICENSE.txt">assets/lib/THREE-LICENSE.txt</a>.</li>
  </ul>
  <h2>3D models and textures</h2>
  <ul>
    <li>Modern Arm Chair 01 and Potted Plant 04, from <a href="https://polyhaven.com/">Poly Haven</a>, CC0.</li>
    <li>Herringbone Parquet, Oak Veneer 01, Painted Plaster Wall, Poly Wool Herringbone and Brown Leather textures, from Poly Haven, CC0.</li>
    <li>Every other object in the room (the desk, the marble run, the orrery, the scale model, the books, the lamp) is built in code for this site.</li>
  </ul>
  <h2>Typefaces</h2>
  <ul>
    <li>Archivo, by Omnibus-Type, SIL Open Font Licence 1.1 (<a href="assets/fonts/Archivo-LICENSE.txt">licence</a>).</li>
    <li>Literata, by TypeTogether, SIL Open Font Licence 1.1 (<a href="assets/fonts/Literata-LICENSE.txt">licence</a>).</li>
  </ul>
  <h2>Images</h2>
  <ul>
    <li>The still images of the room, including the link preview card, are renders of this site&rsquo;s own 3D scene.</li>
  </ul>
  <h2>Figures</h2>
  <p>I measured the commit, pull-request and document counts on ${measured} from my git history and repository contents. <a href="./#evidence">How I counted them</a>.</p>`,
});

const notFound = small({
  title: `Page not found · ${person.name}`,
  description: 'That page is not here.',
  url: site, base: '\n<base href="/">\n<meta name="robots" content="noindex">',
  body: `  <h1>That page isn&rsquo;t in the room.</h1>
  <p>The address may be old; this site was rebuilt in December 2026.</p>
  <p class="actions"><a class="btn" href="./">Go to the room</a> <a class="btn btn--quiet" href="resume.html">View résumé</a></p>`,
});

fs.writeFileSync(path.join(root, 'credits.html'), credits);
fs.writeFileSync(path.join(root, '404.html'), notFound);
fs.writeFileSync(path.join(root, 'index.html'), index);
fs.writeFileSync(path.join(root, 'resume.html'), resume);
console.log(`index.html ${index.length} bytes, resume.html ${resume.length} bytes`);
