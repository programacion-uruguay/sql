// Adaptador de motor SQL en memoria (sql.js / SQLite WASM) + traductor de errores al español

const SQL_WASM_CDN = "https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/";

let SQL = null;
let db = null;
let savedSeedSql = "";

async function ensureSqlJs() {
  if (SQL) return SQL;
  if (typeof window.initSqlJs !== "function") {
    throw new Error("No se pudo cargar sql.js en el navegador.");
  }
  SQL = await window.initSqlJs({
    locateFile: (file) => `${SQL_WASM_CDN}${file}`,
  });
  return SQL;
}

/**
 * Inicializa la base de datos en memoria ejecutando el SQL semilla.
 * @param {string} seedSql
 */
export async function initDb(seedSql) {
  await ensureSqlJs();
  savedSeedSql = typeof seedSql === "string" ? seedSql : "";

  if (db) {
    db.close();
    db = null;
  }

  db = new SQL.Database();
  if (savedSeedSql.trim()) {
    db.run(savedSeedSql);
  }
}

/**
 * Reinicia la base de datos en memoria al estado inicial de seedSql.
 */
export function resetDb() {
  if (!SQL) {
    throw new Error("El motor SQL todavía no fue inicializado.");
  }
  if (db) {
    db.close();
  }
  db = new SQL.Database();
  if (savedSeedSql.trim()) {
    db.run(savedSeedSql);
  }
}

/**
 * Devuelve el esquema de tablas y columnas de la base actual.
 * @returns {Array<{ table: string, columns: Array<{ name: string, type: string, pk: boolean }> }>}
 */
