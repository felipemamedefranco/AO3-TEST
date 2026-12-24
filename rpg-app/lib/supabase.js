"use strict";

const DEFAULT_URL = "https://npnzujabakfqtslzamds.supabase.co";
const PAGE_SIZE = 1000;
const MAX_ROWS = 20000;

function projectUrl() {
  const raw = process.env.SUPABASE_URL || DEFAULT_URL;
  return raw.replace(/\/+$/, "");
}

function serviceKey() {
  return process.env.RPGFELIPE || process.env.rpgfelipe || "";
}

function headers(extra) {
  const key = serviceKey();
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    Accept: "application/json",
    ...extra,
  };
}

async function supabaseFetch(path, extraHeaders) {
  const key = serviceKey();
  if (!key) {
    const error = new Error("A credencial do servidor não está configurada.");
    error.code = "NO_CREDENTIAL";
    throw error;
  }
  const response = await fetch(`${projectUrl()}${path}`, {
    headers: headers(extraHeaders),
  });
  const text = await response.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = { message: text.slice(0, 300) };
    }
  }
  return { response, body };
}

function isMissingTable(status, body) {
  const code = body && (body.code || body.error);
  const message = String((body && (body.message || body.hint || body.error)) || "");
  return (
    status === 404 ||
    code === "PGRST205" ||
    code === "42P01" ||
    /could not find the table/i.test(message) ||
    /does not exist/i.test(message)
  );
}

async function listExposedTables() {
  const { response, body } = await supabaseFetch("/rest/v1/", {
    Accept: "application/openapi+json",
  });
  if (!response.ok) {
    const error = new Error(publicError(response.status, body));
    error.code = "OPENAPI";
    error.status = response.status;
    throw error;
  }
  const paths = Object.keys((body && body.paths) || {});
  return paths
    .filter((path) => path.startsWith("/") && !path.startsWith("/rpc/"))
    .map((path) => path.slice(1))
    .filter(Boolean);
}

async function fetchTable(table) {
  const rows = [];
  let from = 0;
  while (from < MAX_ROWS) {
    const to = from + PAGE_SIZE - 1;
    const { response, body } = await supabaseFetch(
      `/rest/v1/${encodeURIComponent(table)}?select=*`,
      {
        Range: `${from}-${to}`,
        Prefer: "count=exact",
      }
    );
    if (!response.ok) {
      if (isMissingTable(response.status, body)) {
        return { found: false, rows: [], status: response.status };
      }
      const error = new Error(publicError(response.status, body));
      error.code = "TABLE_READ";
      error.status = response.status;
      error.table = table;
      throw error;
    }
    const page = Array.isArray(body) ? body : [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return { found: true, rows, status: 200 };
}

function publicError(status, body) {
  if (status === 401 || status === 403) {
    return "O Supabase recusou a leitura. Confira a credencial do servidor e as permissões das tabelas.";
  }
  const message = body && (body.message || body.error || body.hint);
  if (message && !/sb_secret_|Bearer |apikey/i.test(String(message))) {
    return `Falha ao ler o Supabase (${status}): ${String(message).slice(0, 220)}`;
  }
  return `Falha ao ler o Supabase (HTTP ${status}).`;
}

module.exports = {
  DEFAULT_URL,
  projectUrl,
  serviceKey,
  listExposedTables,
  fetchTable,
  publicError,
};
