const estadoEl = document.getElementById("estado");
const grafo = document.getElementById("grafo");
const grafoVazio = document.getElementById("grafo-vazio");

let dados = null;
let experienciaAtiva = null;
let itemAtivo = null;
let carregando = false;
let assinaturaAtual = "";
let vistaPronta = false;
let vistaManual = false;
const vista = { x: 24, y: 24, escala: 1 };
const arraste = { ativo: false, moveu: false, x: 0, y: 0, vistaX: 0, vistaY: 0, alvo: null };
const INTERVALO_MS = 15000;

const CORES = {
  combate: "#d36b5a",
  estudos: "#7ea0c9",
  estudo: "#7ea0c9",
  treinamento: "#7eae78",
  treinamentos: "#7eae78",
  maestria: "#d4b483",
  maestrias: "#d4b483",
};

function corCategoria(categoria) {
  const chave = String(categoria || "").toLowerCase();
  for (const [nome, cor] of Object.entries(CORES)) {
    if (chave.includes(nome)) return cor;
  }
  return "#b7a48c";
}

function texto(valor) {
  if (valor === null || valor === undefined || valor === "") return "—";
  return String(valor);
}

function setEstado(tipo, mensagem) {
  estadoEl.className = `estado ${tipo || ""}`.trim();
  estadoEl.textContent = mensagem;
}

function textoVazio(padrao) {
  if (!dados) return "Carregando dados do servidor…";
  if (dados.status === "error") return "Não foi possível carregar estes dados. Veja o aviso acima.";
  if (dados.status === "missing_tables") {
    return "Ainda não há dados para mostrar. As tabelas e views do RPG não estão visíveis no Supabase.";
  }
  if (dados.status === "empty") return "As fontes existem, mas ainda não há registros.";
  return padrao;
}

function mostrarAba(nome) {
  for (const botao of document.querySelectorAll(".aba")) {
    botao.classList.toggle("ativa", botao.dataset.aba === nome);
  }
  for (const painel of ["experiencias", "materiais", "itens"]) {
    document.getElementById(`painel-${painel}`).classList.toggle("oculto", painel !== nome);
  }
  if (nome === "experiencias") desenharGrafo();
}

function camadas(experiencias, contribuicoes) {
  const ids = experiencias.map((item) => item.id);
  const entrada = new Map(ids.map((id) => [id, 0]));
  const saidas = new Map(ids.map((id) => [id, []]));
  for (const link of contribuicoes) {
    if (!entrada.has(link.origemId) || !entrada.has(link.destinoId)) continue;
    if (link.origemId === link.destinoId) continue;
    saidas.get(link.origemId).push(link.destinoId);
    entrada.set(link.destinoId, entrada.get(link.destinoId) + 1);
  }
  const profundidade = new Map(ids.map((id) => [id, 0]));
  const fila = ids.filter((id) => entrada.get(id) === 0);
  const visto = new Set(fila);
  while (fila.length) {
    const atual = fila.shift();
    for (const destino of saidas.get(atual)) {
      profundidade.set(destino, Math.max(profundidade.get(destino), profundidade.get(atual) + 1));
      entrada.set(destino, entrada.get(destino) - 1);
      if (entrada.get(destino) === 0 && !visto.has(destino)) {
        visto.add(destino);
        fila.push(destino);
      }
    }
  }
  return profundidade;
}

