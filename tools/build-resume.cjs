#!/usr/bin/env node
/*
 * Builds the ATS-ready résumé from content/profile.json.
 *
 *   npm run build:resume        (from tools/)
 *
 * Writes .local/resume/Devanand-K-Resume.docx (not published), then converts it to
 * assets/resume/Devanand-K-Resume.pdf with LibreOffice so the two always match.
 *
 * ATS rules this file keeps: A4, one column, one font (Arial), 11 pt body,
 * 0.75 in margins, real Word headings, real list bullets, no tables, text
 * boxes, images, headers or footers.
 *
 * Environment overrides:
 *   SOFFICE=/path/to/soffice    use a specific LibreOffice binary or wrapper
 *   RESUME_SKIP_PDF=1           write the .docx only
 */
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  LevelFormat,
  Packer,
  Paragraph,
  TextRun,
} = require('docx');

const ROOT = path.resolve(__dirname, '..');
const SOURCE = path.join(ROOT, 'content', 'profile.json');
const OUT_DIR = path.join(ROOT, 'assets', 'resume');
// The editable .docx is kept out of the published site (.local/ is gitignored); only the PDF is served.
const DOCX_DIR = path.join(ROOT, '.local', 'resume');
const DOCX_PATH = path.join(DOCX_DIR, 'Devanand-K-Resume.docx');
const PDF_PATH = path.join(OUT_DIR, 'Devanand-K-Resume.pdf');

const FONT = 'Arial';
const BODY = 22; // half-points: 11 pt
const INK = '000000';
const ACCENT = '1F3A34'; // dark green, section headings only
const MARGIN = 1080; // twips: 0.75 in
const TARGET_PAGES = 2;

// Vertical spacing in twips (20 = 1 pt). Tightened to hold two pages; type and margins are not.
const GAP = {
  item: 20, // after a bullet, a skills line or a project paragraph
  entry: 100, // before the second and later jobs
  project: 70, // before the second and later projects
  headingBefore: 160,
  headingAfter: 60,
};

/*
 * Length cuts. The résumé must fit two pages at 11 pt with 0.75 in margins,
 * so content is trimmed here, in this order, and never in profile.json.
 * Switch a cut off to restore the text, then rebuild and check the page count.
 */
const CUTS = {
  // (1) Drop the "Engineering tooling" entry from Selected Projects.
  dropEngineeringToolingProject: false,
  // (2) Drop the last AI-SDLC bullet (tools evaluated during 2025).
  dropToolsEvaluatedBullet: false,
  // (3) Merge bullets 2 and 3 of the SBI "Assistant Manager (Systems)" role.
  mergeAssistantManagerBullets: false,
  // (4) Last resort: names removed from the Languages and Certifications lists.
  dropLanguages: [],
  dropCertifications: [],
};

// Shows person.headline as a bold line under the name. Costs one line.
const SHOW_HEADLINE = true;

const MERGED_ASSISTANT_MANAGER_BULLET =
  'Directed development by 7+ IT service provider teams and delivered work on Finacle core banking, ' +
  'trade finance, SWIFT payments, AML/CFT, and mobile and internet banking.';

// Removes the items that match, and says so when a cut no longer matches
// anything (the wording in profile.json changed), so a cut never fails silently.
function without(list, matches, label) {
  const kept = list.filter((item) => !matches(item));
  if (kept.length === list.length) console.warn(`  WARNING: cut "${label}" matched nothing in profile.json`);
  return kept;
}

function applyCuts(profile) {
  const p = structuredClone(profile);

  if (CUTS.dropEngineeringToolingProject) {
    p.projects = without(p.projects, (project) => project.name === 'Engineering tooling', 'Engineering tooling');
  }

  if (CUTS.dropToolsEvaluatedBullet) {
    p.aiSdlc.bullets = without(p.aiSdlc.bullets, (text) => text.startsWith('Adopted Claude Code'), 'tools evaluated');
  }

  if (CUTS.mergeAssistantManagerBullets) {
    const job = p.experience.find((entry) => entry.title === 'Assistant Manager (Systems)');
    if (job && job.bullets.length === 3) {
      job.bullets = [job.bullets[0], MERGED_ASSISTANT_MANAGER_BULLET];
    } else {
      console.warn('  WARNING: cut "merge Assistant Manager bullets" did not apply (role or bullet count changed)');
    }
  }

  for (const name of CUTS.dropLanguages) {
    p.languages = without(p.languages, (language) => language.name === name, `language ${name}`);
  }
  for (const name of CUTS.dropCertifications) {
    p.certifications = without(p.certifications, (text) => text === name, `certification ${name}`);
  }

  return p;
}

/* ---------- paragraph helpers ---------- */

const run = (text, options = {}) => new TextRun({ text, font: FONT, size: BODY, color: INK, ...options });

