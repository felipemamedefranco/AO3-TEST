"use strict";

const FIELD_CANDIDATES = {
  id: ["id", "uuid", "codigo", "code"],
  nome: ["nome", "name", "titulo", "title", "label", "nome_tecnico", "descricao_curta"],
  categoria: ["categoria", "category", "categoria_arma", "tipo", "type", "grupo", "classe"],
  descricao: ["descricao", "description", "detalhe", "notas", "resumo", "modelo_materiais"],
  origem: [
    "experiencia_fonte_id",
    "experiencia_origem_id",
    "origem_id",
    "fonte_id",
    "id_origem",
    "id_fonte",
    "source_id",
    "from_id",
    "experiencia_base_id",
    "base_id",
    "contribuinte_id",
  ],
  destino: [
    "experiencia_destino_id",
    "destino_id",
    "alvo_id",
    "experiencia_alvo_id",
    "id_destino",
    "id_alvo",
    "target_id",
    "to_id",
    "maestria_id",
  ],
  origemNome: [
    "experiencia_fonte",
    "experiencia_origem",
    "origem",
    "fonte",
    "source",
    "experiencia_base",
    "de",
  ],
  destinoNome: [
    "experiencia_destino",
    "destino",
    "alvo",
    "target",
    "maestria",
    "para",
  ],
  peso: ["peso", "weight", "peso_contribuicao"],
  escala: ["escala", "scale", "escala_contribuicao"],
  itemId: ["item_id", "id_item", "itens_id", "arma_id", "id"],
  materialId: ["material_id", "id_material", "materiais_id"],
  itemNome: ["nome_tecnico", "item", "item_nome", "nome_item", "arma", "nome"],
  materialNome: ["material", "material_nome", "nome_material", "nome"],
  quantidade: ["quantidade", "qtd", "amount", "qty", "proporcao"],
};

function lowerMap(row) {
  const map = {};
  for (const key of Object.keys(row || {})) {
    map[key.toLowerCase()] = key;
  }
  return map;
}

function readField(row, candidates) {
  if (!row) return undefined;
  const map = lowerMap(row);
  for (const candidate of candidates) {
    const key = map[candidate.toLowerCase()];
    if (key !== undefined && row[key] !== undefined && row[key] !== null && row[key] !== "") {
      return row[key];
    }
  }
  return undefined;
}

function asText(value) {
  if (value === undefined || value === null) return "";
  if (typeof value === "object") return "";
  return String(value);
}

function asId(value) {
  if (value === undefined || value === null || value === "") return "";
  return String(value);
}

function columnsOf(rows) {
  const set = new Set();
  for (const row of rows) {
    for (const key of Object.keys(row || {})) set.add(key);
  }
  return [...set];
}

function indexById(rows) {
  const map = new Map();
  for (const row of rows || []) {
    const id = asId(readField(row, ["id"]));
    if (id) map.set(id, row);
  }
  return map;
}

function attachLookup(rows, foreignKey, lookupRows, targetField, sourceField) {
  const lookup = indexById(lookupRows);
  return (rows || []).map((row) => {
    const copy = { ...row };
    const foreignId = asId(readField(row, [foreignKey]));
    const found = foreignId ? lookup.get(foreignId) : null;
    if (found && (copy[targetField] === undefined || copy[targetField] === null || copy[targetField] === "")) {
      copy[targetField] = readField(found, [sourceField, "nome", "nome_tecnico"]);
    }
    return copy;
  });
}

function normalizeExperiencias(rows) {
  return (rows || []).map((row, index) => {
    const id = asId(readField(row, ["id", "uuid"])) || asId(readField(row, ["codigo"])) || `exp-${index + 1}`;
    const nome = asText(readField(row, ["nome", "name", "titulo", "title"])) || `Experiência ${id}`;
    return {
      id,
      codigo: asText(readField(row, ["codigo", "code"])),
      nome,
      categoria: asText(readField(row, ["categoria", "category", "categoria_nome"])),
      descricao: asText(readField(row, ["descricao", "description", "detalhe"])),
      bruto: row,
    };
  });
}

function experienciasFromRelacoes(rows) {
  const map = new Map();
  for (const row of rows || []) {
    const pares = [
      [readField(row, ["experiencia_fonte", "fonte", "origem"]), readField(row, ["categoria_fonte"])],
      [readField(row, ["experiencia_destino", "destino", "alvo"]), readField(row, ["categoria_destino"])],
    ];
    for (const [nomeValor, categoriaValor] of pares) {
      const nome = asText(nomeValor);
      if (!nome) continue;
      const id = `nome:${nome.toLowerCase()}`;
      if (!map.has(id)) {
        map.set(id, {
          id,
          codigo: "",
          nome,
          categoria: asText(categoriaValor),
          descricao: "",
        });
      }
    }
  }
  return [...map.values()];
}

function normalizeMateriais(rows) {
  return (rows || []).map((row, index) => {
    const id = asId(readField(row, ["id", "uuid"])) || asId(readField(row, ["codigo"])) || `mat-${index + 1}`;
    return {
      id,
      codigo: asText(readField(row, ["codigo", "code"])),
      nome: asText(readField(row, ["nome", "name", "titulo"])) || `Material ${id}`,
      categoria: asText(readField(row, ["categoria", "category"])),
      descricao: asText(readField(row, ["descricao", "description"])),
      exemplo: Boolean(readField(row, ["nome_e_exemplo"])),
      bruto: row,
    };
  });
}

