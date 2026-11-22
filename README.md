# 🩺 Sistema Completo de Gestão e Agendamento para Clínicas e Psicólogos

Sistema full-stack com backend escalável, documentação OpenAPI interativa, interface web responsiva, controle de acesso seguro (JWT) e orquestração em contêineres Docker.

---

## 🌟 Principais Destaques e Regras de Negócio

1. **Prevenção Rigorosa de Conflitos e Intervalo Obrigatório de 10 minutos**:
   - Algoritmo de verificação temporal que bloqueia agendamentos sobrepostos ou que desrespeitem o intervalo mínimo obrigatório de 10 minutos entre consultas do mesmo psicólogo.
2. **Interface Visual Integrada (Dashboard Web & Calendário Interativo)**:
   - Dashboard responsivo servido em `http://localhost:3000/` com indicadores financeiros, grade de consultas, cadastro rápido de pacientes e psicólogos com validações em tempo real.
   - **Calendário Completo (FullCalendar 6)**: Visualização por **Mês, Semana e Dia**, suporte nativo a **Arrastar e Soltar (Drag & Drop)** para reagendamentos instantâneos, **Redimensionamento de Eventos (Resize)** para ajuste de duração, criação rápida ao clicar em horários vagos e validação automática do intervalo de 10 min com reversão imediata em caso de conflito.
3. **Documentação Interativa Swagger / OpenAPI 3.0**:
   - Disponível em `http://localhost:3000/api-docs` para exploração e testes imediatos de todos os endpoints.
4. **Módulo de Autenticação e Controle de Acesso (JWT + bcrypt)**:
   - Registro e login seguro com senhas criptografadas e suporte a perfis de acesso (_Admin_, _Psicologo_, _Recepcionista_).
5. **Arquitetura em Camadas (Clean Code & SRP)**:
   - Separação rigorosa entre _Controllers_, _Services_, _Models_, _Middlewares_ e _Routes_.
6. **Escalabilidade com Índices Compostos no MongoDB**:
   - Índices cobrindo `{ psicologo, dataHoraInicio, dataHoraFim, status }` e `{ paciente, dataHoraInicio }`, garantindo respostas em sub-milissegundos mesmo com grande volume de dados.
7. **Segurança Avançada e Resiliência**:
   - Proteção com **Helmet** (CSP, HSTS estrito, frameguard deny), **CORS**, **Rate Limiting** e tratamento centralizado de exceções.
   - **Graceful Shutdown** (`SIGINT`/`SIGTERM`) e endpoint de **Health Check** (`/health`).
8. **Pipeline de CI/CD Integrada**:
   - Workflow do GitHub Actions configurado para testes unitários e de integração contínua a cada push.
9. **Prontuário Psicológico & Criptografia em Repouso (LGPD Art. 11 & Resolução CFP)**:
   - Módulo exclusivo de histórico clínico e evoluções de sessão com criptografia em repouso (**AES-256-GCM** com IV dinâmico e tag de autenticação contra adulteração).
   - Segregação de acesso deontológica: bloqueio restrito ao perfil de recepção e garantia de integridade autoral para o psicólogo responsável.

---

## 🏗️ Estrutura do Projeto

```plaintext
Agenda para Psicologos/
├── .github/
│   └── workflows/
│       └── ci.yml                      # Pipeline de CI/CD com GitHub Actions
├── public/
│   └── index.html                      # Painel Dashboard Web Responsivo
├── src/
│   ├── app.js                          # Configuração Express, Helmet, Swagger, Static
│   ├── config/
│   │   └── db.js                       # Conexão e encerramento limpo do MongoDB
│   ├── controllers/                    # Camada de controle HTTP
│   │   ├── agendamento.controller.js
│   │   ├── auth.controller.js
│   │   ├── paciente.controller.js
│   │   └── psicologo.controller.js
│   ├── docs/
│   │   └── swagger.json                # Especificação OpenAPI 3.0
│   ├── middlewares/                    # Middlewares de segurança
│   │   ├── auth.middleware.js          # Validação de token JWT e perfis
│   │   ├── error.middleware.js         # Tratamento padronizado de erros
│   │   └── rateLimiter.middleware.js   # Limitação de taxa de requisições
│   ├── models/                         # Schemas e índices Mongoose
│   │   ├── Agendamento.js
│   │   ├── Paciente.js
│   │   ├── Psicologo.js
│   │   └── Usuario.js
│   ├── routes/                         # Definição dos endpoints
│   │   ├── agendamento.routes.js
│   │   ├── auth.routes.js
│   │   ├── paciente.routes.js
│   │   ├── psicologo.routes.js
│   │   └── index.js
│   └── services/                       # Regras de negócio
│       ├── AgendamentoService.js       # Conflitos, intervalo de 10 min, relatórios
│       ├── AuthService.js              # Criptografia, geração e validação de tokens
│       ├── PacienteService.js          # Validação de CPF, soft delete
│       └── PsicologoService.js         # Validação de CRP e unicidade
├── tests/
│   ├── integration/
│   │   └── api.test.js                 # Testes de integração HTTP
│   └── unit/
│       ├── agendamentoPsicologia.test.js # Testes de intervalo e conflito
│       ├── authService.test.js
│       ├── pacienteService.test.js
│       └── psicologoService.test.js
├── .env.example                        # Modelo de variáveis de ambiente
├── docker-compose.yml                  # Orquestração API + MongoDB
├── Dockerfile                          # Build multi-stage seguro para produção
├── index.js                            # Ponto de entrada com Graceful Shutdown
├── render.yaml                         # Blueprint de deploy em nuvem
└── package.json
```

