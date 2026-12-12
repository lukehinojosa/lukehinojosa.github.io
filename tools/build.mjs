// Builds index.html and every projects/<slug>/index.html from _content/.
// Run after editing anything in _content/: node tools/build.mjs
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";

const ROOT = new URL("../", import.meta.url);
const SITE = "https://lukarbonite.dev";
const THREE = "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js";

const read = (path) => readFile(new URL(path, ROOT), "utf8");
const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const isExternal = (url) => url.startsWith("http");
const pageUrl = (project) => `/projects/${project.slug}/`;

function fill(template, values)
{
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) =>
  {
    if (!(key in values))
    {
      throw new Error(`The template uses {{${key}}}, which nothing fills in`);
    }
    return values[key];
  });
}

function link([label, url], className = "")
{
  const attributes = (className ? ` class="${className}"` : "") + (isExternal(url) || url.endsWith(".pdf") ? ' target="_blank" rel="noopener"' : "");
  return `<a${attributes} href="${esc(url)}">${esc(label)}</a>`;
}

function image(project, lazy)
{
  const { src, width, height, alt, fit } = project.image;
  const preview = project.video ? ` data-preview="${esc(project.video)}"` : "";
  const style = fit ? ` style="object-fit: ${fit}"` : "";
  return `<img src="${esc(src)}" alt="${esc(alt)}" width="${width}" height="${height}"${lazy ? ' loading="lazy"' : ""}${preview}${style}>`;
}

function featuredCard(project, index)
{
  const stats = project.stats.map(([value, label]) => `<li><b>${esc(value)}</b><span>${esc(label)}</span></li>`).join("\n          ");
  const actions = (project.actions ?? []).map((action) => link(action, "btn")).join("\n          ");
  return `    <article class="card"${project.anchor ? ` id="${project.anchor}"` : ""}>
      <div class="card-body">
        <div class="card-media">${image(project, index > 0)}</div>
        <div class="card-text">
          <h3><a class="card-link" href="${pageUrl(project)}">${esc(project.title)}</a></h3>
          <p class="card-kicker">${esc(project.kicker)}</p>
          <p>${project.card}</p>
          <ul class="card-stats" role="list">
          ${stats}
          </ul>
          <p class="card-tags">${esc(project.tags)}</p>
          <div class="card-actions">
          <span class="btn btn-solid" aria-hidden="true">See how it works</span>
          ${actions}
          </div>
        </div>
      </div>
    </article>`;
}

function smallCard(project)
{
  return `    <li class="mini"${project.anchor ? ` id="${project.anchor}"` : ""}>
      <div class="card-media">${image(project, true)}</div>
      <h4><a class="card-link" href="${pageUrl(project)}">${esc(project.title)}</a></h4>
      <p>${project.card}</p>
      <p class="card-tags">${esc(project.tags)}</p>
    </li>`;
}

function pagerLink(project, label, rel)
{
  return `<a rel="${rel}" href="${pageUrl(project)}"><span>${label}</span><strong>${esc(project.title)}</strong></a>`;
}

function projectPage(project, projects, body, template)
{
  const at = projects.indexOf(project);
  const previous = projects.at(at - 1);
  const next = projects[(at + 1) % projects.length];
  return fill(template, {
    title: esc(project.title),
    kicker: esc(project.kicker),
    rail: project.rail.map(([term, text]) => `<div><dt>${esc(term)}</dt><dd>${esc(text)}</dd></div>`).join("\n          "),
    links: project.links.map((entry) => link(entry)).join("\n          "),
    body: body.trim(),
    pager: `${pagerLink(previous, "Previous project", "prev")}\n    ${pagerLink(next, "Next project", "next")}`,
  });
}

const projects = JSON.parse(await read("_content/projects.json"));
const [layout, home, projectTemplate, about] = await Promise.all(["layout", "home", "project", "about"].map((name) => read(`_content/${name}.html`)));
const written = [];

async function writePage(path, values)
{
  const file = new URL(path, ROOT);
  await mkdir(new URL("./", file), { recursive: true });
  await writeFile(file, fill(layout, values));
  written.push(path);
}

await writePage("index.html", {
  title: "Luke Hinojosa",
  description: "Luke Hinojosa, game and systems programmer at Champlain College. A rocket simulator, a distributed AI engine, an air-defense simulation, and a Minecraft mod with 188,000+ downloads.",
  url: `${SITE}/`,
  image: `${SITE}/media/ds_salvo.webp`,
  main: fill(home, {
    featured: projects.filter((project) => project.featured).map(featuredCard).join("\n"),
    more: projects.filter((project) => !project.featured).map(smallCard).join("\n"),
    about: about.trim(),
  }),
  scripts: `<script type="importmap">
{
  "imports": { "three": "${THREE}" },
  "integrity": { "${THREE}": "sha384-IDC7sAMAIMB/TZ6dgKKPPAKZ2bXXXP8+FBMBC8cU319eBhKITx+PaalhfDkDNH28" }
}
</script>
<script src="/script.js"></script>
<script type="module" src="/hero-race.js"></script>`,
});

for (const project of projects)
{
  await writePage(`projects/${project.slug}/index.html`, {
    title: `${esc(project.title)} | Luke Hinojosa`,
    description: esc(project.description),
    url: `${SITE}${pageUrl(project)}`,
    image: `${SITE}${project.image.src}`,
    main: projectPage(project, projects, await read(`_content/projects/${project.slug}.html`), projectTemplate),
    scripts: '<script src="/script.js"></script>',
  });
}

const known = new Set(projects.map((project) => project.slug));
for (const folder of await readdir(new URL("projects/", ROOT)))
{
  if (!known.has(folder))
  {
    console.warn(`projects/${folder}/ is no longer in projects.json, so delete it if the project is gone`);
  }
}
console.log(`Built ${written.length} pages:\n${written.join("\n")}`);
