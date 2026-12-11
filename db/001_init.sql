CREATE TABLE IF NOT EXISTS areas (
  id SERIAL PRIMARY KEY,
  nome TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS funcoes (
  id SERIAL PRIMARY KEY,
  area_id INT NOT NULL REFERENCES areas(id),
  nome TEXT NOT NULL,
  UNIQUE (area_id, nome)
);

CREATE TABLE IF NOT EXISTS colaboradores (
  id SERIAL PRIMARY KEY,
  nome TEXT NOT NULL,
  cpf_hash TEXT NOT NULL UNIQUE,      -- HMAC do CPF, usado para login/busca
  cpf_cifrado TEXT NOT NULL,          -- AES-256-GCM, só o RH/admin vê
  whatsapp TEXT NOT NULL,
  email TEXT,
  funcao_id INT REFERENCES funcoes(id),
  papel TEXT NOT NULL DEFAULT 'colaborador' CHECK (papel IN ('colaborador','rh','admin')),
  senha_hash TEXT,                    -- nulo até o primeiro acesso
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  tentativas_falhas INT NOT NULL DEFAULT 0,
  bloqueado_ate TIMESTAMPTZ,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS primeiro_acesso_tokens (
  id SERIAL PRIMARY KEY,
  colaborador_id INT NOT NULL REFERENCES colaboradores(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expira_em TIMESTAMPTZ NOT NULL,
  usado_em TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_tokens_colab ON primeiro_acesso_tokens(colaborador_id);
