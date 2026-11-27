const studentSearch = document.querySelector("#student-search");
const studentSelect = document.querySelector("#admin-student-select");
const adminStatus = document.querySelector("#admin-status");
const recordsPanel = document.querySelector("#records-panel");
const marksForm = document.querySelector("#marks-form");
const attendanceForm = document.querySelector("#attendance-form");
const adminLogoutButton = document.querySelector("#admin-logout-button");

function showAdminStatus(message, isSuccess) {
  adminStatus.textContent = message;
  adminStatus.classList.toggle("success", isSuccess);
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  if (response.status === 401) {
    window.location.assign("/");
    throw new Error("Admin sign-in is required.");
  }
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.message || "The request could not be completed.");
  }
  return result;
}

async function loadStudents(search = "") {
  try {
    const previousId = studentSelect.value;
    const result = await fetchJson(
      `/api/admin/students?search=${encodeURIComponent(search)}`
    );
    studentSelect.replaceChildren();

    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent =
      result.students.length > 0 ? "Select a student" : "No students found";
    studentSelect.append(placeholder);

    for (const student of result.students) {
      const option = document.createElement("option");
      option.value = student._id;
      const studentName = student.fullName || "Unnamed student";
      const studentId = student.studentId || "No student ID";
      option.textContent = `${studentName} - ${studentId}`;
      studentSelect.append(option);
    }

    if (result.students.some((student) => student._id === previousId)) {
      studentSelect.value = previousId;
      await loadSelectedStudent();
    } else {
      studentSelect.value = "";
      recordsPanel.hidden = true;
    }
    if (result.students.length === 0) {
      showAdminStatus("No matching student records were found.", false);
    } else {
      showAdminStatus("", false);
    }
  } catch (error) {
    showAdminStatus(error.message, false);
  }
}

async function loadSelectedStudent() {
  const studentId = studentSelect.value;
  if (!studentId) {
    recordsPanel.hidden = true;
    return;
  }

  try {
    const result = await fetchJson(`/api/admin/students/${studentId}`);
    const student = result.student;
    document.querySelector("#selected-student-name").textContent =
      student.fullName || "Unnamed student";
    document.querySelector("#selected-student-id").textContent =
      student.studentId;
    document.querySelector("#selected-student-course").textContent =
      `${student.course || "Course not set"} - ${
        student.semester ? `Semester ${student.semester}` : "Semester not set"
      }`;
    renderRecords("admin-marks-table", student.marks, [
      { heading: "Subject", value: (mark) => mark.subject },
      { heading: "Semester", value: (mark) => mark.semester },
      { heading: "Exam", value: (mark) => mark.exam },
      {
        heading: "Score",
        value: (mark) => `${mark.marksObtained} / ${mark.maximumMarks}`,
      },
    ]);
    renderRecords("admin-attendance-table", student.attendance, [
      { heading: "Subject", value: (record) => record.subject },
      { heading: "Semester", value: (record) => record.semester },
      {
        heading: "Classes attended",
        value: (record) => `${record.classesAttended} / ${record.classesHeld}`,
      },
      {
        heading: "Attendance",
        value: (record) =>
          `${Math.round(
            (record.classesAttended / record.classesHeld) * 100
          )}%`,
      },
    ]);
    recordsPanel.hidden = false;
  } catch (error) {
    showAdminStatus(error.message, false);
  }
}

function renderRecords(containerId, records, columns) {
  const container = document.querySelector(`#${containerId}`);
  container.replaceChildren();
  if (!records || records.length === 0) {
    const empty = document.createElement("p");
    empty.className = "admin-empty";
    empty.textContent = "No records yet.";
    container.append(empty);
    return;
  }

  const table = document.createElement("table");
  table.className = "admin-table";
  const head = document.createElement("thead");
  const headerRow = document.createElement("tr");
  for (const column of columns) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = column.heading;
    headerRow.append(cell);
  }
  head.append(headerRow);

  const body = document.createElement("tbody");
  for (const record of records) {
    const row = document.createElement("tr");
    for (const column of columns) {
      const cell = document.createElement("td");
      cell.textContent = String(column.value(record));
      row.append(cell);
    }
    body.append(row);
  }
  table.append(head, body);
  container.append(table);
}

async function saveAcademicRecord(event, recordType) {
  event.preventDefault();
  const studentId = studentSelect.value;
  if (!studentId) {
    showAdminStatus("Select a student first.", false);
    return;
  }

  const form = event.currentTarget;
  const button = form.querySelector("button[type=submit]");
  button.disabled = true;
  showAdminStatus("", false);

  const formData = new FormData(form);
  try {
    const result = await fetchJson(
      `/api/admin/students/${studentId}/${recordType}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(formData.entries())),
      }
    );
    showAdminStatus(result.message, true);
    form.reset();
    if (recordType === "marks") {
      document.querySelector("#maximum-marks").value = "100";
    }
    await loadSelectedStudent();
  } catch (error) {
    showAdminStatus(error.message, false);
  } finally {
    button.disabled = false;
  }
}

marksForm.addEventListener("submit", (event) =>
  saveAcademicRecord(event, "marks")
);
attendanceForm.addEventListener("submit", (event) =>
  saveAcademicRecord(event, "attendance")
);
studentSelect.addEventListener("change", loadSelectedStudent);

let searchTimer;
studentSearch.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => loadStudents(studentSearch.value), 250);
});

adminLogoutButton.addEventListener("click", async () => {
  adminLogoutButton.disabled = true;
  try {
    await fetchJson("/api/auth/logout", { method: "POST" });
    window.location.assign("/");
  } catch (error) {
    showAdminStatus(error.message, false);
  } finally {
    adminLogoutButton.disabled = false;
  }
});

async function initializeAdminRecords() {
  try {
    const session = await fetchJson("/api/auth/session");
    if (!session.authenticated) {
      window.location.assign("/");
      return;
    }
    await loadStudents();
  } catch (error) {
    showAdminStatus(error.message, false);
  }
}

initializeAdminRecords();