export function getSchema() {
  if (!db) return [];

  const tablesRes = db.exec(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name;"
  );
  if (!tablesRes.length) return [];

  const tableNames = tablesRes[0].values.map((row) => String(row[0]));

  return tableNames.map((table) => {
    const safeName = table.replace(/"/g, '""');
    const infoRes = db.exec(`PRAGMA table_info("${safeName}");`);
    const columns = infoRes.length
      ? infoRes[0].values.map((col) => ({
          name: String(col[1]),
          type: String(col[2] || "TEXT"),
          pk: Number(col[5]) === 1,
        }))
      : [];

    return { table, columns };
  });
}

/**
 * Traduce errores comunes de SQLite a mensajes breves en español con pista.
 * @param {string} rawMessage
 * @param {string} sql
 * @returns {{ errorEs: string, hint: string }}
 */
export function translateSqlError(rawMessage, sql = "") {
  const msg = String(rawMessage || "").trim();

  // Tabla inexistente
  const noTableMatch = msg.match(/no such table:\s*(.+)/i);
  if (noTableMatch) {
    const table = noTableMatch[1].trim();
    return {
      errorEs: `La tabla «${table}» no existe.`,
      hint: "Revisá el panel de Esquema a la izquierda para ver los nombres exactos de las tablas.",
    };
  }

  // Columna inexistente
  const noColMatch = msg.match(/no such column:\s*(.+)/i);
  if (noColMatch) {
    const col = noColMatch[1].trim();
    return {
      errorEs: `La columna «${col}» no existe.`,
      hint: "Verificá el nombre en el Esquema. Si es un texto (como 'Montevideo'), recordá usar comillas simples.",
    };
  }

  // Funciones de agregación usadas en WHERE o mal usadas
  if (/misuse of aggregate|aggregate functions are not allowed in WHERE/i.test(msg)) {
    return {
      errorEs: "No podés usar funciones de agregación (COUNT, SUM, AVG) dentro de WHERE.",
      hint: "Usá WHERE para filtrar filas antes de agrupar, o HAVING después de GROUP BY para filtrar grupos.",
    };
  }

  // HAVING sin GROUP BY
  if (/GROUP BY clause is required before HAVING/i.test(msg)) {
    return {
      errorEs: "Usaste HAVING sin una cláusula GROUP BY.",
      hint: "Agregá GROUP BY antes de HAVING, o usá WHERE si querés filtrar filas individuales.",
    };
  }

  // Columna ambigua en JOINs
  const ambigMatch = msg.match(/ambiguous column name:\s*(.+)/i);
  if (ambigMatch) {
    const col = ambigMatch[1].trim();
    return {
      errorEs: `La columna «${col}» aparece en más de una tabla.`,
      hint: `Especificá la tabla delante del nombre, por ejemplo: alumnos.${col}.`,
    };
  }

  // Error de sintaxis cerca de token específico
  const syntaxMatch = msg.match(/near\s+"([^"]+)":\s*syntax error/i);
  if (syntaxMatch) {
    const token = syntaxMatch[1];
    if (/^(GROUP|BY|HAVING)$/i.test(token)) {
      return {
        errorEs: `Error de sintaxis en GROUP BY / HAVING cerca de «${token}».`,
        hint: "El orden correcto es: SELECT ... FROM ... WHERE ... GROUP BY ... HAVING ... ORDER BY ...",
      };
    }
    if (/^WHERE$/i.test(token)) {
      return {
        errorEs: "Error de sintaxis en la cláusula WHERE.",
        hint: "WHERE va después de FROM y antes de GROUP BY o ORDER BY (ej: WHERE edad >= 20).",
      };
    }
    return {
      errorEs: `Error de sintaxis cerca de «${token}».`,
      hint: "Revisá comas, paréntesis y el orden de las palabras clave (SELECT, FROM, WHERE, GROUP BY, ORDER BY).",
    };
  }

  // Entrada incompleta
  if (/incomplete input/i.test(msg)) {
    return {
      errorEs: "La consulta quedó incompleta.",
      hint: "Fijate si falta cerrar alguna comilla simple (') o algún paréntesis.",
    };
  }

  // Token no reconocido
  if (/unrecognized token/i.test(msg)) {
    return {
      errorEs: "Hay un símbolo o carácter no reconocido en la consulta.",
      hint: "Usá comillas simples (') para textos y evitá comillas tipográficas (“ ”) o caracteres especiales.",
    };
  }

  // Detección adicional si escribió WHERE y GROUP BY en orden invertido
  if (/GROUP\s+BY[\s\S]+WHERE/i.test(sql)) {
    return {
      errorEs: "WHERE debe ir antes de GROUP BY.",
      hint: "Escribí primero WHERE para filtrar las filas y luego GROUP BY para agruparlas.",
    };
  }

  return {
    errorEs: `Error al ejecutar la consulta: ${msg || "error desconocido"}`,
    hint: "Revisá la sintaxis SQL y los nombres de tablas y columnas en el panel de Esquema.",
  };
}

/**
 * Ejecuta una consulta SQL y devuelve un resultado normalizado.
 * @param {string} sql
 * @returns {{ ok: boolean, columns: string[], rows: Array<Array<any>>, errorEs: string | null, hint: string | null }}
 */
export function runQuery(sql) {
  if (!db) {
    return {
      ok: false,
      columns: [],
      rows: [],
      errorEs: "La base de datos no está inicializada.",
      hint: "Recargá la página o presioná Reiniciar.",
    };
  }

  const trimmed = typeof sql === "string" ? sql.trim() : "";
  if (!trimmed) {
    return {
      ok: false,
      columns: [],
      rows: [],
      errorEs: "La consulta está vacía.",
      hint: "Escribí una sentencia SQL (por ejemplo: SELECT * FROM alumnos;) y presioná Ejecutar.",
    };
  }

  try {
    const results = db.exec(trimmed);
    if (!results.length) {
      return {
        ok: true,
        columns: [],
        rows: [],
        errorEs: null,
        hint: null,
      };
    }

    const lastResult = results[results.length - 1];
    return {
      ok: true,
      columns: lastResult.columns,
      rows: lastResult.values,
      errorEs: null,
      hint: null,
    };
  } catch (err) {
    const { errorEs, hint } = translateSqlError(err?.message, trimmed);
    return {
      ok: false,
      columns: [],
      rows: [],
      errorEs,
      hint,
    };
  }
}

window.SqlEngine = {
  initDb,
  runQuery,
  getSchema,
  resetDb,
};
