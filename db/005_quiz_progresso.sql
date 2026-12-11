ALTER TABLE funcao_trilhas ADD COLUMN IF NOT EXISTS atribuida_em TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE colaborador_trilhas ADD COLUMN IF NOT EXISTS atribuida_em TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS quiz_tentativas (
  id SERIAL PRIMARY KEY,
  colaborador_id INT NOT NULL REFERENCES colaboradores(id) ON DELETE CASCADE,
  modulo_id INT NOT NULL REFERENCES modulos(id) ON DELETE CASCADE,
  acertos INT NOT NULL,
  total INT NOT NULL,
  nota INT NOT NULL,
  aprovado BOOLEAN NOT NULL,
  respostas JSONB NOT NULL,
  criada_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_tentativas ON quiz_tentativas(colaborador_id, modulo_id);
