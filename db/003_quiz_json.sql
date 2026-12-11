-- Perguntas do quiz de cada módulo (a tela de quiz entra na Fase 2)
ALTER TABLE modulos ADD COLUMN IF NOT EXISTS quiz JSONB NOT NULL DEFAULT '[]'::jsonb;
