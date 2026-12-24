"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { listExposedTables, fetchTable, serviceKey, projectUrl } = require("./lib/supabase");
const {
  columnsOf,
  attachLookup,
  normalizeExperiencias,
  experienciasFromRelacoes,
  normalizeMateriais,
  normalizeItens,
  normalizeContribuicoes,
  normalizeComposicao,
  stripBruto,
} = require("./lib/model");

const PORT = Number(process.env.PORT || 4173);
const PUBLIC_DIR = path.join(__dirname, "public");

const FONTES = [
  "categorias_experiencia",
  "experiencias",
  "contribuicoes",
  "v_relacoes_experiencia",
  "materiais",
  "v_materiais",
  "ferreiros",
  "categorias_arma",
  "itens",
  "v_itens",
  "item_materiais",
  "v_item_materiais",
];

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".ico": "image/x-icon",
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(body);
}

function safePublicMessage(error) {
  const text = String((error && error.message) || "Erro inesperado.");
  if (/sb_secret_|rpgfelipe|RPGFELIPE|Bearer /i.test(text)) {
    return "Erro interno ao ler os dados.";
  }
  return text.slice(0, 280);
}

function escolher(leituras, preferida, alternativa) {
  if (leituras[preferida] && leituras[preferida].encontrada) return leituras[preferida];
  if (alternativa && leituras[alternativa] && leituras[alternativa].encontrada) return leituras[alternativa];
  return { nome: preferida, encontrada: false, rows: [] };
}

