# App visual do RPG

Interface em português para ler o Supabase e mostrar:

1. O relacionamento entre experiências (grafo e lista de contribuições).
2. A lista de materiais.
3. A lista de itens.
4. Os materiais que compõem cada item.

Este diretório é separado do código de engenharia de dados da AO3 na raiz do repositório.

## Como rodar

A chave do Supabase fica só no servidor. O navegador não recebe essa chave.

```bash
cd rpg-app
# A variável RPGFELIPE, ou rpgfelipe nesta máquina, precisa estar definida no processo do servidor.
# Não grave a chave em arquivo e não a coloque no código do navegador.
npm start
```

Abra http://127.0.0.1:4173

A URL do projeto é `https://npnzujabakfqtslzamds.supabase.co`. Ela pode ser trocada com a variável `SUPABASE_URL`.

O servidor prefere as views `v_relacoes_experiencia`, `v_materiais`, `v_itens` e `v_item_materiais`. Se uma view ainda não existir, lê a tabela correspondente: `experiencias`, `contribuicoes`, `materiais`, `itens` e `item_materiais`. Categorias, ferreiros e categorias de arma são usados para completar nomes quando a leitura vem das tabelas.

No grafo, cada experiência é um desenho simples, colorido pelo tipo. Piromancia usa uma chama. Clique no desenho para ver o nome e o tipo. Os desenhos são propostas e podem ser trocados. Arraste a área do grafo para mover e use os botões ou a roda do mouse para aproximar e afastar.

Cada leitura de `/api/rpg` consulta o Supabase de novo. O navegador atualiza ao abrir, ao voltar o foco para a página e a cada 15 segundos, então uma linha nova aparece sem mudar o código e sem novo deploy.

Enquanto o schema público estiver vazio, a tela mostra carregamento e depois um aviso claro, com listas vazias. Erro de leitura ou de servidor também aparece na faixa de estado. Este app não cria tabelas.

## Segurança

- Leituras do Supabase acontecem só em `server.js` e `lib/`.
- A resposta de `/api/rpg` contém dados do jogo, nunca a chave.
- Não há rota que devolva variáveis de ambiente.
