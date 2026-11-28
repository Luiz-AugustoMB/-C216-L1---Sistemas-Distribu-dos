# Acervo

Projeto final do laboratório de C216 (Sistemas Distribuídos, Inatel).

## Objetivo e tema

A sala de estudos do grupo tem livros técnicos caros e poucos exemplares de cada um. Perto
das provas todo mundo quer o mesmo livro ao mesmo tempo, e sem controle ninguém sabe com
quem o livro está, até quando ele fica com a pessoa nem quem pediu primeiro.

O Acervo resolve isso: registra cada empréstimo com prazo de devolução, mantém uma fila de
reserva na ordem dos pedidos para os livros disputados, só deixa renovar quando ninguém
está esperando e mostra um painel com os atrasos e os livros mais procurados.

## Funcionalidades

- Cadastro de livros (título, autor, ISBN, ano e exemplares) com busca e filtro de
  disponíveis. Cada livro mostra quantos exemplares estão livres, emprestados e separados
  para reserva, e o tamanho da fila.
- Cadastro de leitores, com os empréstimos ativos, a indicação de atraso e o histórico de
  empréstimos de cada um.
- Empréstimo, devolução e renovação, com o status (ativo, atrasado ou devolvido) e os dias
  de atraso calculados a partir das datas.
- Fila de reserva: quem quer um livro sem exemplar livre entra na fila; na devolução o
  exemplar fica separado para o primeiro, que tem um prazo para retirar.
- Painel com os empréstimos atrasados e os 5 livros mais emprestados.
- Dados de exemplo para começar (`make seed`).

## Tecnologias

- Backend: Python 3.11, FastAPI, SQLAlchemy 2, Alembic, psycopg 3, pydantic-settings, Poetry
  e Ruff.
- Banco de dados: PostgreSQL 16.
- Frontend: React 19, Vite 8, Tailwind CSS 4 e Biome, servido pelo nginx no container.
- Testes: Pytest, Vitest com Testing Library, e Playwright para o E2E.
- Infraestrutura: Docker Compose, Makefile e GitHub Actions.

## Arquitetura

```
navegador  ->  frontend (nginx, porta 5173)  ->  arquivos estáticos do React
navegador  ->  API (FastAPI, porta 8000)  ->  PostgreSQL (serviço db, porta 5432)
```

O frontend é um conjunto de arquivos estáticos: o nginx só entrega o HTML, o JavaScript e o
CSS. Quem chama a API é o JavaScript rodando no navegador, fora da rede do Docker. Por isso
a `VITE_API_URL` é `http://localhost:8000`, a porta publicada da API no host, e não o nome
do serviço `backend`, que só existe dentro da rede do compose. Como o frontend e a API ficam
em origens diferentes, a API libera no CORS só as origens de `CORS_ORIGINS`.

A API é dividida em camadas: as rotas recebem e devolvem os dados, os services aplicam as
regras e fazem o commit, os repositórios fazem as consultas e os schemas do Pydantic validam
a entrada. As regras de negócio ficam em funções puras, testadas sem banco.

No compose, cada serviço só sobe depois que o anterior fica saudável: o backend espera o
banco, e o frontend espera o backend.

## Estrutura de pastas

```
.
├── backend/
│   ├── alembic/            migrations do banco
│   ├── app/
│   │   ├── api/            rotas e dependências do FastAPI
│   │   ├── core/           configuração, relógio e erros de domínio
│   │   ├── database/       base do SQLAlchemy e sessão
│   │   ├── models/         tabelas
│   │   ├── repositories/   consultas ao banco
│   │   ├── schemas/        entrada e saída da API
│   │   ├── services/       regras de negócio
│   │   └── seed.py         dados de exemplo
│   ├── tests/              unit/ e integration/
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── components/     cabeçalho, campos e mensagens
│   │   ├── hooks/          rota pelo hash e carregamento de dados
│   │   ├── pages/          as cinco telas
│   │   ├── services/       chamadas à API
│   │   └── utils/          datas e rótulos de status
│   ├── tests/              unit/, integration/ (Vitest) e e2e/ (Playwright)
│   └── Dockerfile
├── .github/workflows/      CI do backend, do frontend e do E2E
├── docker-compose.yml
├── Makefile
└── .env.example
```

## Pré-requisitos

