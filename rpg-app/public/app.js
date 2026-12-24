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
  const pos = posicionarEsfera(experiencias, contribuicoes);
  let maxX = 0;
  let maxY = 0;
  for (const ponto of pos.values()) {
    maxX = Math.max(maxX, ponto.x);
    maxY = Math.max(maxY, ponto.y);
  }
  const width = Math.max(760, maxX + raio + 72);
  const height = Math.max(460, maxY + raio + 72);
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
    ${gradienteMetal("combate", "#ffb08a", "#e06a3a", "#8a2e14")}
    ${gradienteMetal("estudos", "#b7d4f5", "#3d7ec4", "#1c3f6e")}
    ${gradienteMetal("treino", "#b7e0b0", "#3f9a4a", "#1d4d24")}
    <filter id="aura-suave" x="-80%" y="-80%" width="260%" height="260%">
      <feGaussianBlur stdDeviation="8"></feGaussianBlur>
    </filter>
    ${gradientesAssunto(experiencias)}`;
  grafo.appendChild(defs);

  const auras = document.createElementNS(ns, "g");
  auras.setAttribute("class", "aura-campo");
  for (const exp of experiencias) {
    const p = pos.get(exp.id);
    if (!p) continue;
    auras.appendChild(svgEl(ns, "circle", {
      cx: String(p.x),
      cy: String(p.y),
      r: "58",
      fill: `url(#aura-${idAura(corAura(exp))})`,
      filter: "url(#aura-suave)",
    }));
  }
  grafo.appendChild(auras);

  for (const link of contribuicoes) {
    const a = pos.get(link.origemId);
    const b = pos.get(link.destinoId);
    if (!a || !b) continue;
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", caminhoLigacao(a, b, pos, link.origemId, link.destinoId, raio));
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
    enquadrar();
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

function idCor(cor) {
  return String(cor || "").replace("#", "");
}

function misturar(a, b, t) {
  const ler = (cor) => [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16));
  const pa = ler(a);
  const pb = ler(b);
  return `#${pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}

function corAssunto(exp) {
  const cores = {
    fogo: "#ff7a2f",
    piromante: "#ff8a3d",
    "elemental-fogo": "#ff6a28",
    "invocacao-elemental-fogo": "#ff6a28",
    "fogo-verde": "#2f6b45",
    "piromante-demonio": "#2f6b45",
    "fogo-trevas": "#7a3ea8",
    "piromante-trevas": "#7a3ea8",
    gelo: "#9eecff",
    criomante: "#9eecff",
    "elemental-agua": "#3d8ec4",
    "invocacao-elemental-agua": "#3d8ec4",
    sangue: "#7a1424",
    hemomante: "#7a1424",
    folha: "#6fbf62",
    druida: "#5eae58",
    "metamorfose-druida": "#6fbf62",
    vento: "#c5e7f2",
    "elemental-ar": "#c5e7f2",
    "invocacao-elemental-ar": "#c5e7f2",
    raio: "#ffe08a",
    "conjurador-trovao": "#ffe08a",
    "elemental-trovao": "#f0d060",
    "invocacao-elemental-trovao": "#f0d060",
    pico: "#a6845a",
    geomante: "#a6845a",
    "elemental-terra": "#8d7354",
    "invocacao-elemental-terra": "#8d7354",
    golem: "#9a9084",
    "invocacao-golem": "#9a9084",
    caveira: "#cfc3a4",
    necromante: "#cfc3a4",
    "morto-vivo": "#8d9a68",
    "invocacao-morto": "#8d9a68",
    espectro: "#8eb7c9",
    "invocacao-espectro": "#8eb7c9",
    vampiro: "#8a2434",
    "metamorfose-vampiro": "#8a2434",
    demonio: "#a33b4c",
    "invocacao-demonio": "#a33b4c",
    besta: "#c9844a",
    "invocacao-besta": "#c9844a",
    fenix: "#ffb15a",
    "flecha-fenix": "#ffb15a",
    arco: "#e7c27a",
    invocacao: "#c9a6ff",
    invocador: "#c9a6ff",
    "invocacao-elementais": "#e0c48a",
    arcano: "#d7c4ff",
    flutuacao: "#d7c4ff",
    selo: "#c45a5a",
    portal: "#b9a0ef",
    metamorfose: "#d7c4a0",
    goblin: "#7dba55",
    barganha: "#f0d7a4",
    adaga: "#e7c27a",
    lanca: "#e7c27a",
    "espada-uma": "#e7c27a",
    "espada-duas": "#e7c27a",
    elementalismo: "#e0c48a",
    "flecha-fogo": "#ff7a2f",
    "flecha-gelo": "#9eecff",
    "flecha-trovao": "#ffe08a",
    "flecha-veneno": "#8fbf3a",
    "adaga-veneno": "#8fbf3a",
    veneno: "#8fbf3a",
    "monstro-venenoso": "#6f9a32",
    bidestria: "#e7c27a",
    maldicao: "#6b3d8a",
    ampulheta: "#d4b483",
    cronomante: "#d4b483",
    olho: "#f0d7a4",
    gravitacao: "#5b6fd6",
    bruxo: "#7a5a9a",
    chapeu: "#7a5a9a",
    escudo: "#c5ced6",
    "guerreiro-trovao": "#ffe08a",
    "espada-flamejante": "#ff7a2f",
  };
  return cores[assuntoIcone(exp)] || "#d4b483";
}

function corAura(exp) {
  return corAssunto(exp);
}

function idAura(cor) {
  return idCor(cor);
}

function gradientesAssunto(experiencias) {
  const cores = new Set(experiencias.map((exp) => corAssunto(exp)));
  return [...cores].map((cor) => {
    const id = idCor(cor);
    const claro = misturar(cor, "#fff6e8", 0.42);
    const escuro = misturar(cor, "#140e0a", 0.42);
    return `
    <radialGradient id="esfera-${id}" cx="35%" cy="30%" r="70%">
      <stop offset="0%" stop-color="${claro}"/>
      <stop offset="55%" stop-color="${cor}"/>
      <stop offset="100%" stop-color="${escuro}"/>
    </radialGradient>
    <linearGradient id="aro-${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${claro}"/>
      <stop offset="45%" stop-color="${cor}"/>
      <stop offset="100%" stop-color="${escuro}"/>
    </linearGradient>
    <radialGradient id="aura-${id}" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${cor}" stop-opacity="0.72"/>
      <stop offset="42%" stop-color="${cor}" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="${cor}" stop-opacity="0"/>
    </radialGradient>`;
  }).join("");
}

function familiaExperiencia(exp) {
  const familias = {
    fogo: "fogo",
    piromante: "fogo",
    "elemental-fogo": "fogo",
    "invocacao-elemental-fogo": "fogo",
    "fogo-verde": "demoniaca",
    "piromante-demonio": "demoniaca",
    demonio: "demonios",
    "invocacao-demonio": "demonios",
    "fogo-trevas": "trevas",
    "piromante-trevas": "trevas",
    fenix: "fenix",
    "flecha-fenix": "fenix",
    arco: "fenix",
    invocacao: "invocacao",
    invocador: "invocacao",
    "invocacao-elementais": "invocacao",
    besta: "bestas",
    "invocacao-besta": "bestas",
    folha: "druidismo",
    druida: "druidismo",
    "metamorfose-druida": "druidismo",
    caveira: "necromancia",
    necromante: "necromancia",
    "morto-vivo": "mortos",
    "invocacao-morto": "mortos",
    espectro: "espectros",
    "invocacao-espectro": "espectros",
    golem: "golens",
    "invocacao-golem": "golens",
    pico: "terra",
    geomante: "terra",
    "elemental-terra": "terra",
    "invocacao-elemental-terra": "terra",
    gelo: "criomancia",
    criomante: "criomancia",
    "elemental-agua": "agua",
    "invocacao-elemental-agua": "agua",
    vento: "ar",
    "elemental-ar": "ar",
    "invocacao-elemental-ar": "ar",
    raio: "trovao",
    "conjurador-trovao": "trovao",
    "elemental-trovao": "trovao",
    "invocacao-elemental-trovao": "trovao",
    elementalismo: "elementalismo",
    sangue: "hemomancia",
    hemomante: "hemomancia",
    vampiro: "vampirismo",
    "metamorfose-vampiro": "vampirismo",
    arcano: "arcanismo",
    flutuacao: "arcanismo",
    selo: "arcanismo",
    portal: "arcanismo",
    metamorfose: "arcanismo",
    goblin: "goblins",
    barganha: "goblins",
    adaga: "armas",
    lanca: "armas",
    "espada-uma": "armas",
    "espada-duas": "armas",
    bidestria: "armas",
    escudo: "armas",
    "espada-flamejante": "fogo",
    "flecha-fogo": "fogo",
    "flecha-gelo": "criomancia",
    "flecha-trovao": "trovao",
    "guerreiro-trovao": "trovao",
    "flecha-veneno": "veneno",
    "adaga-veneno": "veneno",
    veneno: "veneno",
    "monstro-venenoso": "veneno",
    maldicao: "maldicoes",
    ampulheta: "cronomancia",
    cronomante: "cronomancia",
    olho: "concentracao",
    gravitacao: "gravitacao",
    bruxo: "bruxaria",
    chapeu: "bruxaria",
  };
  return familias[assuntoIcone(exp)] || assuntoIcone(exp);
}

function raioFamilia(quantidade) {
  if (quantidade <= 1) return 42;
  if (quantidade <= 3) return 70;
  if (quantidade <= 5) return 92;
  return 118;
}

function posicionarEsfera(experiencias, contribuicoes) {
  const porId = new Map(experiencias.map((exp) => [exp.id, exp]));
  const ordem = ["invocacao", "fogo", "fenix", "demoniaca", "demonios", "trevas", "bestas", "druidismo", "necromancia", "mortos", "espectros", "golens", "terra", "agua", "criomancia", "ar", "trovao", "elementalismo", "hemomancia", "vampirismo", "arcanismo", "goblins", "armas"];
  const grupos = new Map();
  for (const exp of experiencias) {
    const familia = familiaExperiencia(exp);
    if (!grupos.has(familia)) grupos.set(familia, []);
    grupos.get(familia).push(exp.id);
  }
  const familias = ordem.filter((nome) => grupos.has(nome)).concat([...grupos.keys()].filter((nome) => !ordem.includes(nome)));
  const grau = new Map(experiencias.map((exp) => [exp.id, 0]));
  const vizinhos = new Map(experiencias.map((exp) => [exp.id, []]));
  for (const link of contribuicoes) {
    if (!porId.has(link.origemId) || !porId.has(link.destinoId) || link.origemId === link.destinoId) continue;
    grau.set(link.origemId, grau.get(link.origemId) + 1);
    grau.set(link.destinoId, grau.get(link.destinoId) + 1);
    vizinhos.get(link.origemId).push(link.destinoId);
    vizinhos.get(link.destinoId).push(link.origemId);
  }

  const discos = familias.map((nome, indice) => {
    const quantidade = grupos.get(nome).length;
    const angulo = -Math.PI / 2 + (indice / Math.max(familias.length, 1)) * Math.PI * 2;
    const distancia = nome === "invocacao" ? 0 : 300;
    return { nome, raio: raioFamilia(quantidade), x: Math.cos(angulo) * distancia, y: Math.sin(angulo) * distancia };
  });
  for (let passo = 0; passo < 600; passo += 1) {
    for (let i = 0; i < discos.length; i += 1) {
      for (let j = i + 1; j < discos.length; j += 1) {
        const a = discos[i];
        const b = discos[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.01;
        const minimo = a.raio + b.raio + 22;
        if (dist >= minimo) continue;
        const empurrao = ((minimo - dist) / dist) * 0.5;
        if (a.nome === "invocacao") {
          b.x += dx * empurrao * 2;
          b.y += dy * empurrao * 2;
        } else if (b.nome === "invocacao") {
          a.x -= dx * empurrao * 2;
          a.y -= dy * empurrao * 2;
        } else {
          a.x -= dx * empurrao;
          a.y -= dy * empurrao;
          b.x += dx * empurrao;
          b.y += dy * empurrao;
        }
      }
    }
    for (const disco of discos) {
      if (disco.nome === "invocacao") {
        disco.x *= 0.9;
        disco.y *= 0.9;
        continue;
      }
      const raio = Math.hypot(disco.x, disco.y) || 1;
      disco.x += (disco.x / raio) * (340 - raio) * 0.02;
      disco.y += (disco.y / raio) * (340 - raio) * 0.02;
    }
  }

  const centroFamilia = new Map(discos.map((disco) => [disco.nome, disco]));
  const familiaDe = new Map(experiencias.map((exp) => [exp.id, familiaExperiencia(exp)]));
  const pos = new Map();
  for (const disco of discos) {
    const membros = grupos.get(disco.nome).slice().sort((a, b) => (grau.get(b) - grau.get(a)) || porId.get(a).nome.localeCompare(porId.get(b).nome, "pt-BR"));
    pos.set(membros[0], { x: disco.x, y: disco.y });
    const resto = membros.slice(1);
    const usados = [];
    resto.forEach((id, indice) => {
      let angulo = Math.atan2(disco.y, disco.x || 0.01) + Math.PI;
      const alvos = (vizinhos.get(id) || [])
        .map((viz) => familiaDe.get(viz))
        .filter((nome) => nome && nome !== disco.nome)
        .map((nome) => centroFamilia.get(nome))
        .filter(Boolean);
      if (alvos.length) {
        const ax = alvos.reduce((soma, alvo) => soma + alvo.x, 0) / alvos.length;
        const ay = alvos.reduce((soma, alvo) => soma + alvo.y, 0) / alvos.length;
        angulo = Math.atan2(ay - disco.y, ax - disco.x);
      } else {
        angulo += (indice - (resto.length - 1) / 2) * 0.55;
      }
      let escolhido = angulo;
      let tentativa = 0;
      while (usados.some((usado) => Math.abs(Math.atan2(Math.sin(escolhido - usado), Math.cos(escolhido - usado))) < 0.42) && tentativa < 12) {
        tentativa += 1;
        escolhido = angulo + ((tentativa % 2 === 0) ? 1 : -1) * Math.ceil(tentativa / 2) * 0.42;
      }
      usados.push(escolhido);
      const raio = Math.max(36, disco.raio - 8);
      pos.set(id, { x: disco.x + Math.cos(escolhido) * raio, y: disco.y + Math.sin(escolhido) * raio });
    });
  }

  const ids = experiencias.map((exp) => exp.id);
  for (let volta = 0; volta < 50; volta += 1) {
    for (let i = 0; i < ids.length; i += 1) {
      for (let j = i + 1; j < ids.length; j += 1) {
        const a = pos.get(ids[i]);
        const b = pos.get(ids[j]);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.01;
        if (dist >= 66) continue;
        const empurrao = ((66 - dist) / 2) / dist;
        a.x -= dx * empurrao;
        a.y -= dy * empurrao;
        b.x += dx * empurrao;
        b.y += dy * empurrao;
      }
    }
  }

  let menorX = Infinity;
  let menorY = Infinity;
  for (const ponto of pos.values()) {
    menorX = Math.min(menorX, ponto.x);
    menorY = Math.min(menorY, ponto.y);
  }
  const margem = 78;
  for (const ponto of pos.values()) {
    ponto.x += margem - menorX;
    ponto.y += margem - menorY;
  }
  return pos;
}

function caminhoLigacao(a, b, pos, origemId, destinoId, raio) {
  const ids = [...pos.keys()];
  const meio = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const comprimento = Math.hypot(dx, dy) || 1;
  const nx = -dy / comprimento;
  const ny = dx / comprimento;
  const candidatos = [meio];
  for (const lado of [36, -36, 64, -64, 96, -96, 130, -130, 170, -170]) {
    candidatos.push({ x: meio.x + nx * lado, y: meio.y + ny * lado });
  }
  for (const id of ids) {
    if (id === origemId || id === destinoId) continue;
    const ponto = pos.get(id);
    if (Math.hypot(ponto.x - meio.x, ponto.y - meio.y) > comprimento * 0.55) continue;
    candidatos.push({ x: ponto.x + nx * 52, y: ponto.y + ny * 52 });
    candidatos.push({ x: ponto.x - nx * 52, y: ponto.y - ny * 52 });
  }
  let melhor = meio;
  let melhorFolga = -1;
  for (const candidato of candidatos) {
    let folga = Infinity;
    for (let t = 0.08; t <= 0.92; t += 0.04) {
      const u = 1 - t;
      const x = u * u * a.x + 2 * u * t * candidato.x + t * t * b.x;
      const y = u * u * a.y + 2 * u * t * candidato.y + t * t * b.y;
      for (const id of ids) {
        if (id === origemId || id === destinoId) continue;
        const ponto = pos.get(id);
        folga = Math.min(folga, Math.hypot(ponto.x - x, ponto.y - y));
      }
    }
    if (folga > melhorFolga) {
      melhorFolga = folga;
      melhor = candidato;
    }
  }
  const inicio = pontoNaBorda(a, melhor, raio + 2);
  const fim = pontoNaBorda(b, melhor, raio + 5);
  return `M ${inicio.x} ${inicio.y} Q ${melhor.x} ${melhor.y}, ${fim.x} ${fim.y}`;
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
  if (textoNome.includes("flecha") && textoNome.includes("venen")) return "flecha-veneno";
  if (textoNome.includes("flecha") && textoNome.includes("gelo")) return "flecha-gelo";
  if (textoNome.includes("flecha") && textoNome.includes("trovao")) return "flecha-trovao";
  if (textoNome.includes("flecha") && textoNome.includes("fogo")) return "flecha-fogo";
  if (textoNome.includes("flecha")) return "flecha-fenix";
  if (textoNome.includes("adaga") && textoNome.includes("venen")) return "adaga-veneno";
  if (textoNome.includes("bidestria")) return "bidestria";
  if (textoNome.includes("monstro") && textoNome.includes("venen")) return "monstro-venenoso";
  if (textoNome.includes("venen")) return "veneno";
  if (textoNome.includes("maldic")) return "maldicao";
  if (textoNome.includes("cronomante")) return "cronomante";
  if (textoNome.includes("cronomanc")) return "ampulheta";
  if (textoNome.includes("concentrac")) return "olho";
  if (textoNome.includes("gravit")) return "gravitacao";
  if (textoNome.includes("bruxo")) return "bruxo";
  if (textoNome.includes("brux")) return "chapeu";
  if (textoNome.includes("escudo")) return "escudo";
  if (textoNome.includes("guerreiro") && textoNome.includes("trovao")) return "guerreiro-trovao";
  if (textoNome.includes("flamejante")) return "espada-flamejante";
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
  } else if (assunto === "flecha-fogo" || assunto === "flecha-gelo" || assunto === "flecha-trovao" || assunto === "flecha-veneno") {
    grupo.appendChild(svgEl(ns, "path", { ...traco, stroke: "#f0d7a4", "stroke-width": "2", d: "M-9 8 L5 -5" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#f0d7a4", d: "M-8 5 L-11 8 L-6 7 Z" }));
    if (assunto === "flecha-fogo") {
      grupo.appendChild(svgEl(ns, "path", { fill: "#ff7a2f", d: "M3 -9 C7 -12 11 -10 10 -6 C8 -7 7 -4 5 -3 C6 -6 5 -8 3 -9 Z" }));
      grupo.appendChild(svgEl(ns, "path", { fill: "#ffe08a", d: "M6 -9 C8 -10 9 -9 8 -7 C7 -8 7 -8 6 -9 Z" }));
    } else if (assunto === "flecha-gelo") {
      grupo.appendChild(svgEl(ns, "path", { fill: "#9eecff", d: "M4 -10 L9 -6 L7 -2 L3 -4 Z" }));
      grupo.appendChild(svgEl(ns, "path", { fill: "#e8f7ff", d: "M5 -8 L7 -6 L6 -4 L4 -5 Z" }));
    } else if (assunto === "flecha-trovao") {
      grupo.appendChild(svgEl(ns, "path", { fill: "#ffe08a", d: "M6 -11 L2 -5 H5 L3 -1 L10 -7 H7 Z" }));
    } else {
      grupo.appendChild(svgEl(ns, "path", { fill: "#c5d0a0", d: "M4 -8 L8 -5 L5 -3 Z" }));
      grupo.appendChild(svgEl(ns, "path", { fill: "#8fbf3a", d: "M8 -2 C10 0 10 2 8 3 C6 2 6 0 8 -2 Z" }));
    }
  } else if (assunto === "veneno") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#8fbf3a", d: "M0 -10 C4 -4 7 0 7 4 C7 8 4 10 0 10 C-4 10 -7 8 -7 4 C-7 0 -4 -4 0 -10 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#d7f0a0", d: "M-2 2 C-2 0 -1 -1 0 -1 C0 2 -1 4 -2 4 Z" }));
  } else if (assunto === "adaga-veneno") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#f0d7a4", d: "M-2 -8 L3 -8 L2 2 L-1 2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#e7c27a", d: "M-4 2 H4 V4 H-4 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#fff8ee", d: "M-1 4 H2 V9 H-1 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#8fbf3a", d: "M6 -2 C8 0 8 2.4 6 3.4 C4 2.4 4 0 6 -2 Z" }));
  } else if (assunto === "monstro-venenoso") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#6f9a32", d: "M-8 3 C-8 -4 -4 -8 0 -8 C4 -8 8 -4 8 3 C8 7 5 9 0 9 C-5 9 -8 7 -8 3 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#d7f0a0", d: "M-7 -2 L-11 -7 L-4 -4 Z M7 -2 L11 -7 L4 -4 Z" }));
    grupo.appendChild(svgEl(ns, "circle", { cx: "-2.2", cy: "0", r: "1.1", fill: "#1b1612" }));
    grupo.appendChild(svgEl(ns, "circle", { cx: "2.2", cy: "0", r: "1.1", fill: "#1b1612" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#8fbf3a", d: "M0 4 C1.6 5.4 1.6 7.2 0 8 C-1.6 7.2 -1.6 5.4 0 4 Z" }));
  } else if (assunto === "bidestria") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#f0d7a4", d: "M-5 -9 L-2.4 -9 L-2 3 H-5.2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#e7c27a", d: "M-7 3 H-0.4 V5 H-7 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#fff8ee", d: "M-4.4 5 H-2.6 V10 H-4.4 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#f0d7a4", d: "M3 -6 L6 -6 L5.4 2 H3.4 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#e7c27a", d: "M1.6 2 H7.2 V3.6 H1.6 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#fff8ee", d: "M3.6 3.6 H5.2 V9 H3.6 Z" }));
  } else if (assunto === "ampulheta") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#f0d7a4", d: "M-6 -9 H6 L1 0 L6 9 H-6 L-1 0 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#d4b483", d: "M-3 -7 H3 L0.4 -1 H-0.4 Z M-2.4 7 H2.4 L0.3 3 H-0.3 Z" }));
  } else if (assunto === "cronomante") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#c9b7a4", d: "M-6 2 C-6 -3 -3 -6 0 -6 C3 -6 6 -3 6 2 C6 6 3 9 0 9 C-3 9 -6 6 -6 2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#3d3428", d: "M-8 1 C-7 -8 7 -8 8 1 L5 -1 C4 -5 -4 -5 -5 -1 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#1b1612", d: "M-3 1 H-1.2 V2.6 H-3 Z M1.2 1 H3 V2.6 H1.2 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#f0d7a4", d: "M7 -6 H12 L9.6 -1 L12 4 H7 L9.4 -1 Z" }));
  } else if (assunto === "olho") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#f3eadc", d: "M-10 0 C-6 -6 6 -6 10 0 C6 6 -6 6 -10 0 Z" }));
    grupo.appendChild(svgEl(ns, "circle", { r: "3.2", fill: "#3d6f9a" }));
    grupo.appendChild(svgEl(ns, "circle", { r: "1.4", fill: "#1b1612" }));
  } else if (assunto === "gravitacao") {
    grupo.appendChild(svgEl(ns, "circle", { r: "5", fill: "#5b6fd6" }));
    grupo.appendChild(svgEl(ns, "ellipse", { rx: "10", ry: "4", fill: "none", stroke: "#d7c4ff", "stroke-width": "1.4" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#f0d7a4", d: "M0 6 L3 10 H1 V12 H-1 V10 H-3 Z" }));
  } else if (assunto === "maldicao") {
    grupo.appendChild(svgEl(ns, "circle", { r: "8", fill: "none", stroke: "#c9a0e0", "stroke-width": "1.6" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#f0d7a4", "stroke-width": "1.5", d: "M0 -5 V2 M-3 5 H3" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#6b3d8a", d: "M-2 -1 H2 V2 H-2 Z" }));
  } else if (assunto === "chapeu") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#7a5a9a", d: "M-2 -10 L6 4 H-8 Z" }));
    grupo.appendChild(svgEl(ns, "ellipse", { cx: "0", cy: "5", rx: "10", ry: "2.4", fill: "#5c4278" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#f0d7a4", d: "M-3 -1 H4 V1 H-3 Z" }));
  } else if (assunto === "bruxo") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#c9b7a4", d: "M-5 3 C-5 -1 -2 -4 0 -4 C2 -4 5 -1 5 3 C5 6 3 8 0 8 C-3 8 -5 6 -5 3 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#7a5a9a", d: "M-1 -11 L6 1 H-7 Z" }));
    grupo.appendChild(svgEl(ns, "ellipse", { cx: "0", cy: "1.5", rx: "8", ry: "1.8", fill: "#5c4278" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#1b1612", d: "M-2.4 3 H-1 V4.4 H-2.4 Z M1 3 H2.4 V4.4 H1 Z" }));
  } else if (assunto === "escudo") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#c5ced6", d: "M0 -10 L8 -6 V2 C8 7 4 10 0 11 C-4 10 -8 7 -8 2 V-6 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#e8eef4", d: "M0 -7 L5 -4 V2 C5 5 2.5 7.5 0 8.2 C-2.5 7.5 -5 5 -5 2 V-4 Z" }));
  } else if (assunto === "guerreiro-trovao") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#c5ced6", d: "M-7 2 C-7 -5 -4 -9 0 -9 C4 -9 7 -5 7 2 V6 H-7 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#8d99a6", d: "M-8 5 H8 V8 H-8 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#ffe08a", d: "M3 -2 L0 3 H2.4 L1 8 L7 1 H4.4 Z" }));
  } else if (assunto === "espada-flamejante") {
    grupo.appendChild(svgEl(ns, "path", { fill: "#f0d7a4", d: "M-1.4 -4 L1.4 -4 L1.6 4 H-1.6 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#e7c27a", d: "M-4 4 H4 V6 H-4 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#fff8ee", d: "M-1 6 H1 V11 H-1 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#ff7a2f", d: "M0 -12 C3 -8 4 -5 2 -2 C1 -4 0 -3 -1 -5 C-2 -8 -1 -10 0 -12 Z" }));
    grupo.appendChild(svgEl(ns, "path", { fill: "#ffe08a", d: "M0 -8 C1.2 -6 1.2 -4.4 0 -3.2 C-1 -4.4 -1 -6 0 -8 Z" }));
  } else {
    grupo.appendChild(svgEl(ns, "path", { fill: "#fff8ee", d: "M0 -9 L2.4 -2.4 L9 0 L2.4 2.4 L0 9 L-2.4 2.4 L-9 0 L-2.4 -2.4 Z" }));
  }
}

function desenharDistintivo(grupo, tipo, ns) {
  const badge = document.createElementNS(ns, "g");
  badge.setAttribute("transform", "translate(12, 12)");
  badge.appendChild(svgEl(ns, "circle", { r: "8", fill: `url(#esfera-${tipo})`, stroke: `url(#aro-${tipo})`, "stroke-width": "1.3" }));
  if (tipo === "combate") {
    badge.appendChild(svgEl(ns, "path", { fill: "#fff4ec", d: "M-4.6 2.4 L2.2 -4.4 L3.6 -3.2 L-3.2 3.6 Z" }));
    badge.appendChild(svgEl(ns, "path", { fill: "#ffe0d0", d: "M4.6 2.4 L-2.2 -4.4 L-3.6 -3.2 L3.2 3.6 Z" }));
    badge.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#fff8ee", "stroke-width": "1.2", "stroke-linecap": "round", d: "M-4.4 1.2 L-1.5 4.1 M1.5 4.1 L4.4 1.2" }));
    badge.appendChild(svgEl(ns, "circle", { cx: "-3.6", cy: "3.5", r: "0.7", fill: "#fff8ee" }));
    badge.appendChild(svgEl(ns, "circle", { cx: "3.6", cy: "3.5", r: "0.7", fill: "#fff8ee" }));
  } else if (tipo === "estudos") {
    badge.appendChild(svgEl(ns, "path", { fill: "#f4f8ff", d: "M-5 -2.6 C-3.2 -3.4 -1.4 -3.2 0 -2.2 C1.4 -3.2 3.2 -3.4 5 -2.6 V3.2 C3.2 2.4 1.4 2.6 0 3.4 C-1.4 2.6 -3.2 2.4 -5 3.2 Z" }));
    badge.appendChild(svgEl(ns, "path", { fill: "none", stroke: "#d6e6f7", "stroke-width": "1", d: "M0 -2.2 V3.4" }));
  } else if (tipo === "treino") {
    badge.appendChild(svgEl(ns, "circle", { r: "4.2", fill: "none", stroke: "#f3fff0", "stroke-width": "1.3" }));
    badge.appendChild(svgEl(ns, "circle", { r: "2.2", fill: "none", stroke: "#d7efd2", "stroke-width": "1.2" }));
    badge.appendChild(svgEl(ns, "circle", { r: "0.9", fill: "#f3fff0" }));
  }
  grupo.appendChild(badge);
}

function desenharSimbolo(grupo, exp, ns, ativo) {
  const tipo = chaveTipo(exp.categoria);
  const assunto = assuntoIcone(exp);
  const cor = idCor(corAssunto(exp));
  grupo.setAttribute("data-icone", assunto);
  grupo.setAttribute("data-tipo", tipo);
  grupo.setAttribute("data-cor", corAssunto(exp));

  grupo.appendChild(svgEl(ns, "circle", {
    r: "24",
    fill: `url(#esfera-${cor})`,
    stroke: ativo ? "#fff8ee" : `url(#aro-${cor})`,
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
    if (!vistaManual) enquadrar();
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
