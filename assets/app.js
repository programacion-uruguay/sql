import { initDb, runQuery, getSchema, resetDb } from "./sql-engine.js";

const EXERCISES_PATH = "exercises/nivel-1.json";

const dom = {
  exerciseSelect: document.getElementById("exercise-select"),
  dbStatus: document.getElementById("db-status"),
  schemaList: document.getElementById("schema-list"),
  sqlEditor: document.getElementById("sql-editor"),
  runBtn: document.getElementById("run-btn"),
  resetBtn: document.getElementById("reset-btn"),
  validationBadge: document.getElementById("validation-badge"),
  exerciseTitle: document.getElementById("exercise-title"),
  exercisePrompt: document.getElementById("exercise-prompt"),
  exerciseHint: document.getElementById("exercise-hint"),
  hintBtn: document.getElementById("hint-btn"),
  feedbackBox: document.getElementById("feedback-box"),
  resultsContainer: document.getElementById("results-container"),
};

let exercisesData = null;
let currentExercise = null;

function setStatus(text, state = "") {
  dom.dbStatus.textContent = text;
  dom.dbStatus.className = `status-pill ${state}`.trim();
}

function setValidationBadge(text, variant = "neutral") {
  dom.validationBadge.textContent = text;
  dom.validationBadge.className = `badge badge-${variant}`;
}

function showFeedback(variant, title, detail = "") {
  dom.feedbackBox.hidden = false;
  dom.feedbackBox.className = `feedback-box ${variant}`;
  dom.feedbackBox.replaceChildren();

  const pTitle = document.createElement("p");
  pTitle.className = "feedback-title";
  pTitle.textContent = title;
  dom.feedbackBox.appendChild(pTitle);

  if (detail) {
    const pDetail = document.createElement("p");
    pDetail.className = "feedback-hint";
    pDetail.textContent = detail;
    dom.feedbackBox.appendChild(pDetail);
  }
}

function clearFeedback() {
  dom.feedbackBox.hidden = true;
  dom.feedbackBox.replaceChildren();
}

function renderSchema() {
  const schema = getSchema();
  dom.schemaList.replaceChildren();

  if (!schema.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No hay tablas cargadas.";
    dom.schemaList.appendChild(empty);
    return;
  }

  for (const item of schema) {
    const card = document.createElement("div");
    card.className = "schema-table";

    const header = document.createElement("div");
    header.className = "schema-table-name";
    header.textContent = item.table;
    card.appendChild(header);

    const list = document.createElement("ul");
    list.className = "schema-columns";

    for (const col of item.columns) {
      const li = document.createElement("li");

      const left = document.createElement("span");
      left.className = "col-name";
      left.textContent = col.name;

      if (col.pk) {
        const pk = document.createElement("span");
        pk.className = "col-pk";
        pk.textContent = "PK";
        left.appendChild(pk);
      }

      const right = document.createElement("span");
      right.className = "col-type";
      right.textContent = col.type;

      li.appendChild(left);
      li.appendChild(right);
      list.appendChild(li);
    }

    card.appendChild(list);
    dom.schemaList.appendChild(card);
  }
}