- Para rodar com Docker: Docker Desktop (ou Docker Engine com Compose) e Make.
- Para desenvolver e rodar os testes: também Python 3.11, Poetry e Node.js 24.

## Variáveis de ambiente

O `.env` é criado pelo `make env` a partir do `.env.example` e não vai para o repositório.
O compose e o Makefile leem esse arquivo.

| Variável | Para que serve | Padrão no `.env.example` |
|---|---|---|
| `POSTGRES_USER` | Usuário do PostgreSQL | `acervo` |
| `POSTGRES_PASSWORD` | Senha do PostgreSQL | `troque-esta-senha` |
| `POSTGRES_DB` | Nome do banco | `acervo` |
| `API_PORT` | Porta da API no host | `8000` |
| `DB_PORT` | Porta do PostgreSQL no host | `5432` |
| `FRONTEND_PORT` | Porta do frontend no host | `5173` |
| `CORS_ORIGINS` | Origens que podem chamar a API, separadas por vírgula | `http://localhost:5173` |
| `VITE_API_URL` | Endereço da API usado pelo navegador | `http://localhost:8000` |

As portas andam juntas: se mudar a `FRONTEND_PORT`, mude a porta em `CORS_ORIGINS`; se
mudar a `API_PORT`, mude a porta em `VITE_API_URL`. A `VITE_API_URL` entra no build da
imagem do frontend, então depois de trocá-la é preciso rodar `make up` de novo.

O PostgreSQL só usa `POSTGRES_USER`, `POSTGRES_PASSWORD` e `POSTGRES_DB` na primeira vez
que sobe, quando cria o volume. Para trocar algum deles depois, rode `make reset`, que
apaga os dados, e `make up` de novo.

Prazos e limites das regras têm valor padrão no código (`backend/app/core/config.py`):
`PRAZO_EMPRESTIMO_DIAS`, `MAX_EMPRESTIMOS_ATIVOS`, `MAX_RENOVACOES`,
`PRAZO_RETIRADA_RESERVA_DIAS` e `FUSO_HORARIO`. O backend lê cada uma do ambiente do
processo, mas elas não estão no `.env.example` nem no `environment` do serviço `backend` no
compose. Para trocar alguma no container, é preciso acrescentá-la ali.

## Como rodar com Docker

```bash
make env    # cria o .env a partir do .env.example
make up     # faz o build e sobe db, backend e frontend, esperando os três ficarem saudáveis
make ps     # os três aparecem como healthy
make seed   # opcional: cadastra livros e leitores de exemplo
```

O container do backend aplica as migrations pendentes antes de subir a API. O `make seed`
só grava quando não há nenhum livro nem leitor, então pode ser rodado de novo sem duplicar
nada.

Para começar do zero, apagando os dados: `make reset` e depois `make up`. Para parar sem
perder os dados: `make down`.

## Como rodar em desenvolvimento

Com a API e o frontend rodando direto na máquina, com recarga automática:

```bash
make install        # dependências do backend
make migrate        # sobe só o PostgreSQL do compose e cria as tabelas
make run            # API em http://localhost:8000
make front-install  # dependências do frontend
make front-dev      # frontend em http://localhost:5173
```

O `make run` e o `make front-dev` usam as portas 8000 e 5173, as mesmas dos containers.
Se os containers estiverem no ar, rode `make down` antes. O `make migrate` sobe de novo só o
banco.

## Migrations

O esquema do banco é criado pelas migrations do Alembic, em `backend/alembic/versions/`.

```bash
make migrate                    # aplica as migrations pendentes
make migrate-down               # desfaz a última migration
make migration MSG="descricao"  # gera uma migration nova a partir dos models
```

As tabelas são `livros`, `leitores`, `emprestimos` (liga um livro a um leitor, com as datas
e o número de renovações) e `reservas` (a fila de um livro, com o status de cada pedido).
Algumas regras ficam no próprio banco e valem para qualquer escrita:

- ISBN do livro e e-mail do leitor são únicos.
- CHECKs: `exemplares >= 1`, `renovacoes` entre 0 e 2, data prevista não anterior à data do
  empréstimo e status da reserva só com os valores conhecidos.
- Índice único parcial: um leitor só pode ter uma reserva aberta (`na_fila` ou
  `aguardando_retirada`) por livro.
