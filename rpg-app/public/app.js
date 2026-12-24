const estadoEl = document.getElementById("estado");
const grafo = document.getElementById("grafo");
const grafoVazio = document.getElementById("grafo-vazio");

let dados = null;
let experienciaAtiva = null;
let itemAtivo = null;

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
  const colW = 248;
  const rowH = 86;
  const padX = 28;
  const padY = 28;
  const nodeW = 196;
  const nodeH = 58;
  const maxLinhas = Math.max(...niveis.map((nivel) => grupos.get(nivel).length), 1);
  const width = Math.max(760, padX * 2 + niveis.length * colW);
  const height = Math.max(460, padY * 2 + maxLinhas * rowH);
  grafo.setAttribute("viewBox", `0 0 ${width} ${height}`);
  grafo.setAttribute("width", String(width));
  grafo.setAttribute("height", String(height));
  grafo.style.minHeight = "0";

  const pos = new Map();
  niveis.forEach((nivel, coluna) => {
    const nos = grupos.get(nivel).slice().sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    nos.forEach((exp, linha) => {
      pos.set(exp.id, {
        x: padX + coluna * colW,
        y: padY + linha * rowH,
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
    const x1 = a.x + nodeW;
    const y1 = a.y + nodeH / 2;
    const x2 = b.x;
    const y2 = b.y + nodeH / 2;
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
    g.setAttribute("transform", `translate(${p.x}, ${p.y})`);
    g.style.cursor = "pointer";
    g.addEventListener("click", () => selecionarExperiencia(exp.id));

    const rect = document.createElementNS(ns, "rect");
    rect.setAttribute("width", String(nodeW));
    rect.setAttribute("height", String(nodeH));
    rect.setAttribute("rx", "10");
    rect.setAttribute("fill", experienciaAtiva === exp.id ? "#3a3024" : "#241e18");
    rect.setAttribute("stroke", experienciaAtiva === exp.id ? "#d4b483" : corCategoria(exp.categoria));
    rect.setAttribute("stroke-width", experienciaAtiva === exp.id ? "2.5" : "1.6");
    g.appendChild(rect);

    const nome = document.createElementNS(ns, "text");
    const linhas = quebrarNome(exp.nome, 26);
    nome.setAttribute("x", "10");
    nome.setAttribute("y", linhas.length > 1 ? "18" : "24");
    nome.setAttribute("fill", "#f3eadc");
    nome.setAttribute("font-size", "12");
    linhas.forEach((linha, index) => {
      const tspan = document.createElementNS(ns, "tspan");
      tspan.setAttribute("x", "10");
      tspan.setAttribute("dy", index === 0 ? "0" : "14");
      tspan.textContent = linha;
      nome.appendChild(tspan);
    });
    g.appendChild(nome);

    const cat = document.createElementNS(ns, "text");
    cat.setAttribute("x", "10");
    cat.setAttribute("y", linhas.length > 1 ? "50" : "42");
    cat.setAttribute("fill", corCategoria(exp.categoria));
    cat.setAttribute("font-size", "11");
    cat.textContent = exp.categoria || "Sem categoria";
    g.appendChild(cat);

    grafo.appendChild(g);
  }
}

function quebrarNome(valor, max) {
  const s = String(valor || "");
  if (s.length <= max) return [s];
  const corte = s.lastIndexOf(" ", max);
  if (corte < 8) return [s.slice(0, max - 1) + "…"];
  const resto = s.slice(corte + 1);
  return [s.slice(0, corte), resto.length > max ? resto.slice(0, max - 1) + "…" : resto];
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
  const meta = document.createElement("p");
  meta.textContent = [exp.categoria || "Sem categoria", exp.descricao].filter(Boolean).join(" · ");
  detalhe.appendChild(meta);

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

async function carregar() {
  const botao = document.getElementById("atualizar");
  botao.disabled = true;
  setEstado("", "Carregando dados do servidor…");
  grafoVazio.textContent = "Carregando experiências…";
  grafoVazio.classList.remove("oculto");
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
    dados = corpo;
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
    setEstado(tipo, [corpo.message, extras.join(" · "), aviso].filter(Boolean).join(" — "));
    renderTudo();
  } catch (error) {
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
  } finally {
    botao.disabled = false;
  }
}

document.getElementById("atualizar").addEventListener("click", carregar);
document.getElementById("filtro-materiais").addEventListener("input", () => dados && renderMateriais());
document.getElementById("filtro-itens").addEventListener("input", () => dados && renderItens());
for (const botao of document.querySelectorAll(".aba")) {
  botao.addEventListener("click", () => mostrarAba(botao.dataset.aba));
}

carregar();