const para = (children, options = {}) =>
  new Paragraph({ children: Array.isArray(children) ? children : [run(children)], ...options });

const sectionHeading = (text) =>
  new Paragraph({
    heading: HeadingLevel.HEADING_1,
    children: [new TextRun({ text })],
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: ACCENT, space: 2 } },
  });

const bullet = (text, options = {}) =>
  new Paragraph({
    children: [run(text)],
    numbering: { reference: 'resume-bullets', level: 0 },
    spacing: { before: 0, after: GAP.item },
    ...options,
  });

const link = (text, url) => new ExternalHyperlink({ link: url, children: [run(text)] });

/* ---------- sections ---------- */

function header(person) {
  const sep = () => run(' | ');
  return [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: person.name })] }),
    ...(SHOW_HEADLINE ? [para([run(person.headline, { bold: true })], { spacing: { before: 0, after: 40 } })] : []),
    para(
      [
        run(person.location),
        sep(),
        link(person.email, `mailto:${person.email}`),
        sep(),
        link(person.linkedin, `https://${person.linkedin}`),
        sep(),
        link(person.github, `https://${person.github}`),
        sep(),
        link(person.website, `https://${person.website}`),
      ],
      { spacing: { before: 0, after: 0 } },
    ),
  ];
}

function summary(person) {
  return [sectionHeading('Professional Summary'), para(person.summary, { spacing: { before: 0, after: 0 } })];
}

function aiSdlc(section) {
  return [sectionHeading(section.title), ...section.bullets.map((text) => bullet(text))];
}

function skills(groups) {
  return [
    sectionHeading('Core Skills'),
    ...groups.map((group) =>
      para([run(`${group.group}: `, { bold: true }), run(group.items.join(', '))], {
        spacing: { before: 0, after: GAP.item },
      }),
    ),
  ];
}

function experience(jobs) {
  const out = [sectionHeading('Professional Experience')];
  jobs.forEach((job, index) => {
    out.push(
      para([run(job.title, { bold: true })], {
        keepNext: true,
        spacing: { before: index === 0 ? 0 : GAP.entry, after: 0 },
      }),
      para(`${job.org}, ${job.location} | ${job.period}`, {
        keepNext: true,
        spacing: { before: 0, after: GAP.item },
      }),
      ...job.bullets.map((text) => bullet(text)),
    );
  });
  return out;
}

function projects(items) {
  const out = [sectionHeading('Selected Projects')];
  items.forEach((project, index) => {
    out.push(
      para([run(`${project.name} (${project.kind})`, { bold: true })], {
        keepNext: true,
        spacing: { before: index === 0 ? 0 : GAP.project, after: 0 },
      }),
      para(project.text, { spacing: { before: 0, after: GAP.item } }),
    );
  });
  return out;
}

function education(items) {
  const out = [sectionHeading('Education')];
  items.forEach((item) => {
    out.push(
      para([run(item.degree, { bold: true })], { keepNext: true, spacing: { before: 0, after: 0 } }),
      para(`${item.school} | ${item.period}`, { spacing: { before: 0, after: 0 } }),
    );
  });
  return out;
}

function certifications(items) {
  return [sectionHeading('Certifications'), ...items.map((text) => bullet(text))];
}

function languages(items) {
  const line = items.map((item) => `${item.name} (${item.level})`).join(', ');
  return [sectionHeading('Languages'), para(line, { spacing: { before: 0, after: 0 } })];
}

/* ---------- document ---------- */

function buildDocument(profile) {
  const { person } = profile;
  return new Document({
    title: `${person.name} - Resume`,
    creator: person.name,
    lastModifiedBy: person.name,
    subject: person.headline,
    description: `Resume of ${person.name}, ${person.headline}. ${person.location}.`,
    styles: {
      default: {
        document: {
          run: { font: FONT, size: BODY, color: INK, language: { value: 'en-GB' } },
          paragraph: { spacing: { before: 0, after: 60, line: 240 }, widowControl: true },
        },
        title: {
          run: { font: FONT, size: 40, bold: true, color: INK },
          paragraph: { alignment: AlignmentType.LEFT, spacing: { before: 0, after: 20 }, keepNext: true },
        },
        heading1: {
          run: { font: FONT, size: 24, bold: true, color: ACCENT },
          paragraph: { spacing: { before: GAP.headingBefore, after: GAP.headingAfter }, keepNext: true },
        },
        listParagraph: {
          run: { font: FONT, size: BODY, color: INK },
        },
      },
    },
    numbering: {
      config: [
        {
          reference: 'resume-bullets',
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: '\u2022',
              alignment: AlignmentType.LEFT,
              style: {
                run: { font: FONT },
                paragraph: { indent: { left: 300, hanging: 200 } },
              },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 }, // A4
            margin: { top: MARGIN, right: MARGIN, bottom: MARGIN, left: MARGIN },
          },
        },
        children: [
          ...header(person),
          ...summary(person),
          ...skills(profile.skills),
          ...experience(profile.experience),
          ...aiSdlc(profile.aiSdlc),
          ...projects(profile.projects),
          ...education(profile.education),
          ...certifications(profile.certifications),
          ...languages(profile.languages),
        ],
      },
    ],
  });
}

