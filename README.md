# Cérebro AA Alternativa — Fase 0 (Fundação)

Back-end Node.js + PostgreSQL: login CPF + senha, link de primeiro acesso, cadastro pelo RH, importação de planilha.

## Subir no EasyPanel
1. Crie um serviço PostgreSQL e um banco `cerebro`.
2. Crie um app a partir deste repositório (Dockerfile) e preencha as variáveis de `.env.example`.
3. Abra o terminal do app e crie o primeiro admin:
   `ADMIN_NOME="Seu Nome" ADMIN_CPF=000.000.000-00 ADMIN_WHATSAPP=11999999999 npm run criar-admin`
   Ele imprime o link de primeiro acesso: abra, crie sua senha e entre.
4. As migrações rodam sozinhas ao iniciar.

## Importação da planilha (RH/admin)
`POST /api/importacao` (campo `arquivo`, .xlsx ou .csv). Colunas: nome, cpf, whatsapp, email, área, função
(aceita variações como Setor/Cargo/Celular). Por padrão só **simula**; para gravar: `?simular=0` (e `&ignorar_erros=1` para importar só as linhas válidas).

## Testes
`npm test` (precisa de um PostgreSQL; use `DATABASE_URL` apontando para um banco de teste — as tabelas são apagadas!).

## Segurança
CPF guardado como HMAC (login) + AES-256-GCM (exibição ao RH, sempre mascarado na lista); senha com bcrypt; bloqueio após 5 erros; link de primeiro acesso de uso único e com validade.

## Fase 1 — Trilhas e módulos
- **Admin** (`/admin-trilhas.html`, `/admin-atribuicoes.html`): cria trilhas (regras: nota mínima, certificado com/sem validade), módulos em texto ou PDF, ordem, publicação e atribuição por função.
- **Colaborador** (`/inicio.html`): vê as trilhas publicadas da sua função, lê os módulos em sequência (um libera o próximo) e o progresso fica salvo.
- **PDFs**: gravados em `UPLOAD_DIR`. No EasyPanel, crie um **volume** (aba "Montagens") apontando para `/data/uploads`.
- Quiz e certificado entram nas Fases 2 e 3.

## Fase 2 — Quiz e progresso
- **Quiz por módulo:** perguntas editáveis no editor de módulo (ou vindas da importação da trilha). Opções embaralhadas, nota mínima da trilha, tentativas ilimitadas com histórico. O módulo só conclui ao passar; o próximo só libera depois.
- **Painel do RH** (`/progresso.html`): indicadores, filtros por área/situação, detalhe por trilha e exportação CSV. "Atrasado" = prazo da atribuição vencido sem concluir (a contagem começa na data da atribuição, ou do cadastro se for mais recente).
- Certificados entram na Fase 3.