- As chaves estrangeiras não têm exclusão em cascata: o banco recusa excluir livro ou leitor
  que tenha empréstimo ou reserva.

## API

A documentação completa, com os campos de cada requisição e resposta, fica em `/docs`.

| Recurso | Endpoints |
|---|---|
| Livros | `GET /livros` (`busca`, `disponivel`), `GET /livros/{id}`, `POST /livros`, `PUT /livros/{id}`, `PATCH /livros/{id}`, `DELETE /livros/{id}` |
| Leitores | `GET /leitores` (`busca`), `GET /leitores/{id}`, `GET /leitores/{id}/emprestimos`, `POST /leitores`, `PUT /leitores/{id}`, `PATCH /leitores/{id}`, `DELETE /leitores/{id}` |
| Empréstimos | `GET /emprestimos` (`status`, `livro_id`, `leitor_id`), `GET /emprestimos/{id}`, `POST /emprestimos`, `POST /emprestimos/{id}/devolucao`, `POST /emprestimos/{id}/renovacao` |
| Reservas | `GET /reservas` (`livro_id`, `leitor_id`, `status`), `POST /reservas`, `DELETE /reservas/{id}` (cancela) |
| Painel | `GET /painel` |
| Saúde | `GET /health` |

Respostas: 201 na criação, 204 na exclusão e no cancelamento, 404 quando o registro não
existe, 409 quando uma regra impede a operação e 422 quando os dados enviados são inválidos.
Nos erros 404 e 409 o corpo é `{"detail": "<mensagem para o usuário>"}`, e o frontend
mostra essa mensagem na tela.

## Regras de negócio

- O empréstimo dura 14 dias.
- Um leitor pode ficar com até 3 livros ao mesmo tempo.
- Quem tem livro atrasado não pega outro até devolver.
- Ninguém pega dois exemplares do mesmo livro.
- No dia da data prevista o empréstimo ainda está em dia; no dia seguinte fica atrasado.
- Dá para renovar por mais 14 dias, até 2 vezes, se o empréstimo não estiver atrasado e
  ninguém estiver esperando pelo livro.
- Só entra na fila de reserva quem quer um livro sem nenhum exemplar livre.
- A fila segue a ordem dos pedidos.
- Quando um exemplar volta, ele fica separado para o primeiro da fila, que tem 2 dias para
  retirar. Depois disso a reserva expira e o exemplar passa para o próximo.
- Cancelar uma reserva que já tinha exemplar separado passa o exemplar para o próximo da
  fila.
- Exemplares novos de um livro vão primeiro para quem está na fila.
- A quantidade de exemplares não pode ficar abaixo dos que estão emprestados ou separados.
- Livro ou leitor com algum empréstimo ou reserva no histórico não pode ser excluído.
- O ISBN é guardado só com os dígitos, então o mesmo livro com e sem hífen conta como um
  só. O e-mail do leitor é guardado em minúsculas.
- A data de hoje segue o fuso de São Paulo.

As reservas vencidas não dependem de agendador: elas são processadas no começo de toda
operação que depende da fila, então ninguém vê a fila desatualizada.

## Testes

```bash
make test               # roda tudo: Pytest, Vitest e E2E
make test-unit          # só os unitários do backend
make test-integration   # só os de integração do backend (o banco precisa existir: make db-teste)
make front-test         # só o Vitest
make e2e                # só o E2E (sobe a stack antes)
```

- Backend, unitários (`backend/tests/unit`): as regras de negócio em funções puras, com
  datas escolhidas, inclusive nas bordas (o dia da data prevista e o dia seguinte).
- Backend, integração (`backend/tests/integration`): a API pelo `TestClient`, com
  PostgreSQL de verdade. Cada teste roda numa transação desfeita no final e usa um relógio
  controlado pelo teste, então nenhum teste depende da data real. Na máquina local os
  testes usam o banco `acervo_teste`, criado no mesmo PostgreSQL do compose, para não
  esbarrar nos dados do `make seed`.
- Frontend (`frontend/tests/unit` e `frontend/tests/integration`): Vitest com Testing
  Library e o `fetch` simulado. Cobrem a função `request`, os serviços, a validação, a
  formatação de datas, os componentes e as telas de livros, empréstimos e reservas.
