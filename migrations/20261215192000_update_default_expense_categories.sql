-- ==============================================================================
-- ATUALIZAÇÃO DAS CATEGORIAS PADRÃO DE DESPESA (17 CATEGORIAS)
-- Preserva os IDs equivalentes para manter histórico de transações e tetos.
-- ==============================================================================

INSERT INTO categories (id, name, type, color, icon, is_default) VALUES
  ('cat-exp-agua',             'Água',                'expense', '#0284c7', 'droplets', 1),
  ('cat-exp-luz',              'Luz',                 'expense', '#eab308', 'zap', 1),
  ('cat-exp-internet',         'Internet',            'expense', '#2563eb', 'wifi', 1),
  ('cat-exp-telefone',         'Telefone',            'expense', '#0ea5e9', 'phone', 1),
  ('cat-exp-alimentacao',      'Alimentação',         'expense', '#ea580c', 'utensils', 1),
  ('cat-exp-delivery',         'Delivery',            'expense', '#f97316', 'shopping-bag', 1),
  ('cat-exp-assinaturas',      'Assinaturas',         'expense', '#0891b2', 'repeat', 1),
  ('cat-exp-educacao',         'Educação',            'expense', '#7c3aed', 'graduation-cap', 1),
  ('cat-exp-lazer',            'Lazer',               'expense', '#db2777', 'sparkles', 1),
  ('cat-exp-viagens',          'Viagens',             'expense', '#ec4899', 'plane', 1),
  ('cat-exp-manutencao',       'Manutenção (casa)',   'expense', '#ca8a04', 'home', 1),
  ('cat-exp-manutencao-carro', 'Manutenção (carro)',  'expense', '#b45309', 'wrench', 1),
  ('cat-exp-saude',            'Saúde',               'expense', '#dc2626', 'heart-pulse', 1),
  ('cat-exp-farmacia',         'Farmácia',            'expense', '#e11d48', 'pill', 1),
  ('cat-exp-mercado',          'Mercado',             'expense', '#16a34a', 'shopping-cart', 1),
  ('cat-exp-outros',           'Outras Despesas',     'expense', '#64748b', 'tag', 1),
  ('cat-exp-transporte',       'Transporte',          'expense', '#4f46e5', 'car', 1)
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  color = VALUES(color),
  icon = VALUES(icon),
  is_default = 1;

DELETE FROM categories WHERE id IN ('cat-exp-moradia', 'cat-exp-contas');
