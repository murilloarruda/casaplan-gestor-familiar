-- ==============================================================================
-- FASE 20: HIERARQUIA DE CATEGORIAS (10 GRUPOS PRINCIPAIS + SUBCATEGORIAS)
-- ==============================================================================

ALTER TABLE categories ADD COLUMN parent_id CHAR(36) NULL AFTER type;
ALTER TABLE categories ADD INDEX idx_categories_parent (parent_id);
ALTER TABLE categories ADD CONSTRAINT fk_categories_parent
  FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE SET NULL;

-- 1. Inserir os 10 Grupos Principais (parent_id = NULL)
INSERT INTO categories (id, name, type, parent_id, color, icon, is_default) VALUES
  ('cat-grp-moradia',       'Moradia & Casa',                      'expense', NULL, '#0f766e', 'home', 1),
  ('cat-grp-alimentacao',   'Alimentação & Mercado',               'expense', NULL, '#16a34a', 'shopping-cart', 1),
  ('cat-grp-transporte',    'Transporte & Carro',                  'expense', NULL, '#4f46e5', 'car', 1),
  ('cat-grp-filhos',        'Filhos / Criança',                    'expense', NULL, '#ec4899', 'baby', 1),
  ('cat-grp-saude',         'Saúde & Farmácia',                    'expense', NULL, '#dc2626', 'heart-pulse', 1),
  ('cat-grp-educacao',      'Educação',                            'expense', NULL, '#7c3aed', 'graduation-cap', 1),
  ('cat-grp-vestuario',     'Vestuário & Cuidados Pessoais',       'expense', NULL, '#db2777', 'shirt', 1),
  ('cat-grp-impostos',      'Impostos & Seguros',                  'expense', NULL, '#b45309', 'shield', 1),
  ('cat-grp-lazer',         'Lazer, Assinaturas & Viagens',        'expense', NULL, '#0891b2', 'sparkles', 1),
  ('cat-grp-outros',        'Presentes, Pet, Investimentos & Outros', 'expense', NULL, '#64748b', 'tag', 1)
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  parent_id = NULL,
  color = VALUES(color),
  icon = VALUES(icon),
  is_default = 1;

