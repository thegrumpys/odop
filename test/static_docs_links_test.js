const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdtempSync, readdirSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const cheerio = require('cheerio');
const { marked } = require('marked');

const pagesSite = new URL('https://thegrumpys.github.io/odop/');
const clientSite = new URL('https://odop.springdesignsoftware.org/docs/');

function renderPage(source, markdown) {
  const $ = cheerio.load(markdown ? marked.parse(source) : source);
  if (markdown) {
    // Match the default heading IDs for plain Markdown headings in GitHub Pages.
    const headingCounts = new Map();
    $('h1, h2, h3, h4, h5, h6').not('[id]').each((_, heading) => {
      const element = $(heading);
      const slug = element.text().toLowerCase().replace(/[^a-z0-9 -]/g, '')
        .replace(/^[^a-z]+/, '').replace(/ /g, '-') || 'section';
      const count = headingCounts.get(slug) ?? 0;
      headingCounts.set(slug, count + 1);
      element.attr('id', count ? `${slug}-${count}` : slug);
    });
  }
  return $;
}

function findBrokenLinks(directory, site) {
  const files = new Map();
  const pages = new Map();
  for (const entry of readdirSync(directory, { recursive: true, withFileTypes: true })) {
    const filename = path.join(entry.parentPath, entry.name);
    const source = path.relative(directory, filename).split(path.sep).join('/');
    if (!entry.isFile() || source.split('/').some(part => /^[._]/.test(part))) {
      continue;
    }

    const markdown = source.endsWith('.md');
    const output = markdown ? source.replace(/\.md$/, '.html') : source;
    files.set(output, source);
    if (markdown || output.endsWith('.html')) {
      const contents = readFileSync(filename, 'utf8').replace(/^---\r?\n[\s\S]*?\r?\n---\s*/, '');
      const $ = renderPage(contents, markdown);
      const anchors = new Set($('[id], a[name]').toArray().flatMap(element => [
        $(element).attr('id'), $(element).attr('name')
      ]));
      pages.set(output, { $, anchors });
    }
  }
  assert.ok(pages.size > 0, `No docs pages found in ${directory}`);

  const problems = [];
  for (const [output, { $ }] of pages) {
    const base = new URL(output.split('/').map(encodeURIComponent).join('/'), site);
    $('[href], [src]').each((_, element) => {
      for (const attribute of ['href', 'src']) {
        const link = $(element).attr(attribute);
        if (!link) continue;

        let problem;
        try {
          const url = new URL(link, base);
          if (!['http:', 'https:'].includes(url.protocol) || url.hostname !== site.hostname) continue;

          const siteRoot = url.pathname === site.pathname.slice(0, -1);
          if (!siteRoot && !url.pathname.startsWith(site.pathname)) continue;
          const target = siteRoot ? '' : decodeURIComponent(url.pathname.slice(site.pathname.length));
          const index = `${target.replace(/\/$/, '')}/index.html`.replace(/^\//, '');
          const destination = files.has(target) ? target : index;
          const fragment = decodeURIComponent(url.hash.slice(1));
          if (!files.has(destination)) {
            problem = 'missing file';
          } else if (fragment && fragment.toLowerCase() !== 'top' && pages.has(destination) &&
            !pages.get(destination).anchors.has(fragment)) {
            problem = 'missing anchor';
          }
        } catch (error) {
          if (!(error instanceof TypeError || error instanceof URIError)) throw error;
          problem = 'invalid URL';
        }
        if (problem) problems.push(`${files.get(output)}: ${link} (${problem})`);
      }
    });
  }
  return problems.sort();
}

describe('Static docs links', function () {
  it('resolves local links and anchors in docs/', function () {
    const problems = findBrokenLinks(path.join(__dirname, '../docs'), pagesSite);
    assert.ok(problems.length === 0, `Broken docs links:\n${problems.join('\n')}`);
  });

  it('resolves local links and anchors in client/docs/', function () {
    this.timeout(10000);
    const temp = mkdtempSync(path.join(tmpdir(), 'odop-docs-'));
    const source = path.join(__dirname, '../client/docs');
    const output = path.join(temp, 'docs');
    try {
      execFileSync(process.execPath, [require.resolve('harp/bin/harp'), source, output, '--silent']);
      const problems = findBrokenLinks(output, clientSite);
      assert.ok(problems.length === 0, `Broken client docs links:\n${problems.join('\n')}`);
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  });

  it('reports missing files, case mismatches and missing anchors', function () {
    const fixtures = path.join(__dirname, 'fixtures/static-docs-links');
    assert.deepEqual(findBrokenLinks(fixtures, pagesSite), [
      'index.md: #relhist (missing anchor)',
      'index.md: /odop/missing.css (missing file)',
      'index.md: Guide.html (missing file)',
      'index.md: guide.html#missing (missing anchor)'
    ]);
  });
});
