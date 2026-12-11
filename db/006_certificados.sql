-- Assinaturas usadas nos certificados: uma do RH e uma por área (gestor responsável)
CREATE TABLE IF NOT EXISTS assinaturas (
  id SERIAL PRIMARY KEY,
  tipo TEXT NOT NULL CHECK (tipo IN ('rh','gestor')),
  area_id INT REFERENCES areas(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  cargo TEXT NOT NULL,
  imagem BYTEA,
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((tipo='rh' AND area_id IS NULL) OR (tipo='gestor' AND area_id IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_assinaturas ON assinaturas (tipo, COALESCE(area_id, 0));

-- Certificados emitidos. Nomes e imagens das assinaturas ficam copiados aqui:
-- trocar o gestor depois não altera certificados que já foram emitidos.
CREATE TABLE IF NOT EXISTS certificados (
  id SERIAL PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  colaborador_id INT NOT NULL REFERENCES colaboradores(id) ON DELETE CASCADE,
  trilha_id INT REFERENCES trilhas(id) ON DELETE SET NULL,
  colaborador_nome TEXT NOT NULL,
  trilha_titulo TEXT NOT NULL,
  area_nome TEXT,
  nota INT,
  emitido_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  valido_ate TIMESTAMPTZ,
  rh_nome TEXT NOT NULL, rh_cargo TEXT NOT NULL, rh_imagem BYTEA NOT NULL,
  gestor_nome TEXT NOT NULL, gestor_cargo TEXT NOT NULL, gestor_imagem BYTEA NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cert_colab ON certificados(colaborador_id, trilha_id);