-- 2. Inserir / Vincular todas as Subcategorias preservando os IDs já existentes
INSERT INTO categories (id, name, type, parent_id, color, icon, is_default) VALUES
  -- Moradia & Casa
  ('cat-exp-condominio',       'Condomínio',          'expense', 'cat-grp-moradia',     '#0f766e', 'building', 1),
  ('cat-exp-financiamento',    'Financiamento',       'expense', 'cat-grp-moradia',     '#0d9488', 'landmark', 1),
  ('cat-exp-agua',             'Água',                'expense', 'cat-grp-moradia',     '#0284c7', 'droplets', 1),
  ('cat-exp-luz',              'Luz',                 'expense', 'cat-grp-moradia',     '#eab308', 'zap', 1),
  ('cat-exp-internet',         'Internet',            'expense', 'cat-grp-moradia',     '#2563eb', 'wifi', 1),
  ('cat-exp-telefone',         'Telefone',            'expense', 'cat-grp-moradia',     '#0ea5e9', 'phone', 1),
  ('cat-exp-manutencao',       'Manutenção (casa)',   'expense', 'cat-grp-moradia',     '#ca8a04', 'wrench', 1),

  -- Alimentação & Mercado
  ('cat-exp-mercado',          'Mercado',             'expense', 'cat-grp-alimentacao', '#16a34a', 'shopping-cart', 1),
  ('cat-exp-alimentacao',      'Alimentação',         'expense', 'cat-grp-alimentacao', '#ea580c', 'utensils', 1),
  ('cat-exp-delivery',         'Delivery',            'expense', 'cat-grp-alimentacao', '#f97316', 'shopping-bag', 1),

  -- Transporte & Carro
  ('cat-exp-transporte',       'Transporte',          'expense', 'cat-grp-transporte',  '#4f46e5', 'car', 1),
  ('cat-exp-combustivel',      'Combustível',         'expense', 'cat-grp-transporte',  '#6366f1', 'fuel', 1),
  ('cat-exp-manutencao-carro', 'Manutenção (carro)',  'expense', 'cat-grp-transporte',  '#4338ca', 'wrench', 1),

  -- Filhos / Criança
  ('cat-exp-mensalidade',      'Mensalidade',         'expense', 'cat-grp-filhos',      '#ec4899', 'graduation-cap', 1),
  ('cat-exp-fraldas',          'Fraldas',             'expense', 'cat-grp-filhos',      '#f472b6', 'baby', 1),
  ('cat-exp-roupas-infantis',  'Roupas infantis',     'expense', 'cat-grp-filhos',      '#db2777', 'shirt', 1),
  ('cat-exp-calcados-infantis','Calçados infantis',   'expense', 'cat-grp-filhos',      '#be185d', 'footprints', 1),
  ('cat-exp-brinquedos',       'Brinquedos',          'expense', 'cat-grp-filhos',      '#e879f9', 'gift', 1),
  ('cat-exp-festinhas',        'Festinhas',           'expense', 'cat-grp-filhos',      '#d946ef', 'cake', 1),

  -- Saúde & Farmácia
  ('cat-exp-saude',            'Saúde',               'expense', 'cat-grp-saude',       '#dc2626', 'heart-pulse', 1),
  ('cat-exp-farmacia',         'Farmácia',            'expense', 'cat-grp-saude',       '#e11d48', 'pill', 1),

  -- Educação
  ('cat-exp-educacao',         'Educação',            'expense', 'cat-grp-educacao',    '#7c3aed', 'graduation-cap', 1),

  -- Vestuário & Cuidados Pessoais
  ('cat-exp-roupas',           'Roupas',              'expense', 'cat-grp-vestuario',   '#db2777', 'shirt', 1),
  ('cat-exp-calcados',         'Calçados',            'expense', 'cat-grp-vestuario',   '#be185d', 'footprints', 1),
  ('cat-exp-salao',            'Salão',               'expense', 'cat-grp-vestuario',   '#a21caf', 'scissors', 1),
  ('cat-exp-cosmeticos',       'Cosméticos',          'expense', 'cat-grp-vestuario',   '#c026d3', 'sparkles', 1),

  -- Impostos & Seguros
  ('cat-exp-iptu',             'IPTU',                'expense', 'cat-grp-impostos',    '#b45309', 'file-text', 1),
  ('cat-exp-ipva',             'IPVA',                'expense', 'cat-grp-impostos',    '#d97706', 'car', 1),
  ('cat-exp-licenciamento',    'Licenciamento',       'expense', 'cat-grp-impostos',    '#92400e', 'file-check', 1),
  ('cat-exp-seguro',           'Seguro',              'expense', 'cat-grp-impostos',    '#78350f', 'shield', 1),

  -- Lazer, Assinaturas & Viagens
  ('cat-exp-lazer',            'Lazer',               'expense', 'cat-grp-lazer',       '#0891b2', 'sparkles', 1),
  ('cat-exp-viagens',          'Viagens',             'expense', 'cat-grp-lazer',       '#0284c7', 'plane', 1),
  ('cat-exp-assinaturas',      'Assinaturas',         'expense', 'cat-grp-lazer',       '#0e7490', 'repeat', 1),

  -- Presentes, Pet, Investimentos & Outros
  ('cat-exp-presentes',        'Presentes',           'expense', 'cat-grp-outros',      '#ec4899', 'gift', 1),
  ('cat-exp-doacoes',          'Doações',             'expense', 'cat-grp-outros',      '#10b981', 'heart', 1),
  ('cat-exp-pet',              'Pet',                 'expense', 'cat-grp-outros',      '#f59e0b', 'paw-print', 1),
  ('cat-exp-investimentos',    'Investimentos',       'expense', 'cat-grp-outros',      '#15803d', 'trending-up', 1),
  ('cat-exp-reserva',          'Reserva',             'expense', 'cat-grp-outros',      '#0d9488', 'piggy-bank', 1),
  ('cat-exp-outros',           'Outras Despesas',     'expense', 'cat-grp-outros',      '#64748b', 'tag', 1)
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  parent_id = VALUES(parent_id),
  color = VALUES(color),
  icon = VALUES(icon),
  is_default = 1;
