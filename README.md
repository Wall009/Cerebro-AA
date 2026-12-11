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

## Fase 3 — Certificados

- Ao concluir todos os módulos de uma trilha (quiz aprovado), o certificado é emitido sozinho, com código `CA-XXXX-XXXX`, validade conforme a trilha (`tem_validade`/`validade_meses`) e **assinatura do RH + gestor da área do colaborador**.
- **Admin → Assinaturas**: cadastra nome, cargo e imagem (PNG/JPG até 500 KB) do RH e do gestor de cada área. Sem uma delas, o certificado fica aguardando e sai sozinho quando a assinatura for cadastrada.
- Nomes e imagens das assinaturas são copiados para o certificado na emissão: trocar o gestor depois não altera certificados antigos.
- PDF A4 paisagem com QR Code (`APP_URL`/validar/CÓDIGO) — dono ou RH/admin baixam em `/api/certificados/:id/pdf`.
- Validação pública, sem login: `/validar` e `/validar/CÓDIGO` (mostra só nome abreviado, trilha e datas; sem CPF).
- **Refazer trilha**: quando o certificado está a 30 dias de vencer (ou vencido), o colaborador zera o progresso da trilha e ao concluir recebe um novo certificado. O histórico de quiz é mantido.
- RH: `Certificados` (indicadores, a vencer/vencidos, bloqueados por falta de assinatura, CSV).
- Nova migração `006_certificados.sql` roda sozinha no start. Novas dependências: `pdfkit`, `qrcode` (o Dockerfile já usa `npm ci`).

## Front-end "Biblioteca" (Fase 3.5)
- Novo visual: barra lateral verde com o logo numa placa branca, fundo papel, títulos em Lora, texto em Inter (fontes locais em `public/fonts`, sem CDN — compatível com a CSP).
- Biblioteca (`/inicio.html`), Livro (`/trilha.html`), Leitura (`/modulo.html`) e **Minha estante** (`/estante.html`, busca em capítulos já concluídos via `GET /api/estante?q=`).
- Logo em `public/img/logo.png`; usado também no PDF do certificado (`src/pdf.js`).
- Nenhuma variável de ambiente nova.
