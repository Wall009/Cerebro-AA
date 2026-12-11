CREATE TABLE IF NOT EXISTS trilhas (
  id SERIAL PRIMARY KEY,
  titulo TEXT NOT NULL,
  descricao TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho','publicada')),
  nota_minima INT NOT NULL DEFAULT 70 CHECK (nota_minima BETWEEN 0 AND 100),
  tem_validade BOOLEAN NOT NULL DEFAULT FALSE,
  validade_meses INT CHECK (validade_meses IS NULL OR validade_meses > 0),
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (NOT tem_validade OR validade_meses IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS modulos (
  id SERIAL PRIMARY KEY,
  trilha_id INT NOT NULL REFERENCES trilhas(id) ON DELETE CASCADE,
  ordem INT NOT NULL,
  titulo TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'texto' CHECK (tipo IN ('texto','pdf')),
  conteudo TEXT NOT NULL DEFAULT '',
  anexo_arquivo TEXT,           -- nome gravado em disco
  anexo_nome TEXT,              -- nome original, exibido ao usuário
  anexo_bytes INT
);
CREATE INDEX IF NOT EXISTS idx_modulos_trilha ON modulos(trilha_id, ordem);

CREATE TABLE IF NOT EXISTS funcao_trilhas (
  funcao_id INT NOT NULL REFERENCES funcoes(id) ON DELETE CASCADE,
  trilha_id INT NOT NULL REFERENCES trilhas(id) ON DELETE CASCADE,
  obrigatoria BOOLEAN NOT NULL DEFAULT TRUE,
  prazo_dias INT CHECK (prazo_dias IS NULL OR prazo_dias > 0),
  PRIMARY KEY (funcao_id, trilha_id)
);

CREATE TABLE IF NOT EXISTS progresso_modulos (
  colaborador_id INT NOT NULL REFERENCES colaboradores(id) ON DELETE CASCADE,
  modulo_id INT NOT NULL REFERENCES modulos(id) ON DELETE CASCADE,
  concluido_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (colaborador_id, modulo_id)
);