/* ---------- PDF conversion ---------- */

function hasCommand(command) {
  const probe = spawnSync(command, ['--version'], { stdio: 'ignore' });
  return !probe.error;
}

// JSZip writes explicit folder entries ("word/", "_rels/"); some strict readers
// reject them, so they are removed before conversion. Skipped if zip is missing.
function dropZipFolderEntries(file) {
  const result = spawnSync('zip', ['-d', file, '*/'], { stdio: 'ignore' });
  if (result.error) console.warn('  note: `zip` not found, folder entries left in the .docx');
}

function findSoffice() {
  if (process.env.SOFFICE) return process.env.SOFFICE;
  return ['soffice', 'libreoffice'].find(hasCommand) || null;
}

function convertToPdf(docxPath, outDir) {
  const soffice = findSoffice();
  if (!soffice) {
    console.warn(
      '\nLibreOffice was not found, so the PDF was NOT rebuilt.\n' +
        'Install LibreOffice (`soffice` on PATH) or set SOFFICE=/path/to/soffice, then run this again.\n' +
        `The .docx is up to date: ${docxPath}`,
    );
    return false;
  }

  // A private profile directory lets this run while LibreOffice is open elsewhere.
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'resume-soffice-'));
  const isPython = soffice.endsWith('.py');
  const command = isPython ? 'python3' : soffice;
  const args = [
    ...(isPython ? [soffice] : [`-env:UserInstallation=file://${profileDir}`]),
    '--headless',
    '--convert-to',
    'pdf',
    '--outdir',
    outDir,
    docxPath,
  ];

  const startedAt = Date.now();
  const result = spawnSync(command, args, { encoding: 'utf8', timeout: 180000 });
  fs.rmSync(profileDir, { recursive: true, force: true });

  const pdfPath = path.join(outDir, `${path.basename(docxPath, '.docx')}.pdf`);
  const fresh = fs.existsSync(pdfPath) && fs.statSync(pdfPath).mtimeMs >= startedAt - 2000;
  if (result.error && result.error.code === 'ENOENT') {
    console.warn(
      `\n\`${command}\` could not be started, so the PDF was NOT rebuilt.\n` +
        'Install LibreOffice or point SOFFICE at a working binary, then run this again.',
    );
    return false;
  }
  if (result.error || result.status !== 0 || !fresh) {
    console.warn(
      '\nLibreOffice ran but the PDF was NOT rebuilt.\n' +
        `  command: ${command} ${args.join(' ')}\n` +
        `  status:  ${result.error ? result.error.message : result.status}\n` +
        `  output:  ${(result.stderr || result.stdout || '').trim() || '(none)'}`,
    );
    return false;
  }
  return true;
}

function pdfPageCount(pdfPath) {
  const result = spawnSync('pdfinfo', [pdfPath], { encoding: 'utf8' });
  if (result.error || result.status !== 0) return null;
  const match = /^Pages:\s+(\d+)/m.exec(result.stdout);
  return match ? Number(match[1]) : null;
}

/* ---------- main ---------- */

async function main() {
  const profile = applyCuts(JSON.parse(fs.readFileSync(SOURCE, 'utf8')));

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(DOCX_DIR, { recursive: true });
  fs.writeFileSync(DOCX_PATH, await Packer.toBuffer(buildDocument(profile)));
  dropZipFolderEntries(DOCX_PATH);
  console.log(`wrote ${path.relative(ROOT, DOCX_PATH)}`);

  const activeCuts = Object.entries(CUTS)
    .filter(([, value]) => (Array.isArray(value) ? value.length > 0 : value))
    .map(([key, value]) => (Array.isArray(value) ? `${key} (${value.join('; ')})` : key));
  console.log(`  length cuts applied: ${activeCuts.length ? activeCuts.join(', ') : 'none'}`);

  if (process.env.RESUME_SKIP_PDF) {
    console.log('  RESUME_SKIP_PDF is set, PDF not rebuilt');
    return;
  }

  if (!convertToPdf(DOCX_PATH, OUT_DIR)) {
    process.exitCode = 1;
    return;
  }
  console.log(`wrote ${path.relative(ROOT, PDF_PATH)}`);

  const pages = pdfPageCount(PDF_PATH);
  if (pages === null) {
    console.log('  page count not checked (`pdfinfo` not found)');
  } else if (pages === TARGET_PAGES) {
    console.log(`  ${pages} pages`);
  } else {
    console.warn(`  WARNING: ${pages} page(s), target is ${TARGET_PAGES}. Adjust CUTS in tools/build-resume.cjs.`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