async function loadRpg() {
  if (!serviceKey()) {
    return {
      httpStatus: 503,
      body: {
        status: "error",
        message: "A credencial do servidor não está configurada. Defina RPGFELIPE ou rpgfelipe no processo do servidor.",
        projeto: projectUrl(),
        experiencias: [],
        contribuicoes: [],
        materiais: [],
        itens: [],
        item_materiais: [],
      },
    };
  }

  let exposed = [];
  try {
    exposed = await listExposedTables();
  } catch (error) {
    return {
      httpStatus: 502,
      body: {
        status: "error",
        message: safePublicMessage(error),
        projeto: projectUrl(),
        experiencias: [],
        contribuicoes: [],
        materiais: [],
        itens: [],
        item_materiais: [],
      },
    };
  }

  const leituras = {};
  for (const nome of FONTES) {
    const result = await fetchTable(nome);
    leituras[nome] = {
      nome,
      encontrada: result.found,
      rows: result.rows,
      exposta: exposed.map((item) => item.toLowerCase()).includes(nome.toLowerCase()),
    };
  }

  const fonteExperiencias = leituras.experiencias.encontrada ? leituras.experiencias : null;
  const fonteRelacoes = escolher(leituras, "v_relacoes_experiencia", "contribuicoes");
  const fonteMateriais = escolher(leituras, "v_materiais", "materiais");
  const fonteItens = escolher(leituras, "v_itens", "itens");
  const fonteComposicao = escolher(leituras, "v_item_materiais", "item_materiais");

  let experienciaRows = fonteExperiencias ? fonteExperiencias.rows : [];
  if (leituras.categorias_experiencia.encontrada) {
    experienciaRows = attachLookup(
      experienciaRows,
      "categoria_id",
      leituras.categorias_experiencia.rows,
      "categoria",
      "nome"
    );
  }

  let itemRows = fonteItens.rows;
  if (fonteItens.nome === "itens") {
    if (leituras.ferreiros.encontrada) {
      itemRows = attachLookup(itemRows, "ferreiro_id", leituras.ferreiros.rows, "ferreiro", "nome");
    }
    if (leituras.categorias_arma.encontrada) {
      itemRows = attachLookup(itemRows, "categoria_arma_id", leituras.categorias_arma.rows, "categoria_arma", "nome");
    }
  }

  let experiencias = normalizeExperiencias(experienciaRows);
  if (!experiencias.length && fonteRelacoes.encontrada) {
    experiencias = experienciasFromRelacoes(fonteRelacoes.rows);
  }
  const materiais = normalizeMateriais(fonteMateriais.rows);
  const itens = normalizeItens(itemRows);
  const contribuicoes = normalizeContribuicoes(fonteRelacoes.rows, experiencias);
  const composicao = normalizeComposicao(fonteComposicao.rows, itens, materiais);

  const grupos = {
    experiencias: Boolean(fonteExperiencias) || fonteRelacoes.encontrada,
    contribuicoes: fonteRelacoes.encontrada,
    materiais: fonteMateriais.encontrada,
    itens: fonteItens.encontrada,
    item_materiais: fonteComposicao.encontrada,
  };
  const faltando = Object.keys(grupos).filter((nome) => !grupos[nome]);

  const counts = {
    experiencias: experiencias.length,
    contribuicoes: contribuicoes.length,
    materiais: materiais.length,
    itens: itens.length,
    item_materiais: composicao.length,
  };
  const totalRows = Object.values(counts).reduce((sum, n) => sum + n, 0);

  let status = "ok";
  let message = "Dados lidos do Supabase.";
  if (faltando.length === Object.keys(grupos).length) {
    status = "missing_tables";
    message =
      "O schema público do Supabase ainda está vazio. O app espera as tabelas experiencias, contribuicoes, materiais, itens e item_materiais, ou as views v_relacoes_experiencia, v_materiais, v_itens e v_item_materiais.";
  } else if (faltando.length > 0) {
    status = "partial";
    message = `Algumas fontes ainda não estão visíveis: ${faltando.join(", ")}.`;
  } else if (totalRows === 0) {
    status = "empty";
    message = "As tabelas e views existem, mas ainda não há registros.";
  }

  const unlinked = contribuicoes.filter((row) => !row.ligada).length;
  const avisos = [];
  if (unlinked) {
    avisos.push(`${unlinked} contribuição(ões) não puderam ser ligadas a duas experiências.`);
  }
  if (contribuicoes.some((row) => row.pesoExemplo || row.escalaExemplo)) {
    avisos.push("Alguns pesos e escalas estão marcados como exemplo no banco.");
  }

  return {
    httpStatus: 200,
    body: {
      status,
      message,
      projeto: projectUrl(),
      schemaExposto: exposed,
      fontes: {
        experiencias: fonteExperiencias ? "experiencias" : fonteRelacoes.encontrada ? fonteRelacoes.nome : null,
        contribuicoes: fonteRelacoes.encontrada ? fonteRelacoes.nome : null,
        materiais: fonteMateriais.encontrada ? fonteMateriais.nome : null,
        itens: fonteItens.encontrada ? fonteItens.nome : null,
        item_materiais: fonteComposicao.encontrada ? fonteComposicao.nome : null,
      },
      tabelas: Object.fromEntries(
        FONTES.map((nome) => [
          nome,
          {
            encontrada: leituras[nome].encontrada,
            colunas: columnsOf(leituras[nome].rows),
            registros: leituras[nome].rows.length,
          },
        ])
      ),
      contagens: counts,
      lidoEm: new Date().toISOString(),
      avisos,
      experiencias: stripBruto(experiencias),
      contribuicoes: stripBruto(contribuicoes),
      materiais: stripBruto(materiais),
      itens: stripBruto(itens),
      item_materiais: stripBruto(composicao),
    },
  };
}

function serveStatic(req, res) {
  const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
  const relative = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
  const filePath = path.normalize(path.join(PUBLIC_DIR, relative));
  if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403);
    res.end("Acesso negado");
    return;
  }
  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Não encontrado");
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  if ((req.method === "GET" || req.method === "HEAD") && urlPath === "/favicon.ico") {
    res.writeHead(204);
    res.end();
    return;
  }
  if (req.method === "GET" && urlPath === "/api/health") {
    sendJson(res, 200, {
      ok: true,
      credencialConfigurada: Boolean(serviceKey()),
      projeto: projectUrl(),
    });
    return;
  }
  if (req.method === "GET" && urlPath === "/api/rpg") {
    try {
      const result = await loadRpg();
      sendJson(res, result.httpStatus, result.body);
    } catch (error) {
      sendJson(res, 500, {
        status: "error",
        message: safePublicMessage(error),
        experiencias: [],
        contribuicoes: [],
        materiais: [],
        itens: [],
        item_materiais: [],
      });
    }
    return;
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" });
    res.end("Método não permitido");
    return;
  }
  serveStatic(req, res);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`App do RPG em http://127.0.0.1:${PORT}`);
});
