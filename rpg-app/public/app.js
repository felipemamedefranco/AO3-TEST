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
  const saidas = new Map(ids.map((id) => [id, []]));
  for (const link of contribuicoes) {
    if (!saidas.has(link.origemId) || !saidas.has(link.destinoId)) continue;
    if (link.origemId === link.destinoId) continue;
    saidas.get(link.origemId).push(link.destinoId);
  }
  const ateFim = new Map();
  const visitando = new Set();
  function distancia(id) {
    if (ateFim.has(id)) return ateFim.get(id);
    if (visitando.has(id)) return 0;
    visitando.add(id);
    let melhor = 0;
    for (const destino of saidas.get(id) || []) melhor = Math.max(melhor, 1 + distancia(destino));
    visitando.delete(id);
    ateFim.set(id, melhor);
    return melhor;
  }
  let maior = 0;
  for (const id of ids) maior = Math.max(maior, distancia(id));
  const profundidade = new Map();
  for (const id of ids) profundidade.set(id, maior - distancia(id));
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

  const raio = 24;
  const pos = posicionarPerto(experiencias, contribuicoes, raio);
  let maxX = 0;
  let maxY = 0;
  for (const ponto of pos.values()) {
    maxX = Math.max(maxX, ponto.x);
    maxY = Math.max(maxY, ponto.y);
  }
  const width = Math.max(760, maxX + raio + 36);
  const height = Math.max(460, maxY + raio + 36);
  grafo.setAttribute("viewBox", `0 0 ${width} ${height}`);
  grafo.setAttribute("width", String(width));
  grafo.setAttribute("height", String(height));
  grafo.style.minHeight = "0";
  grafo.dataset.largura = String(width);
  grafo.dataset.altura = String(height);

  const ns = "http://www.w3.org/2000/svg";
  const defs = document.createElementNS(ns, "defs");
  defs.innerHTML = `
    <marker id="seta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 0 L 10 5 L 0 10 z" fill="#d4b483"></path>
    </marker>
    ${gradienteMetal("combate", "#f3c7a4", "#c4763e", "#6d3518")}
    ${gradienteMetal("estudos", "#f7f8fa", "#c5ced6", "#6e7780")}
    ${gradienteMetal("treino", "#e4c79a", "#a9783e", "#5a3b1c")}
    ${gradienteMetal("maestria", "#fff1c9", "#d4a24a", "#7a5418")}
    ${gradienteMetal("outro", "#efe4d4", "#b7a48c", "#5c5144")}`;
  grafo.appendChild(defs);

  for (const link of contribuicoes) {
    const a = pos.get(link.origemId);
    const b = pos.get(link.destinoId);
    if (!a || !b) continue;
    const path = document.createElementNS(ns, "path");
    const inicio = pontoNaBorda(a, b, raio + 2);
    const fim = pontoNaBorda(b, a, raio + 4);
    const mx = (inicio.x + fim.x) / 2;
    const my = (inicio.y + fim.y) / 2;
    path.setAttribute("d", `M ${inicio.x} ${inicio.y} Q ${mx} ${my}, ${fim.x} ${fim.y}`);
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

function gradienteMetal(id, claro, meio, escuro) {
  return `
    <radialGradient id="esfera-${id}" cx="35%" cy="30%" r="70%">
      <stop offset="0%" stop-color="${claro}"/>
      <stop offset="55%" stop-color="${meio}"/>
      <stop offset="100%" stop-color="${escuro}"/>
    </radialGradient>
    <linearGradient id="aro-${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${claro}"/>
      <stop offset="45%" stop-color="${meio}"/>
      <stop offset="100%" stop-color="${escuro}"/>
    </linearGradient>`;
}

function chaveTipo(categoria) {
  const chave = String(categoria || "").toLowerCase();
  if (chave.includes("combate")) return "combate";
  if (chave.includes("estudo")) return "estudos";
  if (chave.includes("trein")) return "treino";
  if (chave.includes("maestr")) return "maestria";
  return "outro";
}

function pontoNaBorda(de, para, raio) {
  const dx = para.x - de.x;
  const dy = para.y - de.y;
  const dist = Math.hypot(dx, dy) || 1;
  return { x: de.x + (dx / dist) * raio, y: de.y + (dy / dist) * raio };
}

function posicionarPerto(experiencias, contribuicoes, raio) {
  const profundidade = camadas(experiencias, contribuicoes);
  const porId = new Map(experiencias.map((exp) => [exp.id, exp]));
  const vizinhos = new Map(experiencias.map((exp) => [exp.id, []]));
  for (const link of contribuicoes) {
    if (!vizinhos.has(link.origemId) || !vizinhos.has(link.destinoId)) continue;
    vizinhos.get(link.origemId).push(link.destinoId);
    vizinhos.get(link.destinoId).push(link.origemId);
  }
  const colunas = new Map();
  for (const exp of experiencias) {
    const nivel = profundidade.get(exp.id) || 0;
    if (!colunas.has(nivel)) colunas.set(nivel, []);
    colunas.get(nivel).push(exp.id);
  }
  const niveis = [...colunas.keys()].sort((a, b) => a - b);
  const ordem = new Map();
  for (const nivel of niveis) {
    colunas.get(nivel).sort((a, b) => porId.get(a).nome.localeCompare(porId.get(b).nome, "pt-BR"));
    colunas.get(nivel).forEach((id, index) => ordem.set(id, index));
  }
  const saidas = new Map(experiencias.map((exp) => [exp.id, []]));
  for (const link of contribuicoes) {
    if (saidas.has(link.origemId) && porId.has(link.destinoId)) saidas.get(link.origemId).push(link.destinoId);
  }
  const colW = 118;
  const rowH = 92;
  const pad = 48;
  const pos = new Map();
  const pai = new Map(experiencias.map((exp) => [exp.id, exp.id]));
  function raiz(id) {
    while (pai.get(id) !== id) {
      pai.set(id, pai.get(pai.get(id)));
      id = pai.get(id);
    }
    return id;
  }
  for (const link of contribuicoes) {
    if (!pai.has(link.origemId) || !pai.has(link.destinoId)) continue;
    pai.set(raiz(link.origemId), raiz(link.destinoId));
  }
  const grupos = new Map();
  for (const exp of experiencias) {
    const chave = raiz(exp.id);
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(exp.id);
  }
  let baseY = pad + raio;
  for (const idsGrupo of grupos.values()) {
    const locais = posicionarGrupo(idsGrupo, saidas, porId, profundidade, colW, rowH, pad, raio);
    let altura = 0;
    for (const [id, ponto] of locais) {
      pos.set(id, { x: ponto.x, y: ponto.y + baseY - (pad + raio) });
      altura = Math.max(altura, ponto.y);
    }
    baseY = altura + baseY - (pad + raio) + rowH;
  }
  return pos;
}

function posicionarGrupo(idsGrupo, saidas, porId, profundidade, colW, rowH, pad, raio) {
  const membros = new Set(idsGrupo);
  const colunas = new Map();
  for (const id of idsGrupo) {
    const nivel = profundidade.get(id) || 0;
    if (!colunas.has(nivel)) colunas.set(nivel, []);
    colunas.get(nivel).push(id);
  }
  const niveis = [...colunas.keys()].sort((a, b) => a - b);
  const pos = new Map();
  const baseY = pad + raio;
  const entradas = new Map(idsGrupo.map((id) => [id, []]));
  for (const id of idsGrupo) {
    for (const destino of saidas.get(id) || []) {
      if (membros.has(destino)) entradas.get(destino).push(id);
    }
  }
  const encaixar = (y) => baseY + Math.round((y - baseY) / rowH) * rowH;
  const colocarColuna = (ids, desejadoDe) => {
    const ocupados = [];
    const livre = (y) => ocupados.every((usado) => Math.abs(usado - y) >= rowH - 1);
    const escolher = (alvo) => {
      let y = encaixar(alvo);
      if (livre(y)) return y;
      let passo = 1;
      while (!livre(y + passo * rowH) && (y - passo * rowH < baseY || !livre(y - passo * rowH))) passo += 1;
      const abaixo = y + passo * rowH;
      const acima = y - passo * rowH;
      return acima >= baseY && livre(acima) ? acima : abaixo;
    };
    const pendentes = [];
    for (const id of ids) {
      const alvo = desejadoDe(id);
      if (alvo == null) {
        pendentes.push(id);
        continue;
      }
      const y = encaixar(alvo);
      if (!livre(y)) {
        pendentes.push(id);
        continue;
      }
      ocupados.push(y);
      pos.set(id, { x: pad + niveis.indexOf(profundidade.get(id) || 0) * colW + raio, y });
    }
    pendentes.sort((a, b) => {
      const ya = desejadoDe(a);
      const yb = desejadoDe(b);
      if (ya == null && yb == null) return porId.get(a).nome.localeCompare(porId.get(b).nome, "pt-BR");
      if (ya == null) return 1;
      if (yb == null) return -1;
      return ya - yb || porId.get(a).nome.localeCompare(porId.get(b).nome, "pt-BR");
    });
    let proxima = 0;
    for (const id of pendentes) {
      const alvo = desejadoDe(id);
      const y = escolher(alvo == null ? baseY + proxima * rowH : alvo);
      ocupados.push(y);
      pos.set(id, { x: pad + niveis.indexOf(profundidade.get(id) || 0) * colW + raio, y });
      if (alvo == null) proxima = Math.round((y - baseY) / rowH) + 1;
    }
  };
  for (const nivel of [...niveis].reverse()) {
    const ids = colunas.get(nivel).slice();
    colocarColuna(ids, (id) => {
      const destinos = (saidas.get(id) || []).filter((viz) => membros.has(viz) && pos.has(viz));
      if (!destinos.length) return null;
      return destinos.reduce((soma, viz) => soma + pos.get(viz).y, 0) / destinos.length;
    });
  }
  const mediaVizinhos = (id) => {
    const vizinhos = [...(saidas.get(id) || []), ...(entradas.get(id) || [])].filter((viz) => membros.has(viz) && pos.has(viz));
    if (!vizinhos.length) return pos.get(id).y;
    return vizinhos.reduce((soma, viz) => soma + pos.get(viz).y, 0) / vizinhos.length;
  };
  for (let volta = 0; volta < 3; volta += 1) {
    for (const nivel of niveis) colocarColuna(colunas.get(nivel), mediaVizinhos);
    for (const nivel of [...niveis].reverse()) colocarColuna(colunas.get(nivel), mediaVizinhos);
  }
  let menor = Infinity;
  for (const ponto of pos.values()) menor = Math.min(menor, ponto.y);
  if (Number.isFinite(menor) && menor !== baseY) {
    const ajuste = baseY - menor;
    for (const ponto of pos.values()) ponto.y += ajuste;
  }
  return pos;
}

function svgEl(ns, nome, attrs) {
  const el = document.createElementNS(ns, nome);
  for (const [chave, valor] of Object.entries(attrs)) el.setAttribute(chave, valor);
  return el;
}

function textoIcone(exp) {
  return `${exp.codigo || ""} ${exp.nome || ""}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

function assuntoIcone(exp) {
  const textoNome = textoIcone(exp);
  if (textoNome.includes("piromancia demoniaca") || textoNome.includes("piromancia_demoniaca")) return "fogo-verde";
  if (textoNome.includes("piromante") && textoNome.includes("trevas")) return "piromante-trevas";
  if (textoNome.includes("piromancia") && textoNome.includes("trevas")) return "fogo-trevas";
  if (textoNome.includes("invocacao") && textoNome.includes("besta")) return "invocacao-besta";
  if (textoNome.includes("invocacao") && textoNome.includes("demonio")) return "invocacao-demonio";
  if (textoNome.includes("invocacao") && textoNome.includes("morto")) return "invocacao-morto";
  if (textoNome.includes("invocacao") && textoNome.includes("golen")) return "invocacao-golem";
  if (textoNome.includes("invocacao") && textoNome.includes("espectro")) return "invocacao-espectro";
  if (textoNome.includes("flecha")) return "flecha-fenix";
  if (textoNome.includes("invocador")) return "invocador";
  if (textoNome.includes("necromante")) return "necromante";
  if (textoNome.includes("morto")) return "morto-vivo";
  if (textoNome.includes("necromancia")) return "caveira";
  if (textoNome.includes("golen")) return "golem";
  if (textoNome.includes("espectro")) return "espectro";
  if (textoNome.includes("arcan")) return "arcano";
  if (textoNome.includes("metamorfose") && textoNome.includes("druid")) return "metamorfose-druida";
  if (textoNome.includes("metamorfose") && textoNome.includes("vampir")) return "metamorfose-vampiro";
  if (textoNome.includes("metamorfose")) return "metamorfose";
  if (textoNome.includes("hemomante")) return "hemomante";
  if (textoNome.includes("hemomancia")) return "sangue";
  if (textoNome.includes("druida")) return "druida";
  if (textoNome.includes("druid")) return "folha";
  if (textoNome.includes("vampir")) return "vampiro";
  if (textoNome.includes("flutua")) return "flutuacao";
  if (textoNome.includes("selamento")) return "selo";
  if (textoNome.includes("portai")) return "portal";
  if (textoNome.includes("aeromancia")) return "vento";
  if (textoNome.includes("goblin")) return "goblin";
  if (textoNome.includes("barganha")) return "barganha";
  if (textoNome.includes("fenix")) return "fenix";
  if (textoNome.includes("arco")) return "arco";
  if (textoNome.includes("piromant") && textoNome.includes("demon")) return "piromante-demonio";
  if (textoNome.includes("piromant")) return "piromante";
  if (textoNome.includes("demon")) return "demonio";
  if (textoNome.includes("besta")) return "besta";
  if (textoNome.includes("adaga")) return "adaga";
  if (textoNome.includes("haste")) return "lanca";
  if (textoNome.includes("duas maos") || textoNome.includes("duas_maos")) return "espada-duas";
  if (textoNome.includes("uma mao") || textoNome.includes("uma_mao")) return "espada-uma";
  if (textoNome.includes("criomante")) return "criomante";
  if (textoNome.includes("criomanc")) return "gelo";
  if (textoNome.includes("geomante")) return "geomante";
  if (textoNome.includes("geomanc")) return "pico";
  if (textoNome.includes("usuarios de feiticos de trovao") || textoNome.includes("usuarios_feiticos_trovao")) return "conjurador-trovao";
  if (textoNome.includes("feiticos de trovao") || textoNome.includes("feiticos_trovao")) return "raio";
  if (textoNome.includes("elementalismo")) return "elementalismo";
  if (textoNome.includes("invocacao") && (textoNome.includes("elemental de fogo") || textoNome.includes("elemental_fogo"))) return "invocacao-elemental-fogo";
  if (textoNome.includes("invocacao") && (textoNome.includes("elemental de agua") || textoNome.includes("elemental_agua"))) return "invocacao-elemental-agua";
  if (textoNome.includes("invocacao") && (textoNome.includes("elemental de terra") || textoNome.includes("elemental_terra"))) return "invocacao-elemental-terra";
  if (textoNome.includes("invocacao") && (textoNome.includes("elemental de ar") || textoNome.includes("elemental_ar"))) return "invocacao-elemental-ar";
  if (textoNome.includes("invocacao") && (textoNome.includes("elemental de trovao") || textoNome.includes("elemental_trovao"))) return "invocacao-elemental-trovao";
  if (textoNome.includes("invocacao") && textoNome.includes("elementa")) return "invocacao-elementais";
  if (textoNome.includes("elementa") && textoNome.includes("fogo")) return "elemental-fogo";
  if (textoNome.includes("elementa") && textoNome.includes("agua")) return "elemental-agua";
  if (textoNome.includes("elementa") && textoNome.includes("terra")) return "elemental-terra";
  if (textoNome.includes("elementa") && (textoNome.includes(" de ar") || textoNome.includes("_ar"))) return "elemental-ar";
  if (textoNome.includes("elementa") && textoNome.includes("trovao")) return "elemental-trovao";
  if (textoNome.includes("piromanc") || textoNome.includes("fogo")) return "fogo";
  if (textoNome.includes("invoca")) return "invocacao";
  return "marca";
}

function desenharAssunto(grupo, assunto, ns) {
  const traco = { fill: "none", stroke: "#fff8ee", "stroke-width": "1.8", "stroke-linecap": "round", "stroke-linejoin": "round" };
  if (assunto === "fogo") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#ff7a2f", d: "M0 12 C-8 8 -9 1 -4 -3 C-3 2 -1 -1 0 -11 C2 -4 8 -2 7 5 C6 10 3 12 0 12 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#ffe08a", d: "M0 8 C-3 6 -3 2 0 -1 C2 2 3 3 2 6 C2 8 1 8 0 8 Z" }));
  } else if (assunto === "fogo-verde") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#1d4a32", d: "M0 12 C-8 8 -9 1 -4 -3 C-3 2 -1 -1 0 -11 C2 -4 8 -2 7 5 C6 10 3 12 0 12 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#3f8f58", d: "M0 10 C-5 7 -6 2 -2 -2 C-1 2 0 -1 1 -8 C3 -2 6 0 5 5 C4 8 2 10 0 10 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#163826", d: "M0 7 C-2.4 5.4 -2.4 2.4 0 0.2 C1.8 2.2 2.2 3.4 1.6 5.4 C1.2 6.6 0.6 7 0 7 Z" }));
  } else if (assunto === "piromante") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#c46a45", d: "M-6 2 C-6 -3 -3 -6 0 -6 C3 -6 6 -3 6 2 C6 6 3 9 0 9 C-3 9 -6 6 -6 2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#3d2418", d: "M-8 1 C-7 -8 7 -8 8 1 L5 -1 C4 -5 -4 -5 -5 -1 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#ffb347", d: "M7 2 C10 0 11 -3 9 -6 C12 -3 13 1 10 4 C9 5 8 4 7 2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#1b1612", d: "M-3 1 H-1.2 V2.6 H-3 Z M1.2 1 H3 V2.6 H1.2 Z" }));
  } else if (assunto === "piromante-demonio") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#6e2a40", d: "M-6 2 C-6 -3 -3 -6 0 -6 C3 -6 6 -3 6 2 C6 7 3 10 0 10 C-3 10 -6 7 -6 2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#f0c27a", d: "M-5 -4 L-11 -12 L-2 -6 Z M5 -4 L11 -12 L2 -6 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#ff8a3d", d: "M6 3 C10 1 11 -2 9 -5 C13 -2 13 3 9 5 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#1b1612", d: "M-3 1 H-1.2 V2.6 H-3 Z M1.2 1 H3 V2.6 H1.2 Z" }));
  } else if (assunto === "demonio") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#7a3048", d: "M-6 1 C-6 -4 -3 -7 0 -7 C3 -7 6 -4 6 1 C6 7 3 10 0 10 C-3 10 -6 7 -6 1 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#f2d2a2", d: "M-5 -5 L-10 -12 L-3 -7 Z M5 -5 L10 -12 L3 -7 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#1b1612", d: "M-3 1 H-1.2 V2.6 H-3 Z M1.2 1 H3 V2.6 H1.2 Z" }));
  } else if (assunto === "besta") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#c9844a", d: "M-8 2 C-8 -4 -5 -7 0 -7 C5 -7 8 -4 8 2 C8 6 5 8 0 8 C-5 8 -8 6 -8 2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#8a4e28", d: "M-7 -3 L-12 -10 L-4 -5 Z M7 -3 L12 -10 L4 -5 Z" }));
    grupo.appendChild(svgEl(ns, "ellipse", { cx: "0", cy: "5", rx: "4.2", ry: "3", fill: "#e7c09a" }));
    grupo.appendChild(svgEl(ns, "circle", { cx: "-1.6", cy: "5", r: "0.7", fill: "#1b1612" }));
    grupo.appendChild(svgEl(ns, "circle", { cx: "1.6", cy: "5", r: "0.7", fill: "#1b1612" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#1b1612", d: "M-3.2 0 H-1.4 V1.8 H-3.2 Z M1.4 0 H3.2 V1.8 H1.4 Z" }));
  } else if (assunto === "goblin") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#7dba55", d: "M-6 2 C-6 -3 -3 -6 0 -6 C3 -6 6 -3 6 2 C6 7 3 10 0 10 C-3 10 -6 7 -6 2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#d7f0b0", d: "M-6 -1 L-12 -6 L-5 -3 Z M6 -1 L12 -6 L5 -3 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#1b1612", d: "M-3 1 H-1.3 V2.5 H-3 Z M1.3 1 H3 V2.5 H1.3 Z" }));
  } else if (assunto === "fenix") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#ff8a3d", d: "M-12 2 C-7 -1 -4 -6 0 -8 C4 -6 7 -1 12 2 C7 1 4 4 0 7 C-4 4 -7 1 -12 2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#ffe08a", d: "M0 -8 L2 -2 L0 6 L-2 -2 Z" }));
  } else if (assunto === "flecha" || assunto === "flecha-fenix") {
    grupo.appendChild(svgEl(ns, "path", { ...traco, stroke: "#f0d7a4", "stroke-width": "2", d: "M-9 8 L6 -6" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#ff7a2f", d: "M2 -8 C6 -12 11 -12 12 -7 C8 -8 6 -4 4 -2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#ffe08a", d: "M7 -10 C9 -11 11 -10 10 -8 C9 -8 8 -8 7 -10 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#ffb347", d: "M-8 4 C-12 2 -13 -2 -10 -4 C-9 -1 -7 1 -8 4 Z" }));
  } else if (assunto === "arco") {
    grupo.appendChild(svgEl(ns, "path", { ...traco, stroke: "#e7c27a", "stroke-width": "2.2", d: "M-3 -11 C8 -7 8 7 -3 11" }));
    grupo.appendChild(svgEl(ns, "path", { ...traco, stroke: "#fff8ee", d: "M-3 -11 L-3 11" }));
    grupo.appendChild(svgEl(ns, "path", { ...traco, stroke: "#f0d7a4", d: "M-3 0 L9 0" }));
  } else if (assunto === "invocacao") {
    grupo.appendChild(svgEl(ns, "ellipse", { cx: "0", cy: "0", rx: "10", ry: "6.5", fill: "none", stroke: "#d7c4ff", "stroke-width": "2" }));
    grupo.appendChild(svgEl(ns, "ellipse", { cx: "0", cy: "0", rx: "5.5", ry: "3.4", fill: "none", stroke: "#f4e9ff", "stroke-width": "1.3" }));
  } else if (assunto === "barganha") {
    grupo.appendChild(svgEl(ns, "path", { ...traco, stroke: "#f0d7a4", d: "M-9 -2 H9" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#f0d7a4", d: "M-8 0 L-4 7 L-12 7 Z M8 0 L12 7 L4 7 Z" }));
    grupo.appendChild(svgEl(ns, "path", { ...traco, stroke: "#fff8ee", d: "M0 -8 V8" }));
  } else if (assunto === "fogo-trevas") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#1a1218", d: "M0 12 C-8 8 -9 1 -4 -3 C-3 2 -1 -1 0 -11 C2 -4 8 -2 7 5 C6 10 3 12 0 12 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#7a3ea8", d: "M0 9 C-4 7 -4 2 -1 -1 C0 2 1 2 2 0 C4 3 3 7 0 9 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#d7b4f2", d: "M0 6 C-1.4 5 -1.4 3 0 1.6 C1.2 3 1.2 4.6 0 6 Z" }));
  } else if (assunto === "piromante-trevas") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#c9b7a4", d: "M-6 2 C-6 -3 -3 -6 0 -6 C3 -6 6 -3 6 2 C6 6 3 9 0 9 C-3 9 -6 6 -6 2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#1a1218", d: "M-8 1 C-7 -8 7 -8 8 1 L5 -1 C4 -5 -4 -5 -5 -1 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#7a3ea8", d: "M7 3 C11 1 12 -3 9 -6 C13 -3 13 2 9 5 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#1b1612", d: "M-3 1 H-1.2 V2.6 H-3 Z M1.2 1 H3 V2.6 H1.2 Z" }));
  } else if (assunto === "caveira") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#e7dcc8", d: "M-7 1 C-7 -5 -4 -9 0 -9 C4 -9 7 -5 7 1 C7 4 5 6 4 7 V10 H-4 V7 C-5 6 -7 4 -7 1 Z" }));
    grupo.appendChild(svgEl(ns, "circle", { cx: "-2.6", cy: "0", r: "1.7", fill: "#1b1612" }));
    grupo.appendChild(svgEl(ns, "circle", { cx: "2.6", cy: "0", r: "1.7", fill: "#1b1612" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#1b1612", d: "M-1 3.2 H1 L0 5.2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#b7c0c8", "stroke-width": "1.2", d: "M0 -9 C2 -12 1 -14 -1 -15" }));
  } else if (assunto === "necromante") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#3a3148", d: "M-8 8 C-8 -2 -5 -8 0 -10 C5 -8 8 -2 8 8 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#e7dcc8", d: "M-4 2 C-4 -2 -2 -4 0 -4 C2 -4 4 -2 4 2 C4 5 2 7 0 7 C-2 7 -4 5 -4 2 Z" }));
    grupo.appendChild(svgEl(ns, "circle", { cx: "-1.5", cy: "1.5", r: "0.9", fill: "#1b1612" }));
    grupo.appendChild(svgEl(ns, "circle", { cx: "1.5", cy: "1.5", r: "0.9", fill: "#1b1612" }));
  } else if (assunto === "morto-vivo") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#c5d0b8", d: "M-7 1 C-7 -5 -4 -8 0 -8 C4 -8 7 -5 7 1 C7 5 4 8 0 9 C-4 8 -7 5 -7 1 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#1b1612", d: "M-3.4 -1 H-1.2 V1.4 H-3.4 Z M1.2 -1 H3.4 V1.4 H1.2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#6d7a62", "stroke-width": "1.2", d: "M-2 4 H2 M0 -8 L1 -4" }));
  } else if (assunto === "golem") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#8d8478", d: "M-8 3 H-5 V-2 C-5 -6 -2 -8 0 -8 C2 -8 5 -6 5 -2 V3 H8 V8 H-8 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#4e4840", "stroke-width": "1.2", d: "M-2 -5 L0 -1 L-1 3 M3 -3 L2 2" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#1b1612", d: "M-2.6 -1 H-1 V0.6 H-2.6 Z M1 -1 H2.6 V0.6 H1 Z" }));
  } else if (assunto === "espectro") {
    grupo.appendChild(svgEl(ns, "path", { fill: "rgba(196, 214, 230, 0.82)", d: "M-6 8 C-7 2 -6 -6 0 -9 C6 -6 7 2 6 8 C3 6 2 9 0 7 C-2 9 -3 6 -6 8 Z" }));
    grupo.appendChild(svgEl(ns, "circle", { cx: "-2", cy: "-1", r: "1", fill: "#1b2833" }));
    grupo.appendChild(svgEl(ns, "circle", { cx: "2", cy: "-1", r: "1", fill: "#1b2833" }));
  } else if (assunto === "invocador") {
    grupo.appendChild(svgEl(ns, "ellipse", { cx: "0", cy: "7", rx: "8", ry: "3", fill: "none", stroke: "#d7c4ff", "stroke-width": "1.4" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#4a3d68", d: "M-5 5 C-5 -2 -3 -7 0 -8 C3 -7 5 -2 5 5 Z" }));
    grupo.appendChild(svgEl(ns, "circle", { cx: "0", cy: "-1", r: "2.2", fill: "#e7dcc8" }));
  } else if (assunto && assunto.startsWith("invocacao-")) {
    grupo.appendChild(svgEl(ns, "ellipse", { cx: "0", cy: "8", rx: "9", ry: "3.2", fill: "none", stroke: "#d7c4ff", "stroke-width": "1.5" }));
    const ser = document.createElementNS(ns, "g");
    ser.setAttribute("transform", "translate(0,-2) scale(0.78)");
    const interno = assunto === "invocacao-besta" ? "besta"
      : assunto === "invocacao-demonio" ? "demonio"
      : assunto === "invocacao-morto" ? "morto-vivo"
      : assunto === "invocacao-golem" ? "golem"
      : "espectro";
    desenharAssunto(ser, interno, ns);
    grupo.appendChild(ser);
  } else if (assunto === "arcano") {
    grupo.appendChild(svgEl(ns, "circle", { r: "8", fill: "none", stroke: "#d7c4ff", "stroke-width": "1.6" }));
    grupo.appendChild(svgEl(ns, "circle", { r: "1.5", fill: "#f4e9ff" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#f4e9ff", "stroke-width": "1.3", d: "M0 -8 V-5 M6.5 4 L4 2.6 M-6.5 4 L-4 2.6" }));
  } else if (assunto === "druida") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#c9b08a", d: "M-4 3 C-4 -1 -2 -4 0 -4 C2 -4 4 -1 4 3 C4 6 2 8 0 8 C-2 8 -4 6 -4 3 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#3f7a45", d: "M-8 2 C-6 -8 6 -8 8 2 C4 -1 2 -2 0 -2 C-2 -2 -4 -1 -8 2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#7dba55", d: "M-7 -1 L-11 -5 L-5 -3 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#c4a46a", "stroke-width": "1.5", d: "M6 -6 V9" }));
  } else if (assunto === "folha") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#6faf62", d: "M0 8 C-8 4 -8 -4 0 -10 C8 -4 8 4 0 8 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#d7efd2", "stroke-width": "1.2", d: "M0 7 V-7" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#8a6232", "stroke-width": "1.6", d: "M-6 9 H6" }));
  } else if (assunto === "sangue") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#c4333a", d: "M0 -10 C4 -4 7 0 7 4 C7 8 4 10 0 10 C-4 10 -7 8 -7 4 C-7 0 -4 -4 0 -10 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#f0a0a4", d: "M-2 2 C-2 0 -1 -1 0 -1 C0 2 -1 4 -2 4 Z" }));
  } else if (assunto === "hemomante") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#5a2430", d: "M-7 8 C-7 -1 -4 -7 0 -9 C4 -7 7 -1 7 8 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#e7dcc8", d: "M-3.5 1 C-3.5 -2 -2 -3.5 0 -3.5 C2 -3.5 3.5 -2 3.5 1 C3.5 4 2 5.5 0 5.5 C-2 5.5 -3.5 4 -3.5 1 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#c4333a", d: "M6 -2 C8 0 8 3 6 4 C5 2 5 0 6 -2 Z" }));
  } else if (assunto === "vampiro") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#efe6dc", d: "M-6 1 C-6 -5 -3 -8 0 -8 C3 -8 6 -5 6 1 C6 6 3 9 0 9 C-3 9 -6 6 -6 1 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#2a2030", d: "M-6 -2 C-4 -8 4 -8 6 -2 L3 -3 C2 -6 -2 -6 -3 -3 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#1b1612", d: "M-2.6 0 H-1.2 V1.6 H-2.6 Z M1.2 0 H2.6 V1.6 H1.2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#fff8ee", d: "M-2 4 L-1.2 7 L-0.4 4 Z M0.4 4 L1.2 7 L2 4 Z" }));
  } else if (assunto === "flutuacao") {
    grupo.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#f0d7a4", "stroke-width": "1.4", d: "M-8 8 H8" }));
    grupo.appendChild(svgEl(ns, "circle", { cx: "0", cy: "-1", r: "4", fill: "#d7c4ff" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#fff8ee", "stroke-width": "1.3", d: "M-6 -4 V-9 M-6 -9 L-8 -7 M-6 -9 L-4 -7 M6 -4 V-9 M6 -9 L4 -7 M6 -9 L8 -7" }));
  } else if (assunto === "selo") {
    grupo.appendChild(svgEl(ns, "circle", { r: "8", fill: "#8a3030", stroke: "#f0d7a4", "stroke-width": "1.4" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#f0d7a4", d: "M-8 -1.4 H8 V1.4 H-8 Z" }));
    grupo.appendChild(svgEl(ns, "circle", { r: "2.2", fill: "#f3eadc" }));
  } else if (assunto === "portal") {
    grupo.appendChild(svgEl(ns, "ellipse", { cx: "0", cy: "0", rx: "6.5", ry: "10", fill: "#1a1424", stroke: "#d7c4ff", "stroke-width": "1.8" }));
    grupo.appendChild(svgEl(ns, "ellipse", { cx: "0", cy: "0", rx: "3.2", ry: "6", fill: "#0c0a10" }));
  } else if (assunto === "vento") {
    grupo.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#d6e6f7", "stroke-width": "1.6", "stroke-linecap": "round", d: "M-8 -4 C-2 -8 4 -6 6 -2 C2 -3 -2 -1 -4 2" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#eef6ff", "stroke-width": "1.6", "stroke-linecap": "round", d: "M-7 2 C-1 -1 5 1 7 5 C3 3 -1 4 -3 7" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#9eb6d0", "stroke-width": "1.5", "stroke-linecap": "round", d: "M-6 7 C0 5 4 7 6 9" }));
  } else if (assunto === "metamorfose") {
    grupo.appendChild(svgEl(ns, "circle", { cx: "-4", cy: "-3", r: "2.2", fill: "#e7dcc8" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#e7dcc8", d: "M-7 8 C-7 2 -5 0 -4 0 C-3 0 -1 2 -1 8 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#c9844a", d: "M2 2 C2 -2 5 -4 8 -2 C10 0 9 4 6 6 C4 7 2 5 2 2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#f0d7a4", "stroke-width": "1.3", d: "M-1 -6 C2 -8 5 -6 6 -3" }));
  } else if (assunto === "metamorfose-druida") {
    grupo.appendChild(svgEl(ns, "circle", { cx: "-5", cy: "-2", r: "2", fill: "#e7dcc8" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#e7dcc8", d: "M-8 8 C-8 2 -6 0 -5 0 C-4 0 -2 2 -2 8 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#c9844a", d: "M1 1 C1 -3 4 -5 7 -3 C9 -1 8 4 5 6 C3 7 1 5 1 1 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#6faf62", d: "M6 -8 C9 -6 8 -3 5 -4 C5 -6 5 -7 6 -8 Z" }));
  } else if (assunto === "metamorfose-vampiro") {
    grupo.appendChild(svgEl(ns, "circle", { cx: "-5", cy: "-2", r: "2", fill: "#efe6dc" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#efe6dc", d: "M-8 8 C-8 2 -6 0 -5 0 C-4 0 -2 2 -2 8 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#3a3148", d: "M1 1 C3 -3 6 -4 8 -1 C6 0 8 2 9 3 C6 2 5 4 3 5 C2 3 1 3 1 1 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#fff8ee", d: "M-5.4 3 L-4.8 5.4 L-4.2 3 Z" }));
  } else if (assunto === "adaga") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#f0d7a4", d: "M-2 -8 L3 -8 L2 2 L-1 2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#e7c27a", d: "M-4 2 H4 V4 H-4 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#fff8ee", d: "M-1 4 H2 V9 H-1 Z" }));
  } else if (assunto === "lanca") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#f0d7a4", d: "M0 -11 L3 -5 H-3 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#e7c27a", d: "M-1 -5 H1 V10 H-1 Z" }));
  } else if (assunto === "espada-uma") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#f0d7a4", d: "M-1.4 -9 L1.4 -9 L1.6 3 H-1.6 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#e7c27a", d: "M-4 3 H4 V5 H-4 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#fff8ee", d: "M-1 5 H1 V9 H-1 Z" }));
  } else if (assunto === "espada-duas") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#f0d7a4", d: "M-1.6 -11 L1.6 -11 L1.8 1 H-1.8 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#e7c27a", d: "M-5 1 H5 V3.2 H-5 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#fff8ee", d: "M-1.1 3.2 H1.1 V11 H-1.1 Z" }));
  } else if (assunto === "gelo") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#9ed7f2", d: "M0 -10 L7 -3 L4 9 L-4 9 L-7 -3 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#e8f7ff", d: "M0 -6 L3 -2 L0 4 L-3 -2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#d7f1ff", "stroke-width": "1", d: "M0 -10 V9 M-7 -3 H7" }));
  } else if (assunto === "criomante") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#d5e4ef", d: "M-6 2 C-6 -3 -3 -6 0 -6 C3 -6 6 -3 6 2 C6 6 3 9 0 9 C-3 9 -6 6 -6 2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#f4fbff", d: "M-8 1 C-7 -8 7 -8 8 1 L5 -1 C4 -5 -4 -5 -5 -1 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#9ed7f2", d: "M8 -2 L11 1 L8 4 L5 1 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#1b1612", d: "M-3 1 H-1.2 V2.6 H-3 Z M1.2 1 H3 V2.6 H1.2 Z" }));
  } else if (assunto === "raio") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#ffe08a", d: "M2 -11 L-5 1 H0 L-2 11 L7 -2 H2 Z" }));
  } else if (assunto === "conjurador-trovao") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#d5c7a4", d: "M-6 2 C-6 -3 -3 -6 0 -6 C3 -6 6 -3 6 2 C6 6 3 9 0 9 C-3 9 -6 6 -6 2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#3d3424", d: "M-8 1 C-7 -8 7 -8 8 1 L5 -1 C4 -5 -4 -5 -5 -1 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#ffe08a", d: "M8 -4 L5 1 H8 L6 6 L11 0 H8 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#1b1612", d: "M-3 1 H-1.2 V2.6 H-3 Z M1.2 1 H3 V2.6 H1.2 Z" }));
  } else if (assunto === "pico") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#8d8478", d: "M0 -10 L8 9 H-8 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#5c564e", d: "M0 -10 L3 9 H0 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#3f3a34", "stroke-width": "1.2", d: "M-1 -2 L1 3" }));
  } else if (assunto === "geomante") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#c4b49a", d: "M-6 2 C-6 -3 -3 -6 0 -6 C3 -6 6 -3 6 2 C6 6 3 9 0 9 C-3 9 -6 6 -6 2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#6b5a45", d: "M-8 1 C-7 -8 7 -8 8 1 L5 -1 C4 -5 -4 -5 -5 -1 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#8d8478", d: "M7 1 L11 4 L8 7 L5 4 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#1b1612", d: "M-3 1 H-1.2 V2.6 H-3 Z M1.2 1 H3 V2.6 H1.2 Z" }));
  } else if (assunto === "elementalismo") {
    grupo.appendChild(svgEl(ns, "circle", { r: "8", fill: "none", stroke: "#d7c4ff", "stroke-width": "1.5" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#ff7a2f", d: "M0 -7 L1.5 -4 H-1.5 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#6eb6e0", d: "M6 1 C7 2 7 3.5 6 4.2 C5 3.5 5 2 6 1 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#8d8478", d: "M0 6 L1.6 3.4 H-1.6 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#eef6ff", "stroke-width": "1.2", d: "M-6 0 C-4 -1.5 -3 0.5 -5 1.5" }));
  } else if (assunto === "elemental-fogo") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#ff7a2f", d: "M0 10 C-7 7 -8 0 -3 -4 C-2 0 0 -2 1 -10 C3 -3 8 -1 6 5 C5 8 2 10 0 10 Z" }));
    grupo.appendChild(svgEl(ns, "circle", { cx: "-2", cy: "1", r: "1", fill: "#1b1612" }));
    grupo.appendChild(svgEl(ns, "circle", { cx: "2", cy: "1", r: "1", fill: "#1b1612" }));
  } else if (assunto === "elemental-agua") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#4ea4d4", d: "M0 -10 C4 -4 7 0 7 4 C7 8 4 10 0 10 C-4 10 -7 8 -7 4 C-7 0 -4 -4 0 -10 Z" }));
    grupo.appendChild(svgEl(ns, "circle", { cx: "-2", cy: "2", r: "1", fill: "#10202a" }));
    grupo.appendChild(svgEl(ns, "circle", { cx: "2", cy: "2", r: "1", fill: "#10202a" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#d7f1ff", "stroke-width": "1.3", d: "M-6 7 C-3 5 0 8 3 6" }));
  } else if (assunto === "elemental-terra") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#8a7358", d: "M-8 8 C-8 1 -5 -6 0 -8 C5 -6 8 1 8 8 Z" }));
    grupo.appendChild(svgEl(ns, "circle", { cx: "-2.2", cy: "1", r: "1.1", fill: "#1b1612" }));
    grupo.appendChild(svgEl(ns, "circle", { cx: "2.2", cy: "1", r: "1.1", fill: "#1b1612" }));
  } else if (assunto === "elemental-ar") {
    grupo.appendChild(svgEl(ns, "path", { fill: "rgba(214, 230, 247, 0.9)", d: "M-6 6 C-8 0 -4 -8 1 -8 C7 -7 8 1 5 6 C2 8 -3 8 -6 6 Z" }));
    grupo.appendChild(svgEl(ns, "circle", { cx: "-1.5", cy: "-1", r: "1", fill: "#1b2833" }));
    grupo.appendChild(svgEl(ns, "circle", { cx: "2", cy: "-1", r: "1", fill: "#1b2833" }));
  } else if (assunto === "elemental-trovao") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#ffe08a", d: "M2 -10 L-6 1 H-1 L-3 10 L7 -2 H2 Z" }));
    grupo.appendChild(svgEl(ns, "circle", { cx: "-1", cy: "0", r: "0.9", fill: "#1b1612" }));
    grupo.appendChild(svgEl(ns, "circle", { cx: "2", cy: "0", r: "0.9", fill: "#1b1612" }));
  } else if (assunto === "invocacao-elementais") {
    grupo.appendChild(svgEl(ns, "ellipse", { cx: "0", cy: "8", rx: "9", ry: "3.2", fill: "none", stroke: "#d7c4ff", "stroke-width": "1.5" }));
    grupo.appendChild(svgEl(ns, "circle", { r: "5", fill: "#f0d7a4" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#ff7a2f", d: "M0 -5 L1.4 -2 H-1.4 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#4ea4d4", d: "M4 1 C5 2 5 3.4 4 4 C3 3.4 3 2 4 1 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#8a7358", d: "M0 4.5 L1.5 2 H-1.5 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#eef6ff", "stroke-width": "1.1", d: "M-4 0 C-2.5 -1 -2 1 -3.5 1.6" }));
  } else if (assunto && assunto.startsWith("invocacao-elemental-")) {
    grupo.appendChild(svgEl(ns, "ellipse", { cx: "0", cy: "8", rx: "9", ry: "3.2", fill: "none", stroke: "#d7c4ff", "stroke-width": "1.5" }));
    const ser = document.createElementNS(ns, "g");
    ser.setAttribute("transform", "translate(0,-2) scale(0.78)");
    desenharAssunto(ser, assunto.replace("invocacao-", ""), ns);
    grupo.appendChild(ser);
  } else {
    grupo.appendChild(svgEl(ns, "path", { fill: "#fff8ee", d: "M0 -9 L2.4 -2.4 L9 0 L2.4 2.4 L0 9 L-2.4 2.4 L-9 0 L-2.4 -2.4 Z" }));
  }
}

function desenharDistintivo(grupo, tipo, ns) {
  const badge = document.createElementNS(ns, "g");
  badge.setAttribute("transform", "translate(12, 12)");
  badge.appendChild(svgEl(ns, "circle", { r: "8", fill: "#1b1612", stroke: "#f3eadc", "stroke-width": "1.2" }));
  if (tipo === "combate") {
    badge.appendChild(svgEl(ns, "path", { fill: "#f3c2ae", d: "M-4.6 2.4 L2.2 -4.4 L3.6 -3.2 L-3.2 3.6 Z" }));
    badge.appendChild(svgEl(ns, "path", { fill: "#f3c2ae", d: "M4.6 2.4 L-2.2 -4.4 L-3.6 -3.2 L3.2 3.6 Z" }));
    badge.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#f0d7a4", "stroke-width": "1.2", "stroke-linecap": "round", d: "M-4.4 1.2 L-1.5 4.1 M1.5 4.1 L4.4 1.2" }));
    badge.appendChild(svgEl(ns, "circle", { cx: "-3.6", cy: "3.5", r: "0.7", fill: "#f0d7a4" }));
    badge.appendChild(svgEl(ns, "circle", { cx: "3.6", cy: "3.5", r: "0.7", fill: "#f0d7a4" }));
  } else if (tipo === "estudos") {
    badge.appendChild(svgEl(ns, "path", { fill: "#d6e6f7", d: "M-5 -2.6 C-3.2 -3.4 -1.4 -3.2 0 -2.2 C1.4 -3.2 3.2 -3.4 5 -2.6 V3.2 C3.2 2.4 1.4 2.6 0 3.4 C-1.4 2.6 -3.2 2.4 -5 3.2 Z" }));
    badge.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#2c4660", "stroke-width": "1", d: "M0 -2.2 V3.4" }));
  } else if (tipo === "treino") {
    badge.appendChild(svgEl(ns, "circle", { r: "4.2", fill: "none", stroke: "#d7efd2", "stroke-width": "1.3" }));
    badge.appendChild(svgEl(ns, "circle", { r: "2.2", fill: "none", stroke: "#d7efd2", "stroke-width": "1.2" }));
    badge.appendChild(svgEl(ns, "circle", { r: "0.9", fill: "#d7efd2" }));
  }
  grupo.appendChild(badge);
}

function desenharSimbolo(grupo, exp, ns, ativo) {
  const tipo = chaveTipo(exp.categoria);
  const assunto = assuntoIcone(exp);
  grupo.setAttribute("data-icone", assunto);
  grupo.setAttribute("data-tipo", tipo);

  grupo.appendChild(svgEl(ns, "circle", {
    r: "24",
    fill: `url(#esfera-${tipo})`,
    stroke: ativo ? "#fff8ee" : `url(#aro-${tipo})`,
    "stroke-width": ativo ? "4" : "3.2",
  }));
  grupo.appendChild(svgEl(ns, "circle", {
    r: "18",
    fill: "rgba(18,14,10,0.55)",
  }));

  const miolo = document.createElementNS(ns, "g");
  miolo.setAttribute("transform", tipo === "maestria" ? "translate(0,0)" : "translate(-1,-2)");
  desenharAssunto(miolo, assunto, ns);
  grupo.appendChild(miolo);
  if (tipo !== "maestria") desenharDistintivo(grupo, tipo, ns);
}

