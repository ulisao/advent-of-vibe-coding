// Genera docs/data/estado.json, lo único que lee el sitio: temas revelados, entregas, resultados y leaderboard.
import { readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { RAIZ, config, diaDeAdviento, entregaValida, escribirJSON, fechaLocal, github, leerJSON, pad } from "./lib.mjs";

export function calcularLeaderboard(resultadosPorDia, cfg) {
  const tabla = {};
  for (const r of resultadosPorDia) {
    for (const f of r.resultados) {
      const u = (tabla[f.usuario] ??= { usuario: f.usuario, puntos: 0, victorias: 0, podios: 0, dias: 0, slopTotal: 0, mejor: 0 });
      const descalificada = f.trampa || f.inapropiada;
      u.dias += 1;
      u.slopTotal += f.total;
      u.mejor = Math.max(u.mejor, f.total);
      if (descalificada) continue;
      u.puntos += (cfg.puntosPorPuesto[f.puesto - 1] || 0) + cfg.puntoPorParticipar;
      if (f.puesto === 1) u.victorias += 1;
      if (f.puesto <= 3) u.podios += 1;
    }
  }
  return Object.values(tabla)
    .sort((a, b) => b.puntos - a.puntos || b.victorias - a.victorias || b.slopTotal - a.slopTotal || a.usuario.localeCompare(b.usuario))
    .map((u, i) => ({ ...u, puesto: i + 1, promedio: Math.round(u.slopTotal / u.dias) }));
}

export function armarEstado({ cfg, temas, issues, resultadosPorDia, repo, ahora = Date.now() }) {
  const hoy = fechaLocal(ahora, cfg.zonaHoraria);
  const diaActual = hoy.anio > cfg.anio || (hoy.anio === cfg.anio && hoy.mes === 12) ? (hoy.anio > cfg.anio ? 99 : hoy.dia) : 0;
  const entregas = issues.filter((i) => entregaValida(i, cfg)).map((i) => ({
    dia: diaDeAdviento(i.created_at, cfg), numero: i.number, usuario: i.user.login,
    titulo: i.title.replace(/^\[Slop\]\s*/i, "").slice(0, 140), url: i.html_url, creada: i.created_at,
    votos: i.reactions?.["+1"] || 0,
  }));
  return {
    generado: new Date(ahora).toISOString(), repo, anio: cfg.anio, primerDia: cfg.primerDia || 1, ultimoDia: cfg.ultimoDia,
    zonaHoraria: cfg.zonaHoraria, diaActual,
    puntosPorPuesto: cfg.puntosPorPuesto, puntoPorParticipar: cfg.puntoPorParticipar,
    // Las temáticas futuras no se publican en el sitio: se revelan el día que abren.
    temas: temas.filter((t) => t.dia <= diaActual),
    entregas, resultados: resultadosPorDia,
    leaderboard: calcularLeaderboard(resultadosPorDia, cfg),
  };
}

export function leerResultados() {
  const dir = join(RAIZ, "data/resultados");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => /^dia-\d+\.json$/.test(f)).sort()
    .map((f) => leerJSON(`data/resultados/${f}`));
}

async function main() {
  const cfg = config();
  const gh = github();
  const estado = armarEstado({
    cfg, temas: leerJSON("data/temas.json"), issues: await gh.todosLosIssues(),
    resultadosPorDia: leerResultados(), repo: gh.repo,
  });
  escribirJSON("docs/data/estado.json", estado);
  console.log(`estado.json: ${estado.entregas.length} entregas, ${estado.resultados.length} días juzgados.`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