function normalizeItens(rows) {
  return (rows || []).map((row, index) => {
    const id = asId(readField(row, ["id", "uuid"])) || asId(readField(row, ["codigo"])) || `item-${index + 1}`;
    const nome =
      asText(readField(row, ["nome_tecnico", "nome", "name", "titulo"])) || `Item ${id}`;
    return {
      id,
      codigo: asText(readField(row, ["codigo", "code"])),
      nome,
      tipo: asText(readField(row, ["tipo", "type"])),
      categoria: asText(readField(row, ["categoria_arma", "categoria", "category"])),
      descricao: asText(readField(row, ["descricao", "modelo_materiais"])),
      ferreiro: asText(readField(row, ["ferreiro", "smith", "artesao", "fabricante"])),
      papelFerreiro: asText(readField(row, ["papel_ferreiro", "papel"])),
      modelo: asText(readField(row, ["modelo_materiais", "modelo"])),
      bruto: row,
    };
  });
}

function indexByIdAndName(records) {
  const byId = new Map();
  const byName = new Map();
  for (const record of records) {
    byId.set(String(record.id), record);
    if (record.nome) byName.set(record.nome.toLowerCase(), record);
    if (record.codigo) byName.set(String(record.codigo).toLowerCase(), record);
  }
  return { byId, byName };
}

function resolveRef(idValue, nameValue, index) {
  const id = asId(idValue);
  if (id && index.byId.has(id)) return index.byId.get(id);
  const name = asText(nameValue).toLowerCase();
  if (name && index.byName.has(name)) return index.byName.get(name);
  if (name && index.byId.has(`nome:${name}`)) return index.byId.get(`nome:${name}`);
  if (id && index.byName.has(id.toLowerCase())) return index.byName.get(id.toLowerCase());
  return null;
}

function normalizeContribuicoes(rows, experiencias) {
  const index = indexByIdAndName(experiencias);
  return (rows || []).map((row, i) => {
    const origem = resolveRef(
      readField(row, FIELD_CANDIDATES.origem),
      readField(row, FIELD_CANDIDATES.origemNome),
      index
    );
    const destino = resolveRef(
      readField(row, FIELD_CANDIDATES.destino),
      readField(row, FIELD_CANDIDATES.destinoNome),
      index
    );
    return {
      id: asId(readField(row, ["id"])) || `contrib-${i + 1}`,
      origemId: origem ? origem.id : asId(readField(row, FIELD_CANDIDATES.origem)),
      destinoId: destino ? destino.id : asId(readField(row, FIELD_CANDIDATES.destino)),
      origemNome: origem ? origem.nome : asText(readField(row, FIELD_CANDIDATES.origemNome)) || "Origem desconhecida",
      destinoNome: destino ? destino.nome : asText(readField(row, FIELD_CANDIDATES.destinoNome)) || "Destino desconhecido",
      peso: readField(row, FIELD_CANDIDATES.peso) ?? null,
      escala: readField(row, FIELD_CANDIDATES.escala) ?? null,
      influencia: asText(readField(row, ["influencia", "influence"])) || "",
      pesoExemplo: Boolean(readField(row, ["peso_e_exemplo"])),
      escalaExemplo: Boolean(readField(row, ["escala_e_exemplo"])),
      ligada: Boolean(origem && destino && origem.id !== destino.id),
      bruto: row,
    };
  });
}

function normalizeComposicao(rows, itens, materiais) {
  const itemIndex = indexByIdAndName(itens);
  const materialIndex = indexByIdAndName(materiais);
  return (rows || []).map((row, i) => {
    const itemId = readField(row, ["item_id", "id_item", "itens_id", "arma_id"]);
    const item = resolveRef(itemId, readField(row, ["nome_tecnico", "item", "item_nome", "nome_item"]), itemIndex);
    const materialId = readField(row, ["material_id", "id_material", "materiais_id"]);
    const material = resolveRef(
      materialId,
      readField(row, ["material", "material_nome", "nome_material"]),
      materialIndex
    );
    return {
      id: asId(readField(row, ["id"])) || `comp-${item ? item.id : i + 1}-${material ? material.id : i + 1}`,
      itemId: item ? item.id : asId(itemId),
      materialId: material ? material.id : asId(materialId),
      itemNome: item ? item.nome : asText(readField(row, ["nome_tecnico", "item_nome"])),
      materialNome: material
        ? material.nome
        : asText(readField(row, ["material", "material_nome", "nome_material"])) || "Material desconhecido",
      quantidade: readField(row, FIELD_CANDIDATES.quantidade) ?? null,
      quantidadeExemplo: Boolean(readField(row, ["quantidade_e_exemplo"])),
      ordem: readField(row, ["ordem"]) ?? null,
      ligada: Boolean(item && (material || readField(row, ["material", "material_nome"]))),
      bruto: row,
    };
  });
}

function stripBruto(records) {
  return records.map((record) => {
    const copy = { ...record };
    delete copy.bruto;
    return copy;
  });
}

module.exports = {
  columnsOf,
  attachLookup,
  normalizeExperiencias,
  experienciasFromRelacoes,
  normalizeMateriais,
  normalizeItens,
  normalizeContribuicoes,
  normalizeComposicao,
  stripBruto,
};