function aplicarVista() {
  const palco = document.getElementById("grafo-palco");
  palco.style.transform = `translate(${vista.x}px, ${vista.y}px) scale(${vista.escala})`;
  const nivel = document.getElementById("zoom-nivel");
  if (nivel) nivel.textContent = `${Math.round(vista.escala * 100)}%`;
}

function limitarEscala(valor) {
  return Math.min(2.8, Math.max(0.2, valor));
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
  const ponteiros = new Map();
  let pinca = null;

  function distanciaPinca() {
    const pontos = [...ponteiros.values()];
    if (pontos.length < 2) return 0;
    return Math.hypot(pontos[0].x - pontos[1].x, pontos[0].y - pontos[1].y);
  }

  caixa.addEventListener("pointerdown", (evento) => {
    if (evento.pointerType === "mouse" && evento.button !== 0) return;
    ponteiros.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
    caixa.setPointerCapture(evento.pointerId);
    if (ponteiros.size >= 2) {
      arraste.ativo = false;
      arraste.alvo = null;
      pinca = { distancia: distanciaPinca(), escala: vista.escala };
      vistaManual = true;
      return;
    }
    arraste.ativo = true;
    arraste.moveu = false;
    arraste.x = evento.clientX;
    arraste.y = evento.clientY;
    arraste.vistaX = vista.x;
    arraste.vistaY = vista.y;
    arraste.alvo = iconeDoEvento(evento.target);
    caixa.classList.add("arrastando");
  });
  caixa.addEventListener("pointermove", (evento) => {
    if (ponteiros.has(evento.pointerId)) {
      ponteiros.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
    }
    if (pinca && ponteiros.size >= 2 && pinca.distancia > 0) {
      const fator = distanciaPinca() / pinca.distancia;
      const pontos = [...ponteiros.values()];
      const meioX = (pontos[0].x + pontos[1].x) / 2;
      const meioY = (pontos[0].y + pontos[1].y) / 2;
      vista.escala = pinca.escala;
      zoomNoPonto(fator, meioX, meioY);
      pinca.escala = vista.escala;
      pinca.distancia = distanciaPinca();
      return;
    }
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
    ponteiros.delete(evento.pointerId);
    if (ponteiros.size < 2) pinca = null;
    if (evento && caixa.hasPointerCapture && caixa.hasPointerCapture(evento.pointerId)) {
      caixa.releasePointerCapture(evento.pointerId);
    }
    if (!arraste.ativo) return;
    if (ponteiros.size > 0) return;
    caixa.classList.remove("arrastando");
    const icone = arraste.alvo;
    const foiClique = !arraste.moveu && icone;
    arraste.ativo = false;
    arraste.alvo = null;
    if (foiClique) selecionarExperiencia(icone.getAttribute("data-id"));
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
