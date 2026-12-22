-- Dataset educativo: Escuela (PseudoUY SQL)
-- Tablas: alumnos, cursos, inscripciones

CREATE TABLE alumnos (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  edad INTEGER NOT NULL,
  departamento TEXT NOT NULL
);

CREATE TABLE cursos (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  nivel TEXT NOT NULL,
  carga_horaria INTEGER NOT NULL
);

CREATE TABLE inscripciones (
  id INTEGER PRIMARY KEY,
  alumno_id INTEGER NOT NULL,
  curso_id INTEGER NOT NULL,
  anio INTEGER NOT NULL,
  nota REAL,
  FOREIGN KEY (alumno_id) REFERENCES alumnos(id),
  FOREIGN KEY (curso_id) REFERENCES cursos(id)
);

INSERT INTO alumnos (id, nombre, edad, departamento) VALUES
  (1, 'Sofía Rodríguez', 19, 'Montevideo'),
  (2, 'Mateo Silva', 22, 'Canelones'),
  (3, 'Valentina Pérez', 20, 'Montevideo'),
  (4, 'Lucas Fernández', 24, 'Maldonado'),
  (5, 'Camila Gómez', 18, 'Salto'),
  (6, 'Joaquín Martínez', 21, 'Canelones'),
  (7, 'Lucía Bentancor', 23, 'Montevideo'),
  (8, 'Tomás Acosta', 20, 'Colonia');

INSERT INTO cursos (id, nombre, nivel, carga_horaria) VALUES
  (1, 'Introducción a SQL', 'Inicial', 24),
  (2, 'Python desde Cero', 'Inicial', 36),
  (3, 'Desarrollo Web Estático', 'Intermedio', 40),
  (4, 'Algoritmos y Lógica', 'Inicial', 30);

INSERT INTO inscripciones (id, alumno_id, curso_id, anio, nota) VALUES
  (1, 1, 1, 2026, 9.5),
  (2, 1, 2, 2026, 8.0),
  (3, 2, 1, 2026, 7.5),
  (4, 3, 3, 2026, 10.0),
  (5, 4, 2, 2026, 6.0),
  (6, 5, 1, 2026, 8.5),
  (7, 6, 4, 2026, 9.0),
  (8, 7, 1, 2026, 10.0),
  (9, 8, 3, 2026, 7.0);