function desenharGrafo() {
  if (!dados) return;
  const experiencias = dados.experiencias || [];
  const contribuicoes = dados.contribuicoes || [];
  grafo.innerHTML = "";
  if (!experiencias.length) {
    grafoVazio.textContent = textoVazio("Nenhuma experiência para desenhar.");
    grafoVazio.classList.remove("oculto");
    grafo.setAttribute("viewBox", "0 0 800 460");
    grafo.setAttribute("width", "800");
    grafo.setAttribute("height", "460");
    return;
  }
  grafoVazio.classList.add("oculto");

  const profundidade = camadas(experiencias, contribuicoes);
  const grupos = new Map();
  for (const exp of experiencias) {
    const nivel = profundidade.get(exp.id) || 0;
    if (!grupos.has(nivel)) grupos.set(nivel, []);
    grupos.get(nivel).push(exp);
  }
  const niveis = [...grupos.keys()].sort((a, b) => a - b);
  const colW = 92;
  const rowH = 76;
  const padX = 40;
  const padY = 40;
  const raio = 20;
  const maxLinhas = Math.max(...niveis.map((nivel) => grupos.get(nivel).length), 1);
  const width = Math.max(760, padX * 2 + niveis.length * colW);
  const height = Math.max(460, padY * 2 + maxLinhas * rowH);
  grafo.setAttribute("viewBox", `0 0 ${width} ${height}`);
  grafo.setAttribute("width", String(width));
  grafo.setAttribute("height", String(height));
  grafo.style.minHeight = "0";
  grafo.dataset.largura = String(width);
  grafo.dataset.altura = String(height);

  const pos = new Map();
  niveis.forEach((nivel, coluna) => {
    const nos = grupos.get(nivel).slice().sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    nos.forEach((exp, linha) => {
      pos.set(exp.id, {
        x: padX + coluna * colW + raio,
        y: padY + linha * rowH + raio,
      });
    });
  });

  const ns = "http://www.w3.org/2000/svg";
  const defs = document.createElementNS(ns, "defs");
  defs.innerHTML = `
    <marker id="seta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#d4b483"></path>
    </marker>`;
  grafo.appendChild(defs);

  for (const link of contribuicoes) {
    const a = pos.get(link.origemId);
    const b = pos.get(link.destinoId);
    if (!a || !b) continue;
    const path = document.createElementNS(ns, "path");
    const x1 = a.x + raio;
    const y1 = a.y;
    const x2 = b.x - raio;
    const y2 = b.y;
    const mx = (x1 + x2) / 2;
    path.setAttribute("d", `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", experienciaAtiva && (link.origemId === experienciaAtiva || link.destinoId === experienciaAtiva) ? "#f0d7a4" : "#6d5b45");
    path.setAttribute("stroke-width", experienciaAtiva && (link.origemId === experienciaAtiva || link.destinoId === experienciaAtiva) ? "2.4" : "1.4");
    if (link.influencia === "menor") path.setAttribute("stroke-dasharray", "5 4");
    path.setAttribute("marker-end", "url(#seta)");
    grafo.appendChild(path);
  }

  for (const exp of experiencias) {
    const p = pos.get(exp.id);
    if (!p) continue;
    const g = document.createElementNS(ns, "g");
    g.setAttribute("class", "icone-experiencia");
    g.setAttribute("data-id", exp.id);
    g.setAttribute("transform", `translate(${p.x}, ${p.y})`);
    g.setAttribute("role", "button");
    g.setAttribute("aria-label", `${exp.nome}, ${exp.categoria || "Sem tipo"}`);

    desenharSimbolo(g, exp, ns, experienciaAtiva === exp.id);
    grafo.appendChild(g);
  }

  if (!vistaPronta) {
    vistaInicial();
    vistaPronta = true;
  } else {
    aplicarVista();
  }
}

function svgEl(ns, nome, attrs) {
  const el = document.createElementNS(ns, nome);
  for (const [chave, valor] of Object.entries(attrs)) el.setAttribute(chave, valor);
  return el;
}

function familiaIcone(exp) {
  const textoNome = `${exp.codigo || ""} ${exp.nome || ""}`.toLowerCase();
  if (textoNome.includes("flecha")) return "flecha";
  if (textoNome.includes("fenix") || textoNome.includes("fênix")) return "fenix";
  if (textoNome.includes("arco")) return "arco";
  if (textoNome.includes("demon")) return "demonio";
  if (textoNome.includes("besta")) return "besta";
  if (textoNome.includes("piromanc") || textoNome.includes("fogo")) return "fogo";
  if (textoNome.includes("invoca")) return "invocacao";
  if (textoNome.includes("estudo")) return "livro";
  if (textoNome.includes("trein")) return "treino";
  if (textoNome.includes("combate")) return "lamina";
  return "marca";
}

function desenharSimbolo(grupo, exp, ns, ativo) {
  const cor = corCategoria(exp.categoria);
  const familia = familiaIcone(exp);
  grupo.setAttribute("data-icone", familia);

  const fundo = svgEl(ns, "rect", {
    x: "-20",
    y: "-20",
    width: "40",
    height: "40",
    rx: "8",
    fill: "#1b1612",
    stroke: ativo ? "#f3eadc" : cor,
    "stroke-width": ativo ? "2.6" : "1.8",
  });
  grupo.appendChild(fundo);

  const traco = { fill: "none", stroke: cor, "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round" };
  const cheio = { fill: cor, stroke: "none" };

  if (familia === "fogo") {
    grupo.appendChild(svgEl(ns, "path", {
      ...cheio,
      d: "M0 12 C-8 8 -9 1 -4 -4 C-3 1 0 -2 1 -10 C3 -4 8 -2 7 4 C6 9 3 12 0 12 Z",
    }));
    grupo.appendChild(svgEl(ns, "path", {
      fill: "#1b1612",
      d: "M0 8 C-3 6 -3 2 -1 0 C0 2 2 1 2 4 C2 6 1 8 0 8 Z",
    }));
  } else if (familia === "demonio") {
    grupo.appendChild(svgEl(ns, "path", { ...cheio, d: "M-7 2 C-7 -4 -4 -7 0 -7 C4 -7 7 -4 7 2 C7 8 4 11 0 11 C-4 11 -7 8 -7 2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { ...traco, stroke: "#1b1612", "stroke-width": "1.6", d: "M-3 3 H-1 M1 3 H3" }));
    grupo.appendChild(svgEl(ns, "path", { ...traco, d: "M-6 -5 L-11 -13 L-4 -8" }));
    grupo.appendChild(svgEl(ns, "path", { ...traco, d: "M6 -5 L11 -13 L4 -8" }));
  } else if (familia === "besta") {
    grupo.appendChild(svgEl(ns, "path", { ...cheio, d: "M-8 1 C-8 -5 -4 -8 0 -8 C4 -8 8 -5 8 1 C8 8 4 12 0 12 C-4 12 -8 8 -8 1 Z" }));
    grupo.appendChild(svgEl(ns, "path", { ...cheio, d: "M-8 -4 L-12 -12 L-4 -7 Z" }));
    grupo.appendChild(svgEl(ns, "path", { ...cheio, d: "M8 -4 L12 -12 L4 -7 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#1b1612", d: "M-3 2 H-1.4 V3.6 H-3 Z M1.4 2 H3 V3.6 H1.4 Z" }));
  } else if (familia === "fenix") {
    grupo.appendChild(svgEl(ns, "path", { ...traco, "stroke-width": "2.2", d: "M0 2 C-4 -2 -10 -1 -13 4 C-8 2 -5 4 -2 6" }));
    grupo.appendChild(svgEl(ns, "path", { ...traco, "stroke-width": "2.2", d: "M0 2 C4 -2 10 -1 13 4 C8 2 5 4 2 6" }));
    grupo.appendChild(svgEl(ns, "path", { ...cheio, d: "M0 -11 L3 -4 L2 8 L0 11 L-2 8 L-3 -4 Z" }));
    grupo.appendChild(svgEl(ns, "path", { ...traco, d: "M0 -11 L0 -14" }));
  } else if (familia === "flecha") {
    grupo.appendChild(svgEl(ns, "path", { ...traco, "stroke-width": "2.2", d: "M-10 10 L8 -8" }));
    grupo.appendChild(svgEl(ns, "path", { ...cheio, d: "M4 -12 L13 -13 L12 -4 Z" }));
    grupo.appendChild(svgEl(ns, "path", { ...traco, d: "M-10 10 L-13 7 M-10 10 L-7 13" }));
  } else if (familia === "arco") {
    grupo.appendChild(svgEl(ns, "path", { ...traco, d: "M-4 -12 C8 -8 8 8 -4 12" }));
    grupo.appendChild(svgEl(ns, "path", { ...traco, d: "M-4 -12 L-4 12" }));
    grupo.appendChild(svgEl(ns, "path", { ...traco, d: "M-4 0 L10 0" }));
  } else if (familia === "invocacao") {
    grupo.appendChild(svgEl(ns, "path", { ...traco, d: "M0 -11 L10 0 L0 11 L-10 0 Z" }));
    grupo.appendChild(svgEl(ns, "path", { ...traco, d: "M0 -5 L0 5 M-5 0 L5 0" }));
  } else if (familia === "livro") {
    grupo.appendChild(svgEl(ns, "path", { ...traco, d: "M-11 -8 H-1 V9 H-11 Z" }));
    grupo.appendChild(svgEl(ns, "path", { ...traco, d: "M1 -8 H11 V9 H1 Z" }));
    grupo.appendChild(svgEl(ns, "path", { ...traco, d: "M0 -8 V9" }));
  } else if (familia === "treino") {
    grupo.appendChild(svgEl(ns, "path", { ...traco, d: "M-9 9 L-3 -9" }));
    grupo.appendChild(svgEl(ns, "path", { ...traco, d: "M9 9 L3 -9" }));
    grupo.appendChild(svgEl(ns, "path", { ...traco, d: "M-6 -2 H6" }));
  } else if (familia === "lamina") {
    grupo.appendChild(svgEl(ns, "path", { ...cheio, d: "M-2 -13 L2 -13 L3 4 L0 8 L-3 4 Z" }));
    grupo.appendChild(svgEl(ns, "path", { ...traco, "stroke-width": "2.4", d: "M-8 5 H8" }));
    grupo.appendChild(svgEl(ns, "path", { ...traco, "stroke-width": "2.4", d: "M0 5 V12" }));
  } else {
    grupo.appendChild(svgEl(ns, "path", { ...traco, d: "M0 -11 L3 -3 L11 0 L3 3 L0 11 L-3 3 L-11 0 L-3 -3 Z" }));
  }
}

function aplicarVista() {
  const palco = document.getElementById("grafo-palco");
  palco.style.transform = `translate(${vista.x}px, ${vista.y}px) scale(${vista.escala})`;
  const nivel = document.getElementById("zoom-nivel");
  if (nivel) nivel.textContent = `${Math.round(vista.escala * 100)}%`;
}

function limitarEscala(valor) {
  return Math.min(2.8, Math.max(0.35, valor));
}

function zoomNoPonto(fator, clienteX, clienteY) {
  const caixa = document.getElementById("grafo-caixa");
  const rect = caixa.getBoundingClientRect();
  const px = clienteX - rect.left;
  const py = clienteY - rect.top;
  const proxima = limitarEscala(vista.escala * fator);
  const mundoX = (px - vista.x) / vista.escala;
  const mundoY = (py - vista.y) / vista.escala;
  vista.escala = proxima;
  vista.x = px - mundoX * vista.escala;
  vista.y = py - mundoY * vista.escala;
  aplicarVista();
}

function zoomCentro(fator) {
  const caixa = document.getElementById("grafo-caixa");
  const rect = caixa.getBoundingClientRect();
  zoomNoPonto(fator, rect.left + rect.width / 2, rect.top + rect.height / 2);
}

function vistaInicial() {
  vista.escala = 1;
  vista.x = 28;
  vista.y = 28;
  aplicarVista();
}

function enquadrar() {
  const caixa = document.getElementById("grafo-caixa");
  const largura = Number(grafo.dataset.largura || 800);
  const altura = Number(grafo.dataset.altura || 460);
  const rect = caixa.getBoundingClientRect();
  if (!rect.width || !rect.height) {
    requestAnimationFrame(enquadrar);
    return;
  }
  const escala = limitarEscala(Math.min((rect.width - 32) / largura, (rect.height - 32) / altura, 1.4));
  vista.escala = escala;
  vista.x = (rect.width - largura * escala) / 2;
  vista.y = (rect.height - altura * escala) / 2;
  aplicarVista();
}

function iconeDoEvento(alvo) {
  return alvo && alvo.closest ? alvo.closest(".icone-experiencia") : null;
}

function selecionarExperiencia(id) {
  experienciaAtiva = id;
  const exp = (dados.experiencias || []).find((item) => item.id === id);
  const detalhe = document.getElementById("detalhe-experiencia");
  detalhe.replaceChildren();
  if (!exp) return;
  const titulo = document.createElement("h3");
  titulo.textContent = exp.nome;
  detalhe.appendChild(titulo);
  const tipo = document.createElement("p");
  tipo.textContent = `Tipo: ${exp.categoria || "Sem tipo"}`;
  detalhe.appendChild(tipo);
  if (exp.descricao) {
    const meta = document.createElement("p");
    meta.textContent = exp.descricao;
    detalhe.appendChild(meta);
  }

  const entram = (dados.contribuicoes || []).filter((link) => link.destinoId === id);
  const saem = (dados.contribuicoes || []).filter((link) => link.origemId === id);
  detalhe.appendChild(listaLinks("Recebe de", entram, "origemNome"));
  detalhe.appendChild(listaLinks("Alimenta", saem, "destinoNome"));
  desenharGrafo();
}

function listaLinks(titulo, links, campoNome) {
  const bloco = document.createElement("div");
  const h = document.createElement("p");
  h.textContent = titulo;
  bloco.appendChild(h);
  const ul = document.createElement("ul");
  if (!links.length) {
    const li = document.createElement("li");
    li.textContent = "Nenhuma contribuição.";
    ul.appendChild(li);
  } else {
    for (const link of links) {
      const li = document.createElement("li");
      const extras = [];
      if (link.peso !== null && link.peso !== undefined) extras.push(`peso ${link.peso}`);
      if (link.escala !== null && link.escala !== undefined) extras.push(`escala ${link.escala}`);
      if (link.influencia) extras.push(link.influencia);
      li.textContent = extras.length ? `${link[campoNome]} (${extras.join(", ")})` : link[campoNome];
      ul.appendChild(li);
    }
  }
  bloco.appendChild(ul);
  return bloco;
}

function renderContribuicoes() {
  const tbody = document.getElementById("lista-contribuicoes");
  const vazio = document.getElementById("contribuicoes-vazio");
  const tabela = document.getElementById("contribuicoes-tabela");
  tbody.replaceChildren();
  const links = dados.contribuicoes || [];
  if (!links.length) {
    vazio.textContent = textoVazio("Nenhuma contribuição cadastrada.");
    vazio.classList.remove("oculto");
    tabela.classList.add("oculto");
    return;
  }
  vazio.classList.add("oculto");
  tabela.classList.remove("oculto");
  for (const link of links) {
    const tr = document.createElement("tr");
    const peso = link.pesoExemplo && link.peso !== null ? `${link.peso} (exemplo)` : texto(link.peso);
    const escala = link.escalaExemplo && link.escala !== null ? `${link.escala} (exemplo)` : texto(link.escala);
    for (const valor of [link.origemNome, link.destinoNome, peso, escala, texto(link.influencia)]) {
      const td = document.createElement("td");
      td.textContent = valor;
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
}

function renderMateriais() {
  const filtro = document.getElementById("filtro-materiais").value.trim().toLowerCase();
  const lista = document.getElementById("lista-materiais");
  lista.replaceChildren();
  const materiais = (dados.materiais || []).filter((item) => {
    const blob = `${item.nome} ${item.categoria} ${item.descricao}`.toLowerCase();
    return !filtro || blob.includes(filtro);
  });
  document.getElementById("contagem-materiais").textContent =
    `${(dados.materiais || []).length} material(is) no cadastro.`;
  if (!materiais.length) {
    const vazio = document.createElement("p");
    vazio.className = "meta";
    vazio.textContent = (dados.materiais || []).length
      ? "Nenhum material corresponde ao filtro."
      : textoVazio("Nenhum material cadastrado.");
    lista.appendChild(vazio);
    return;
  }
  for (const material of materiais) {
    const usos = (dados.item_materiais || []).filter((row) => row.materialId === material.id);
    const cartao = document.createElement("article");
    cartao.className = "cartao";
    const nome = document.createElement("strong");
    nome.textContent = material.nome;
    const meta = document.createElement("div");
    meta.className = "meta";
    meta.textContent = [material.categoria, material.descricao, usos.length ? `usado em ${usos.length} item(ns)` : "ainda sem item"]
      .filter(Boolean)
      .join(" · ");
    cartao.append(nome, meta);
    lista.appendChild(cartao);
  }
}

function renderItens() {
  const filtro = document.getElementById("filtro-itens").value.trim().toLowerCase();
  const lista = document.getElementById("lista-itens");
  lista.replaceChildren();
  const itens = (dados.itens || []).filter((item) => {
    const blob = `${item.nome} ${item.categoria} ${item.ferreiro} ${item.descricao}`.toLowerCase();
    return !filtro || blob.includes(filtro);
  });
  if (!itens.length) {
    const vazio = document.createElement("p");
    vazio.className = "meta";
    vazio.textContent = (dados.itens || []).length
      ? "Nenhum item corresponde ao filtro."
      : textoVazio("Nenhum item cadastrado.");
    lista.appendChild(vazio);
    return;
  }
  for (const item of itens) {
    const cartao = document.createElement("button");
    cartao.type = "button";
    cartao.className = `cartao${itemAtivo === item.id ? " ativo" : ""}`;
    const nome = document.createElement("strong");
    nome.textContent = item.nome;
    const meta = document.createElement("div");
    meta.className = "meta";
    const qtd = (dados.item_materiais || []).filter((row) => row.itemId === item.id).length;
    meta.textContent = [item.tipo, item.categoria, item.ferreiro, item.modelo, `${qtd} material(is)`].filter(Boolean).join(" · ");
    cartao.append(nome, meta);
    cartao.addEventListener("click", () => selecionarItem(item.id));
    lista.appendChild(cartao);
  }
}

function selecionarItem(id) {
  itemAtivo = id;
  const item = (dados.itens || []).find((row) => row.id === id);
  const detalhe = document.getElementById("detalhe-item");
  detalhe.replaceChildren();
  if (!item) return;
  const titulo = document.createElement("h3");
  titulo.textContent = item.nome;
  detalhe.appendChild(titulo);
  const meta = document.createElement("p");
  meta.textContent = [item.tipo, item.categoria, item.ferreiro, item.modelo || item.descricao].filter(Boolean).join(" · ") || "Sem detalhes extras.";
  detalhe.appendChild(meta);
  const materiais = (dados.item_materiais || []).filter((row) => row.itemId === id);
  const h = document.createElement("p");
  h.textContent = "Materiais deste item";
  detalhe.appendChild(h);
  const ul = document.createElement("ul");
  if (!materiais.length) {
    const li = document.createElement("li");
    li.textContent = "Nenhum material ligado a este item.";
    ul.appendChild(li);
  } else {
    for (const row of materiais) {
      const li = document.createElement("li");
      const qtd = row.quantidade !== null && row.quantidade !== undefined ? ` × ${row.quantidade}` : "";
      const exemplo = row.quantidadeExemplo ? " (quantidade de exemplo)" : "";
      li.textContent = `${row.materialNome}${qtd}${exemplo}`;
      ul.appendChild(li);
    }
  }
  detalhe.appendChild(ul);
  renderItens();
}

function renderTudo() {
  renderContribuicoes();
  renderMateriais();
  renderItens();
  desenharGrafo();
  if (experienciaAtiva) selecionarExperiencia(experienciaAtiva);
  if (itemAtivo) selecionarItem(itemAtivo);
}

function assinaturaDe(corpo) {
  return JSON.stringify({
    status: corpo.status,
    contagens: corpo.contagens,
    experiencias: (corpo.experiencias || []).map((item) => [item.id, item.nome, item.categoria]),
    contribuicoes: (corpo.contribuicoes || []).map((item) => [item.id, item.origemId, item.destinoId, item.peso, item.escala, item.influencia]),
    materiais: (corpo.materiais || []).map((item) => [item.id, item.nome]),
    itens: (corpo.itens || []).map((item) => [item.id, item.nome]),
    composicao: (corpo.item_materiais || []).map((item) => [item.itemId, item.materialId, item.quantidade]),
  });
}

function horaLeitura(iso) {
  if (!iso) return "";
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return "";
  return `Lido às ${data.toLocaleTimeString("pt-BR")}`;
}

async function carregar(opcoes) {
  const silencioso = Boolean(opcoes && opcoes.silencioso);
  if (carregando) return;
  carregando = true;
  const botao = document.getElementById("atualizar");
  if (!silencioso) {
    botao.disabled = true;
    setEstado("", "Carregando dados do servidor…");
    grafoVazio.textContent = "Carregando experiências…";
    grafoVazio.classList.remove("oculto");
  }
  try {
    const resposta = await fetch("/api/rpg", { cache: "no-store" });
    const corpo = await resposta.json();
    if (!resposta.ok || corpo.status === "error") {
      dados = {
        ...corpo,
        status: "error",
        experiencias: corpo.experiencias || [],
        contribuicoes: corpo.contribuicoes || [],
        materiais: corpo.materiais || [],
        itens: corpo.itens || [],
        item_materiais: corpo.item_materiais || [],
      };
      setEstado("erro", corpo.message || "Não foi possível ler os dados.");
      renderTudo();
      return;
    }
    const assinatura = assinaturaDe(corpo);
    const mudou = assinatura !== assinaturaAtual;
    dados = corpo;
    assinaturaAtual = assinatura;
    const tipo = corpo.status === "ok" ? "ok" : "aviso";
    const extras = [];
    if (corpo.contagens) {
      extras.push(
        `${corpo.contagens.experiencias} experiências`,
        `${corpo.contagens.contribuicoes} contribuições`,
        `${corpo.contagens.materiais} materiais`,
        `${corpo.contagens.itens} itens`
      );
    }
    const aviso = (corpo.avisos || []).join(" ");
    setEstado(tipo, [corpo.message, extras.join(" · "), horaLeitura(corpo.lidoEm), aviso].filter(Boolean).join(" — "));
    if (mudou || !silencioso) renderTudo();
  } catch (error) {
    if (!silencioso || !dados) {
      dados = {
        status: "error",
        experiencias: [],
        contribuicoes: [],
        materiais: [],
        itens: [],
        item_materiais: [],
      };
      setEstado("erro", "O servidor do app não respondeu. Confira se o processo está em execução.");
      renderTudo();
    }
  } finally {
    carregando = false;
    botao.disabled = false;
  }
}

function ligarGrafo() {
  const caixa = document.getElementById("grafo-caixa");
  caixa.addEventListener("pointerdown", (evento) => {
    if (evento.button !== 0) return;
    arraste.ativo = true;
    arraste.moveu = false;
    arraste.x = evento.clientX;
    arraste.y = evento.clientY;
    arraste.vistaX = vista.x;
    arraste.vistaY = vista.y;
    arraste.alvo = iconeDoEvento(evento.target);
    caixa.classList.add("arrastando");
    caixa.setPointerCapture(evento.pointerId);
  });
  caixa.addEventListener("pointermove", (evento) => {
    if (!arraste.ativo) return;
    const dx = evento.clientX - arraste.x;
    const dy = evento.clientY - arraste.y;
    if (Math.hypot(dx, dy) > 4) arraste.moveu = true;
    if (arraste.moveu) vistaManual = true;
    if (!arraste.moveu) return;
    vista.x = arraste.vistaX + dx;
    vista.y = arraste.vistaY + dy;
    aplicarVista();
  });
  function terminar(evento) {
    if (!arraste.ativo) return;
    caixa.classList.remove("arrastando");
    const icone = arraste.alvo;
    const foiClique = !arraste.moveu && icone;
    arraste.ativo = false;
    arraste.alvo = null;
    if (foiClique) selecionarExperiencia(icone.getAttribute("data-id"));
    if (evento && caixa.hasPointerCapture && caixa.hasPointerCapture(evento.pointerId)) {
      caixa.releasePointerCapture(evento.pointerId);
    }
  }
  caixa.addEventListener("pointerup", terminar);
  caixa.addEventListener("pointercancel", terminar);
  caixa.addEventListener("wheel", (evento) => {
    evento.preventDefault();
    vistaManual = true;
    zoomNoPonto(evento.deltaY < 0 ? 1.12 : 0.9, evento.clientX, evento.clientY);
  }, { passive: false });
  document.getElementById("zoom-mais").addEventListener("click", () => {
    vistaManual = true;
    zoomCentro(1.18);
  });
  document.getElementById("zoom-menos").addEventListener("click", () => {
    vistaManual = true;
    zoomCentro(0.84);
  });
  document.getElementById("zoom-reset").addEventListener("click", () => {
    vistaManual = true;
    enquadrar();
  });
  window.addEventListener("resize", () => {
    if (!vistaPronta) return;
    if (!vistaManual) vistaInicial();
    else aplicarVista();
  });
}

document.getElementById("atualizar").addEventListener("click", () => carregar());
document.getElementById("filtro-materiais").addEventListener("input", () => dados && renderMateriais());
document.getElementById("filtro-itens").addEventListener("input", () => dados && renderItens());
for (const botao of document.querySelectorAll(".aba")) {
  botao.addEventListener("click", () => mostrarAba(botao.dataset.aba));
}
window.addEventListener("focus", () => carregar({ silencioso: true }));
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") carregar({ silencioso: true });
});
setInterval(() => carregar({ silencioso: true }), INTERVALO_MS);

ligarGrafo();
carregar();
