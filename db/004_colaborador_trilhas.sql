-- Atribuição individual (além da atribuição por função)
CREATE TABLE IF NOT EXISTS colaborador_trilhas (
  colaborador_id INT NOT NULL REFERENCES colaboradores(id) ON DELETE CASCADE,
  trilha_id INT NOT NULL REFERENCES trilhas(id) ON DELETE CASCADE,
  obrigatoria BOOLEAN NOT NULL DEFAULT TRUE,
  prazo_dias INT CHECK (prazo_dias IS NULL OR prazo_dias > 0),
  PRIMARY KEY (colaborador_id, trilha_id)
);
