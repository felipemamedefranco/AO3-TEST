"use strict";

const assert = require("assert");
const {
  attachLookup,
  normalizeExperiencias,
  experienciasFromRelacoes,
  normalizeMateriais,
  normalizeItens,
  normalizeContribuicoes,
  normalizeComposicao,
} = require("./lib/model");

const categorias = [
  { id: 2, codigo: "estudo", nome: "Estudos" },
  { id: 4, codigo: "maestria", nome: "Maestrias" },
];

const experienciasBrutas = attachLookup(
  [
    { id: 1, codigo: "estudos_piromancia", nome: "Estudos de Piromancia", categoria_id: 2, descricao: "Fonte." },
    { id: 4, codigo: "piromancia", nome: "Piromancia", categoria_id: 4, descricao: "Maestria." },
  ],
  "categoria_id",
  categorias,
  "categoria",
  "nome"
);

const experiencias = normalizeExperiencias(experienciasBrutas);
assert.equal(experiencias[0].categoria, "Estudos");

const contribuicoesTabela = normalizeContribuicoes(
  [{ id: 10, experiencia_fonte_id: 1, experiencia_destino_id: 4, peso: 1, escala: 100, influencia: "direta" }],
  experiencias
);
assert.equal(contribuicoesTabela[0].ligada, true);
assert.equal(contribuicoesTabela[0].origemNome, "Estudos de Piromancia");
assert.equal(contribuicoesTabela[0].destinoNome, "Piromancia");

const relacoes = [
  {
    id: 10,
    experiencia_fonte: "Estudos de Piromancia",
    experiencia_destino: "Piromancia",
    categoria_fonte: "Estudos",
    categoria_destino: "Maestrias",
    peso: 1,
    escala: 100,
    peso_e_exemplo: true,
    escala_e_exemplo: true,
    influencia: "direta",
  },
  {
    id: 11,
    experiencia_fonte: "Estudo de Demônios",
    experiencia_destino: "Piromancia Demoníaca",
    categoria_fonte: "Estudos",
    categoria_destino: "Maestrias",
    peso: 0.3,
    escala: 100,
    influencia: "menor",
  },
];

const soView = experienciasFromRelacoes(relacoes);
assert.equal(soView.length, 4);
const contribView = normalizeContribuicoes(relacoes, soView);
assert.equal(contribView.every((row) => row.ligada), true);
assert.equal(contribView[1].influencia, "menor");

const materiais = normalizeMateriais([
  { id: 1, codigo: "ferro", nome: "Ferro", descricao: "Exemplo", nome_e_exemplo: true },
  { id: 2, codigo: "carvalho_flamejante", nome: "Carvalho Flamejante", descricao: "Arco", nome_e_exemplo: false },
]);
assert.equal(materiais[0].exemplo, true);

const itensView = normalizeItens([
  {
    id: 7,
    codigo: "espada_thunderbolt",
    nome_tecnico: "Espada de Thunderbolt",
    tipo: "Espada",
    categoria_arma: "Uma Mão",
    ferreiro: "Thunderbolt",
    papel_ferreiro: "ferreiro",
    modelo_materiais: "FeAmDM",
  },
]);
assert.equal(itensView[0].nome, "Espada de Thunderbolt");
assert.equal(itensView[0].categoria, "Uma Mão");
assert.equal(itensView[0].ferreiro, "Thunderbolt");

const itensTabela = normalizeItens(
  attachLookup(
    attachLookup(
      [{ id: 7, codigo: "espada_thunderbolt", tipo: "Espada", nome_tecnico: "Espada de Thunderbolt", categoria_arma_id: 1, ferreiro_id: 3, modelo_materiais: "FeAmDM" }],
      "ferreiro_id",
      [{ id: 3, nome: "Thunderbolt", papel: "ferreiro" }],
      "ferreiro",
      "nome"
    ),
    "categoria_arma_id",
    [{ id: 1, nome: "Uma Mão" }],
    "categoria_arma",
    "nome"
  )
);
assert.equal(itensTabela[0].ferreiro, "Thunderbolt");
assert.equal(itensTabela[0].categoria, "Uma Mão");

const composicaoView = normalizeComposicao(
  [{ item_id: 7, nome_tecnico: "Espada de Thunderbolt", material: "Ferro", quantidade: 1, quantidade_e_exemplo: true, ordem: 1 }],
  itensView,
  materiais
);
assert.equal(composicaoView[0].ligada, true);
assert.equal(composicaoView[0].materialNome, "Ferro");
assert.equal(composicaoView[0].itemId, "7");

const composicaoTabela = normalizeComposicao(
  [{ item_id: 7, material_id: 2, quantidade: 1, ordem: 1 }],
  itensView,
  materiais
);
assert.equal(composicaoTabela[0].materialNome, "Carvalho Flamejante");

console.log("test-model ok");
