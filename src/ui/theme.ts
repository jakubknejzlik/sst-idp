import type { BrandConfig, ThemeColors } from "../config.js";

const LIGHT: ThemeColors = {
  background: "#f3f5f7", surface: "#ffffff", text: "#16202b", muted: "#5b6875",
  border: "#cfd7df", accent: "#1f5fbf", accentText: "#ffffff", danger: "#b3261e",
};

function variables(colors: Partial<ThemeColors>): string {
  return Object.entries(colors).map(([name, value]) => `--${name}:${value};`).join("");
}

export function stylesheet(brand: BrandConfig): string {
  const radius = brand.radius ?? 10;
  return `
:root{color-scheme:light;${variables({ ...LIGHT, ...brand.colors })}--radius:${radius}px;--control:${Math.round(radius * 0.7)}px}
${brand.darkColors ? `@media (prefers-color-scheme:dark){:root{color-scheme:dark;${variables(brand.darkColors)}}}` : ""}
*,*::before,*::after{box-sizing:border-box}
[hidden]{display:none!important}
body{margin:0;min-height:100dvh;display:grid;grid-template-rows:auto 1fr auto;background:var(--background);color:var(--text);font:16px/1.55 ${brand.fontFamily ?? "system-ui,sans-serif"};overflow-wrap:anywhere}
a{color:var(--accent)}
:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.top{padding:24px clamp(16px,5vw,48px);display:flex;justify-content:space-between;align-items:center;gap:16px}
.brand{font-size:20px;font-weight:700;color:var(--text);text-decoration:none}
.brand img{display:block;height:36px;max-width:200px}
.langs{display:flex;gap:12px;font-size:14px}
.langs [aria-current]{color:var(--muted);text-decoration:none}
main{width:min(100% - 32px,420px);margin:auto;padding:16px 0 48px}
main.wide{width:min(100% - 32px,620px)}
.panel{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);padding:clamp(20px,5vw,32px)}
.panel+.panel{margin-top:16px}
h1{margin:0 0 8px;font-size:26px;line-height:1.2}
h2{margin:0 0 4px;font-size:18px}
p{margin:0 0 16px}
.quiet{color:var(--muted)}
.field{display:block;margin:0 0 16px}
.field>span{display:block;margin-bottom:4px;font-size:14px;font-weight:600}
.field small{display:block;margin-top:4px;color:var(--muted)}
input{width:100%;min-height:44px;padding:8px 12px;font:inherit;color:inherit;background:var(--background);border:1px solid var(--border);border-radius:var(--control)}
button{width:100%;min-height:44px;padding:8px 16px;font:inherit;font-weight:600;cursor:pointer;border:1px solid var(--accent);border-radius:var(--control);background:var(--accent);color:var(--accentText)}
button.plain{background:transparent;border-color:var(--border);color:var(--text)}
button.danger{width:auto;background:transparent;border-color:transparent;color:var(--danger)}
button:disabled{opacity:.55;cursor:progress}
.stack{display:grid;gap:10px}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.between{margin:16px 0;text-align:center;font-size:14px;color:var(--muted)}
.links{display:flex;flex-wrap:wrap;gap:8px 20px;margin-top:20px;font-size:15px}
.note{margin:12px 0 16px;padding:10px 14px;border-left:4px solid var(--accent);background:var(--background);border-radius:var(--control)}
.note.bad{border-color:var(--danger)}
.facts{margin:0 0 20px}
.facts dt{font-size:14px;color:var(--muted)}
.facts dd{margin:0 0 10px;font-weight:600}
.rows{list-style:none;margin:0 0 20px;padding:0}
.rows li{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid var(--border)}
.rows code{color:var(--muted);font-size:13px}
.bottom{display:flex;justify-content:center;gap:20px;padding:20px;font-size:14px}
.bottom a{color:var(--muted)}
`;
}