- E2E (`frontend/tests/e2e`): Playwright no Chromium contra a stack do compose, sem
  simulação de rede. Um teste percorre a fila inteira pela interface (livro com um
  exemplar, empréstimo, reserva, reload, conferência direta na API, devolução, bloqueio de
  outro leitor e retirada pelo reservado). Outro faz o cadastro, a edição e a exclusão de
  um leitor com reload no meio. Os dados de cada execução são únicos, então o E2E pode
  rodar várias vezes no mesmo banco.

Na primeira vez, antes do E2E: `make front-install` e `make front-e2e-install`.

## Integração contínua

São três workflows no GitHub Actions. Todos rodam a cada push na branch `projeto-final` e
em pull requests para `main`, e só disparam quando a mudança mexe nas pastas que afetam
cada um.

- `ci-backend.yml`: mudanças em `backend/`, no `Makefile` ou no próprio workflow. O job
  `Ruff` roda `make check`. O job `Pytest` sobe um PostgreSQL 16 como service e roda
  `make test-unit` e `make test-integration`.
- `ci-frontend.yml`: mudanças em `frontend/`, no `Makefile` ou no próprio workflow. Os jobs
  `Biome` (`make front-check`), `Vitest` (`make front-test`) e `Build` (`make front-build`)
  rodam um depois do outro.
- `ci-e2e.yml`: mudanças em `backend/`, `frontend/`, `docker-compose.yml`, no `Makefile` ou
  no próprio workflow. Roda `make env`, `make up`, `make front-install`,
  `make front-e2e-install` e `make e2e`. Se falhar, guarda o relatório do Playwright e os
  logs do compose. No fim sempre derruba a stack.

Os jobs chamam os mesmos alvos do Makefile usados na máquina local.

## Comandos

```
$ make help
  help               Lista os comandos disponíveis
  install            Instala as dependências do backend
  run                Sobe a API com reload na porta PORT
  lint               Verifica o código com ruff check
  format             Formata o código com ruff format
  format-check       Verifica a formatação sem alterar os arquivos
  check              Roda lint e verificação de formatação
  test               Roda tudo: Pytest, Vitest e o E2E com a stack do compose no ar
  test-unit          Roda só os testes unitários do backend
  test-integration   Roda só os testes de integração do backend (precisam do banco no ar)
  clean              Remove caches do Python, do ruff e do pytest
  env                Cria o .env a partir do .env.example, se ainda não existir
  up                 Faz o build, sobe os serviços e espera todos ficarem saudáveis
  down               Derruba os serviços (os dados do banco ficam no volume)
  build              Faz só o build das imagens
  restart            Derruba e sobe os serviços de novo
  ps                 Mostra o estado e a saúde dos serviços
  logs               Acompanha os logs (SERVICE=backend ou SERVICE=db para um só)
  db-shell           Abre o psql no container do banco
  api-shell          Abre um shell no container do backend
  reset              Derruba os serviços e APAGA o volume com todos os dados do banco
  db-up              Sobe só o banco e espera ele ficar saudável
  db-teste           Cria o banco dos testes locais no PostgreSQL do compose, se ainda não existir
  seed               Cadastra livros e leitores de exemplo no container (só se o banco estiver vazio)
  front-install      Instala as dependências do frontend (npm ci)
  front-dev          Sobe o frontend em desenvolvimento em http://localhost:5173
  front-lint         Verifica o código do frontend com o Biome
  front-format       Formata o código do frontend com o Biome
  front-check        Roda lint, formatação e ordem dos imports do frontend sem alterar arquivos
  front-test         Roda os testes do frontend (Vitest)
  front-build        Gera o build de produção do frontend em frontend/dist
  front-e2e-install  Instala o Chromium usado pelo Playwright
  e2e                Sobe a stack do compose e roda o E2E do Playwright contra ela
  migrate            Aplica as migrations pendentes no banco do compose
  migrate-down       Desfaz a última migration aplicada
  migration          Gera uma migration por autogenerate (MSG="descricao")
```

## Acesso

Com os containers no ar e as portas padrão:

- Frontend: http://localhost:5173 (telas em `#/livros`, `#/leitores`, `#/emprestimos`,
  `#/reservas` e `#/painel`)
- API: http://localhost:8000
- Documentação interativa da API: http://localhost:8000/docs
- Saúde da API: http://localhost:8000/health

## Vídeo

Demonstração do projeto: https://youtu.be/bOpHqqN_Qh8
