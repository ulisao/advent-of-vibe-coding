// Utilidades compartidas: API de GitHub, fechas en hora argentina y parseo de entregas.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
export const leerJSON = (p, def) => {
  const f = join(RAIZ, p);
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : def;
};
export const escribirJSON = (p, v) => {
  const f = join(RAIZ, p);
  mkdirSync(dirname(f), { recursive: true });
  writeFileSync(f, JSON.stringify(v, null, 2) + "\n");
};
export const config = () => leerJSON("config.json");
export const pad = (n) => String(n).padStart(2, "0");

// Fecha (año, mes, día) de un instante en la zona horaria del concurso.
export function fechaLocal(instante, tz) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(new Date(instante)).map((x) => [x.type, x.value])
  );
  return { anio: +p.year, mes: +p.month, dia: +p.day };
}

// Día del adviento (1..ultimoDia) al que pertenece un instante, o null si cae fuera.
export function diaDeAdviento(instante, cfg) {
  const f = fechaLocal(instante, cfg.zonaHoraria);
  if (f.anio !== cfg.anio || f.mes !== 12 || f.dia < (cfg.primerDia || 1) || f.dia > cfg.ultimoDia) return null;
  return f.dia;
}

// Parsea el cuerpo de un issue form: secciones "### Título\n\nvalor".
export function parsearCuerpo(body = "") {
  const secciones = {};
  const partes = body.replace(/\r\n/g, "\n").split(/^### /m).slice(1);
  for (const p of partes) {
    const i = p.indexOf("\n");
    const titulo = p.slice(0, i).trim();
    let valor = p.slice(i + 1).trim();
    valor = valor.replace(/^```\w*\n([\s\S]*?)\n```$/, "$1").trim();
    if (valor === "_No response_") valor = "";
    secciones[titulo] = valor;
  }
  const link = (secciones["Link a tu slop"] || "").trim();
  return {
    link: /^https:\/\/\S+$/.test(link) ? link : "",
    contenido: secciones["El slop"] || "",
    prompt: secciones["Prompt usado (opcional)"] || "",
  };
}

// Cliente mínimo de la API REST de GitHub.
export function github() {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;
  if (!token || !repo) throw new Error("Faltan GITHUB_TOKEN o GITHUB_REPOSITORY");
  async function api(ruta, { method = "GET", body } = {}) {
    for (let intento = 0; intento < 3; intento++) {
      const r = await fetch(`https://api.github.com${ruta.replace("{repo}", repo)}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (r.status >= 500) { await new Promise((s) => setTimeout(s, 1500 * (intento + 1))); continue; }
      if (!r.ok) throw new Error(`${method} ${ruta}: ${r.status} ${await r.text()}`);
      return r.status === 204 ? null : r.json();
    }
    throw new Error(`${method} ${ruta}: GitHub no responde`);
  }
  async function todosLosIssues(extra = "") {
    const out = [];
    for (let page = 1; page < 50; page++) {
      const lote = await api(`/repos/{repo}/issues?labels=entrega&state=all&per_page=100&page=${page}${extra}`);
      out.push(...lote.filter((i) => !i.pull_request));
      if (lote.length < 100) break;
    }
    return out;
  }
  const comentar = (n, texto) => api(`/repos/{repo}/issues/${n}/comments`, { method: "POST", body: { body: texto } });
  const etiquetar = (n, labels) => api(`/repos/{repo}/issues/${n}/labels`, { method: "POST", body: { labels } });
  const cerrar = (n, razon = "not_planned") =>
    api(`/repos/{repo}/issues/${n}`, { method: "PATCH", body: { state: "closed", state_reason: razon } });
  return { api, repo, todosLosIssues, comentar, etiquetar, cerrar };
}

const ETIQUETAS_BLOQUEO = ["descalificada", "duplicada", "fuera-de-fecha", "spam"];
// Una entrega es válida si es del día, no está bloqueada y el autor no está baneado.
export function entregaValida(issue, cfg) {
  const labels = issue.labels.map((l) => (typeof l === "string" ? l : l.name));
  if (labels.some((l) => ETIQUETAS_BLOQUEO.includes(l))) return false;
  // Cerrada sin haber sido juzgada = retirada por su autor o por moderación.
  if (issue.state === "closed" && !labels.includes("juzgada")) return false;
  if (cfg.baneados.map((b) => b.toLowerCase()).includes(issue.user.login.toLowerCase())) return false;
  return diaDeAdviento(issue.created_at, cfg) !== null;
}
