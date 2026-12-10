// Builds stats cards (dark + light) from PUBLIC data only. No dependencies.
// Usage: GITHUB_TOKEN=... node scripts/stats.mjs <out-dir>
import { mkdirSync, writeFileSync } from "node:fs";
const USER = "RaduIchiro";
const OUT = process.argv[2] ?? "out";
const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error("GITHUB_TOKEN is missing");
const q = `query($login:String!){user(login:$login){
  createdAt
  contributionsCollection{ totalCommitContributions totalPullRequestContributions restrictedContributionsCount contributionCalendar{ totalContributions } }
  repositories(first:100, privacy:PUBLIC, ownerAffiliations:OWNER, isFork:false){
    totalCount nodes{ name stargazerCount languages(first:10, orderBy:{field:SIZE,direction:DESC}){ edges{ size node{ name color } } } } }
}}`;
const res = await fetch("https://api.github.com/graphql", {
  method: "POST", headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json", "User-Agent": "profile-stats" },
  body: JSON.stringify({ query: q, variables: { login: USER } }) });
const json = await res.json();
if (json.errors) throw new Error(JSON.stringify(json.errors));
const u = json.data.user;
const repos = u.repositories.nodes.filter((r) => r.name !== USER);
const c = u.contributionsCollection;
const stars = repos.reduce((s, r) => s + r.stargazerCount, 0);
const langs = new Map();
for (const r of repos) for (const e of r.languages.edges) {
  const l = langs.get(e.node.name) ?? { size: 0, color: e.node.color ?? "#888" };
  l.size += e.size; langs.set(e.node.name, l);
}
const total = [...langs.values()].reduce((s, l) => s + l.size, 0) || 1;
const top = [...langs.entries()].sort((a, b) => b[1].size - a[1].size).slice(0, 5);
const themes = {
  dark: { bg: "#050a08", border: "#16241d", fg: "#f3f5f3", muted: "#8a968f", ac: "#34d399", track: "#12201a" },
  light: { bg: "#f8faf8", border: "#dfe6e1", fg: "#0b1510", muted: "#5b6660", ac: "#059669", track: "#e6ece8" },
};
const font = `-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',Helvetica,Arial,sans-serif`;
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
const card = (t, title, body, h) => `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="${h}" viewBox="0 0 420 ${h}">
<style>text{font-family:${font}} .in{opacity:0;animation:f .6s ease-out forwards} @keyframes f{to{opacity:1}} @keyframes g{from{transform:scaleX(0)}} .bar{transform-origin:left;transform-box:fill-box;animation:g 1s ease-out} @media (prefers-reduced-motion:reduce){.in{animation:none;opacity:1}.bar{animation:none}}</style>
<rect x=".5" y=".5" width="419" height="${h - 1}" rx="14" fill="${t.bg}" stroke="${t.border}"/>
<text x="24" y="38" font-size="15" font-weight="600" fill="${t.ac}" letter-spacing="1.5">${esc(title)}</text>${body}</svg>`;
mkdirSync(OUT, { recursive: true });
for (const [name, t] of Object.entries(themes)) {
  const rows = [
    ["Contributions (last 12 months)", c.contributionCalendar.totalContributions],
    ["Commits (last 12 months)", c.totalCommitContributions + c.restrictedContributionsCount],
    ["Public repositories", repos.length],
    ["Stars earned", stars],
  ];
  const statsBody = rows.map(([k, v], i) => `<g class="in" style="animation-delay:${0.15 * i}s"><text x="24" y="${78 + i * 32}" font-size="14" fill="${t.muted}">${esc(k)}</text><text x="396" y="${78 + i * 32}" font-size="16" font-weight="700" fill="${t.fg}" text-anchor="end">${v}</text></g>`).join("");
  writeFileSync(`${OUT}/stats-${name}.svg`, card(t, "GITHUB ACTIVITY", statsBody, 200));
  const langBody = top.map(([n, l], i) => { const p = (l.size / total) * 100; const y = 70 + i * 26;
    return `<g class="in" style="animation-delay:${0.15 * i}s"><text x="24" y="${y + 5}" font-size="13" fill="${t.fg}">${esc(n)}</text><rect x="130" y="${y - 4}" width="210" height="8" rx="4" fill="${t.track}"/><rect class="bar" x="130" y="${y - 4}" width="${Math.max(4, 2.1 * p).toFixed(1)}" height="8" rx="4" fill="${l.color}"/><text x="396" y="${y + 5}" font-size="13" fill="${t.muted}" text-anchor="end">${p.toFixed(1)}%</text></g>`; }).join("");
  writeFileSync(`${OUT}/languages-${name}.svg`, card(t, "LANGUAGES (PUBLIC REPOS)", langBody, 200));
}
console.log("ok", { repos: repos.length, langs: top.map(([n]) => n) });
