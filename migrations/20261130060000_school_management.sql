-- ==============================================================================
-- Migração Fase 3: Gestão Escolar Completa para as Crianças
-- ==============================================================================

-- 1. Perfis dos Estudantes
CREATE TABLE IF NOT EXISTS students (
  id CHAR(36) NOT NULL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  school_name VARCHAR(160) NULL,
  grade_level VARCHAR(80) NULL,
  shift ENUM('morning', 'afternoon', 'full_time') NOT NULL DEFAULT 'morning',
  teacher_name VARCHAR(120) NULL,
  school_phone VARCHAR(60) NULL,
  portal_url VARCHAR(300) NULL,
  color VARCHAR(20) NOT NULL DEFAULT '#7c3aed',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Grade Horária & Atividades Extracurriculares (+ O que levar na mochila)
CREATE TABLE IF NOT EXISTS school_schedule (
  id CHAR(36) NOT NULL PRIMARY KEY,
  student_id CHAR(36) NOT NULL,
  day_of_week TINYINT NOT NULL,
  start_time VARCHAR(5) NOT NULL,
  end_time VARCHAR(5) NULL,
  subject VARCHAR(120) NOT NULL,
  activity_type ENUM('class', 'extra') NOT NULL DEFAULT 'class',
  bring_items VARCHAR(200) NULL,
  location VARCHAR(120) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sched_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Provas, Trabalhos, Deveres de Casa & Reuniões Escolares
CREATE TABLE IF NOT EXISTS school_assignments (
  id CHAR(36) NOT NULL PRIMARY KEY,
  student_id CHAR(36) NOT NULL,
  subject VARCHAR(100) NOT NULL,
  title VARCHAR(180) NOT NULL,
  assignment_type ENUM('homework', 'exam', 'project', 'event') NOT NULL DEFAULT 'homework',
  due_date DATE NOT NULL,
  status ENUM('pending', 'studying', 'done') NOT NULL DEFAULT 'pending',
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_school_assign_due (due_date),
  CONSTRAINT fk_assign_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Boletim & Notas por Matéria / Bimestre
CREATE TABLE IF NOT EXISTS school_grades (
  id CHAR(36) NOT NULL PRIMARY KEY,
  student_id CHAR(36) NOT NULL,
  subject VARCHAR(100) NOT NULL,
  term VARCHAR(40) NOT NULL DEFAULT '1º Bimestre',
  score DECIMAL(5,2) NOT NULL,
  max_score DECIMAL(5,2) NOT NULL DEFAULT 10.00,
  notes VARCHAR(200) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_grades_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Lista de Materiais, Livros & Uniformes
CREATE TABLE IF NOT EXISTS school_supplies (
  id CHAR(36) NOT NULL PRIMARY KEY,
  student_id CHAR(36) NOT NULL,
  item_name VARCHAR(160) NOT NULL,
  quantity VARCHAR(40) DEFAULT '1 un',
  category VARCHAR(60) NOT NULL DEFAULT 'Material',
  is_acquired TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_supplies_student FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