---

## 🚀 Como Executar o Sistema

### 1. Via Docker Compose (Mais Rápido e Recomendado)

Execute um único comando para inicializar o banco de dados MongoDB e a aplicação:
bnn

```bash
docker-compose up -d --build
```

- **Dashboard Web**: [http://localhost:3000](http://localhost:3000)
- **Documentação Interativa Swagger**: [http://localhost:3000/api-docs](http://localhost:3000/api-docs)
- **Health Check**: [http://localhost:3000/health](http://localhost:3000/health)

Para parar os serviços:

```bash
docker-compose down
```

### 2. Execução Local com Node.js

1. Instale as dependências:

   ```bash
   npm install
   ```

2. Configure o arquivo `.env`:

   ```bash
   cp .env.example .env
   ```

   Certifique-se de configurar a URL do MongoDB:

   ```env
   PORT=3000
   NODE_ENV=development
   MONGO_URI=mongodb://localhost:27017/agenda_psicologos
   JWT_SECRET=1cba89c9f377fff46b1d3108a2cbf2a91ea1e3c28eaf87aacd8a3861f6b8c91614b3696429e08573f476b15459d0c2f06bd3583edc2c339815d
   10e6e080069b6
   ```

3. Inicie o servidor:
   ```bash
   npm run dev   # Modo desenvolvimento com auto-reload
   npm start     # Modo produção
   ```

---

## 🧪 Suíte de Testes Automatizados

O projeto conta com **50 testes automatizados** cobrindo todos os serviços, regras de negócio e rotas de integração HTTP:

```bash
# Executa todos os testes unitários e de integração
npm test

# Executa testes com relatório de cobertura
npm run test:coverage
```

---

## 📖 Especificação dos Endpoints REST

| Módulo            | Método   | Rota                             | Descrição                               |
| ----------------- | -------- | -------------------------------- | --------------------------------------- |
| **Monitoramento** | `GET`    | `/health`                        | Status do serviço e do MongoDB          |
| **Docs**          | `GET`    | `/api-docs`                      | Interface visual interativa Swagger     |
| **Autenticação**  | `POST`   | `/api/auth/register`             | Cadastro de usuário                     |
| **Autenticação**  | `POST`   | `/api/auth/login`                | Login e obtenção de token JWT           |
| **Autenticação**  | `GET`    | `/api/auth/me`                   | Dados do usuário autenticado            |
| **Pacientes**     | `POST`   | `/api/pacientes`                 | Cadastro de paciente com CPF            |
| **Pacientes**     | `GET`    | `/api/pacientes`                 | Listagem com paginação e busca          |
| **Pacientes**     | `GET`    | `/api/pacientes/:id`             | Detalhes de um paciente                 |
| **Pacientes**     | `PUT`    | `/api/pacientes/:id`             | Atualização de dados                    |
| **Pacientes**     | `DELETE` | `/api/pacientes/:id`             | Arquivamento (_soft delete_)            |
| **Psicólogos**    | `POST`   | `/api/psicologos`                | Cadastro de psicólogo com CRP           |
| **Psicólogos**    | `GET`    | `/api/psicologos`                | Listagem de profissionais               |
| **Psicólogos**    | `PATCH`  | `/api/psicologos/:id/desativar`  | Desativação de cadastro                 |
| **Agendamentos**  | `POST`   | `/api/agendamentos`              | Criar agendamento (intervalo de 10 min) |
| **Agendamentos**  | `GET`    | `/api/agendamentos`              | Listagem com filtros por data/status    |
| **Agendamentos**  | `PATCH`  | `/api/agendamentos/:id/cancelar` | Cancelamento com registro de motivo     |
| **Agendamentos**  | `GET`    | `/api/agendamentos/relatorio`    | Métricas e faturamento consolidado      |
| **Prontuários**   | `POST`   | `/api/prontuarios`               | Nova evolução clínica (AES-256-GCM)     |
| **Prontuários**   | `GET`    | `/api/prontuarios/paciente/:id`  | Histórico cronológico decifrado         |
| **Prontuários**   | `GET`    | `/api/prontuarios/:id`           | Detalhe de evolução clínica             |
| **Prontuários**   | `PUT`    | `/api/prontuarios/:id`           | Atualização de evolução (autor/Admin)   |
