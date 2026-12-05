// Valida una entrega recién abierta o editada: fecha, una por persona por día, baneos y largo.
import { readFileSync } from "node:fs";
import { config, diaDeAdviento, github, pad, parsearCuerpo } from "./lib.mjs";

const cfg = config();
const evento = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
const issue = evento.issue;
const gh = github();
const autor = issue.user.login;
const labels = issue.labels.map((l) => l.name);
const yaTiene = (l) => labels.includes(l);

if (issue.state === "closed" && !yaTiene("juzgada")) process.exit(0);

if (cfg.baneados.map((b) => b.toLowerCase()).includes(autor.toLowerCase())) {
  if (!yaTiene("spam")) {
    await gh.etiquetar(issue.number, ["spam"]);
    await gh.cerrar(issue.number);
  }
  process.exit(0);
}

const dia = diaDeAdviento(issue.created_at, cfg);
if (dia === null) {
  if (!yaTiene("fuera-de-fecha")) {
    await gh.comentar(issue.number, `🎅 Esta entrega se abrió fuera del calendario (${cfg.primerDia || 1} al ${cfg.ultimoDia} de diciembre, hora de Argentina), así que no participa.`);
    await gh.etiquetar(issue.number, ["fuera-de-fecha"]);
    await gh.cerrar(issue.number);
  }
  process.exit(0);
}
const etiquetaDia = `dia-${pad(dia)}`;

// Una entrega por persona por día: gana la primera abierta, las demás se cierran como duplicadas.
if (evento.action === "opened") {
  const mismas = (await gh.api(`/repos/{repo}/issues?labels=entrega,${etiquetaDia}&creator=${encodeURIComponent(autor)}&state=all&per_page=100`))
    .filter((i) => i.number !== issue.number && !i.labels.some((l) => ["duplicada", "spam"].includes(l.name)) && i.state === "open");
  if (mismas.length) {
    await gh.comentar(issue.number, `🎄 Ya tenés una entrega para el día ${dia}: #${mismas[0].number}. Solo se permite una por día, así que cierro esta. Si querés cambiar algo, **editá** esa.`);
    await gh.etiquetar(issue.number, ["duplicada"]);
    await gh.cerrar(issue.number);
    process.exit(0);
  }
}

const e = parsearCuerpo(issue.body || "");
const avisos = [];
if (e.contenido.length > cfg.maxCaracteres) avisos.push(`el slop tiene ${e.contenido.length} caracteres y el juez solo lee los primeros ${cfg.maxCaracteres}`);
if (!e.contenido.trim()) avisos.push("el campo «El slop» está vacío, así que el juez no tiene nada que leer");

if (!yaTiene(etiquetaDia)) await gh.etiquetar(issue.number, [etiquetaDia]);
if (evento.action === "opened") {
  const extra = avisos.length ? `\n\n⚠️ Ojo: ${avisos.join("; ")}. Podés editar el issue hasta que termine el día.` : "";
  await gh.comentar(issue.number, `🎁 ¡Entrega recibida para el **día ${dia}**! El juez la evalúa a las 00:15 (hora de Argentina). Hasta entonces podés editarla.${extra}`);
}