function renderResults(columns, rows) {
  dom.resultsContainer.replaceChildren();

  if (!columns.length) {
    const msg = document.createElement("p");
    msg.className = "muted";
    msg.textContent = "La sentencia se ejecutó correctamente (sin filas para mostrar).";
    dom.resultsContainer.appendChild(msg);
    return;
  }

  const meta = document.createElement("p");
  meta.className = "results-meta";
  meta.textContent = `${rows.length} ${rows.length === 1 ? "fila" : "filas"} · ${columns.length} ${
    columns.length === 1 ? "columna" : "columnas"
  }`;
  dom.resultsContainer.appendChild(meta);

  const wrap = document.createElement("div");
  wrap.className = "results-table-wrap";

  const table = document.createElement("table");
  table.className = "results-table";

  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  for (const col of columns) {
    const th = document.createElement("th");
    th.textContent = col;
    headRow.appendChild(th);
  }
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  for (const row of rows) {
    const tr = document.createElement("tr");
    for (const cell of row) {
      const td = document.createElement("td");
      td.textContent = cell === null ? "NULL" : String(cell);
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);

  wrap.appendChild(table);
  dom.resultsContainer.appendChild(wrap);
}

function normalizeRow(row) {
  return JSON.stringify(row.map((v) => (v === null ? null : v)));
}

function validateExercise(result, exercise) {
  if (!exercise?.esperado) return { passed: true, message: "Consulta ejecutada." };

  const { columnas, filas, ordenImporta } = exercise.esperado;

  const actualCols = result.columns.map((c) => c.toLowerCase());
  const expectedCols = columnas.map((c) => c.toLowerCase());

  if (
    actualCols.length !== expectedCols.length ||
    actualCols.some((c, i) => c !== expectedCols[i])
  ) {
    return {
      passed: false,
      message: `Las columnas no coinciden. Se esperaba: ${columnas.join(", ")}.`,
    };
  }

  if (result.rows.length !== filas.length) {
    return {
      passed: false,
      message: `Cantidad de filas distinta: obtuviste ${result.rows.length} y se esperaban ${filas.length}.`,
    };
  }

  const actualRows = result.rows.map(normalizeRow);
  const expectedRows = filas.map(normalizeRow);

  if (ordenImporta) {
    const exactMatch = actualRows.every((r, i) => r === expectedRows[i]);
    if (!exactMatch) {
      return {
        passed: false,
        message: "Las filas están pero no en el orden esperado. Revisá tu ORDER BY.",
      };
    }
  } else {
    const sortedActual = [...actualRows].sort();
    const sortedExpected = [...expectedRows].sort();
    const setMatch = sortedActual.every((r, i) => r === sortedExpected[i]);
    if (!setMatch) {
      return {
        passed: false,
        message: "Los datos obtenidos no coinciden con la consigna. Revisá tu filtro.",
      };
    }
  }

  return {
    passed: true,
    message: "¡Excelente! La consulta cumple con la consigna.",
  };
}

function selectExercise(exerciseId) {
  const found = exercisesData?.ejercicios?.find((e) => e.id === exerciseId);
  if (!found) return;

  currentExercise = found;
  dom.exerciseTitle.textContent = found.titulo;
  dom.exercisePrompt.textContent = found.consigna;
  dom.exerciseHint.textContent = found.pista || "";
  dom.exerciseHint.hidden = true;
  dom.hintBtn.setAttribute("aria-expanded", "false");
  dom.hintBtn.textContent = "💡 Ver pista";

  dom.sqlEditor.value = found.consultaInicial || "";
  setValidationBadge("Sin ejecutar", "neutral");
  clearFeedback();

  dom.resultsContainer.replaceChildren();
  const placeholder = document.createElement("p");
  placeholder.className = "muted";
  placeholder.textContent = "Ejecutá tu consulta para ver los resultados acá.";
  dom.resultsContainer.appendChild(placeholder);
}

function handleRun() {
  const sql = dom.sqlEditor.value;
  const result = runQuery(sql);

  if (!result.ok) {
    setValidationBadge("Error", "error");
    showFeedback("error", result.errorEs, result.hint);
    dom.resultsContainer.replaceChildren();
    return;
  }

  renderResults(result.columns, result.rows);

  const check = validateExercise(result, currentExercise);
  if (check.passed) {
    setValidationBadge("Correcto", "success");
    showFeedback("success", check.message);
  } else {
    setValidationBadge("Revisar", "warn");
    showFeedback("warn", "El SQL es válido, pero el resultado todavía no coincide.", check.message);
  }
}

function handleReset() {
  try {
    resetDb();
    renderSchema();
    if (currentExercise) {
      selectExercise(currentExercise.id);
    }
    setStatus("Base reiniciada", "ready");
  } catch (err) {
    setStatus("Error al reiniciar", "error");
    showFeedback("error", "No se pudo reiniciar la base de datos.", err?.message || "");
  }
}

function bindEvents() {
  dom.runBtn.addEventListener("click", handleRun);
  dom.resetBtn.addEventListener("click", handleReset);

  dom.exerciseSelect.addEventListener("change", (e) => {
    selectExercise(e.target.value);
  });

  dom.hintBtn.addEventListener("click", () => {
    const isHidden = dom.exerciseHint.hidden;
    dom.exerciseHint.hidden = !isHidden;
    dom.hintBtn.setAttribute("aria-expanded", String(isHidden));
    dom.hintBtn.textContent = isHidden ? "🙈 Ocultar pista" : "💡 Ver pista";
  });

  dom.sqlEditor.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      handleRun();
      return;
    }

    if (e.key === "Tab") {
      e.preventDefault();
      const start = dom.sqlEditor.selectionStart;
      const end = dom.sqlEditor.selectionEnd;
      const value = dom.sqlEditor.value;
      dom.sqlEditor.value = `${value.slice(0, start)}  ${value.slice(end)}`;
      dom.sqlEditor.selectionStart = dom.sqlEditor.selectionEnd = start + 2;
    }
  });
}

async function bootstrap() {
  dom.runBtn.disabled = true;
  dom.resetBtn.disabled = true;

  try {
    const exRes = await fetch(EXERCISES_PATH);
    if (!exRes.ok) {
      throw new Error(`No se pudo cargar ${EXERCISES_PATH}`);
    }
    exercisesData = await exRes.json();

    const datasetPath = exercisesData.dataset || "datasets/escuela.sql";
    const sqlRes = await fetch(datasetPath);
    if (!sqlRes.ok) {
      throw new Error(`No se pudo cargar ${datasetPath}`);
    }
    const seedSql = await sqlRes.text();

    await initDb(seedSql);
    renderSchema();

    dom.exerciseSelect.replaceChildren();
    for (const ej of exercisesData.ejercicios) {
      const option = document.createElement("option");
      option.value = ej.id;
      option.textContent = ej.titulo;
      dom.exerciseSelect.appendChild(option);
    }

    if (exercisesData.ejercicios.length) {
      selectExercise(exercisesData.ejercicios[0].id);
    }

    bindEvents();
    dom.runBtn.disabled = false;
    dom.resetBtn.disabled = false;
    setStatus("Motor listo", "ready");
  } catch (err) {
    setStatus("Error de carga", "error");
    showFeedback(
      "error",
      "No se pudo inicializar la aplicación.",
      err?.message || "Verificá que la app se esté sirviendo por HTTP/HTTPS."
    );
  }
}

bootstrap();
