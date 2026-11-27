const studentLoginForm = document.querySelector("#student-login-form");
const studentLoginMessage = document.querySelector("#student-login-message");
const studentLoginButton = document.querySelector("#student-login-button");
const profileLoading = document.querySelector("#profile-loading");
const profileError = document.querySelector("#profile-error");
const profileContent = document.querySelector("#student-profile-content");
const contactForm = document.querySelector("#contact-form");
const contactMessage = document.querySelector("#contact-message");
const contactSaveButton = document.querySelector("#contact-save-button");
const studentLogoutButton = document.querySelector("#student-logout-button");

if (studentLoginForm) {
  studentLoginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    studentLoginButton.disabled = true;
    studentLoginMessage.textContent = "";

    const formData = new FormData(studentLoginForm);
    try {
      const response = await fetch("/api/student-auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: formData.get("email"),
          password: formData.get("password"),
        }),
      });
      const result = await response.json();

      if (!response.ok) {
        studentLoginMessage.textContent =
          result.message || "Unable to sign in.";
        return;
      }

      window.location.assign("/students/profile");
    } catch {
      studentLoginMessage.textContent =
        "Unable to connect to the server. Please try again.";
    } finally {
      studentLoginButton.disabled = false;
    }
  });
}

function setProfileValue(id, value) {
  const element = document.querySelector(`#${id}`);
  element.textContent = value || "Not provided";
}

function displayStudentProfile(student) {
  setProfileValue("profile-welcome-name", student.fullName);
  setProfileValue("profile-student-id", student.studentId);
  setProfileValue("profile-full-name", student.fullName);
  setProfileValue("profile-email", student.email);
  setProfileValue(
    "profile-date-of-birth",
    new Date(student.dateOfBirth).toLocaleDateString()
  );
  setProfileValue("profile-phone", student.phone);
  setProfileValue("profile-address", student.address);
  setProfileValue("profile-course", student.course);
  setProfileValue("profile-semester", `Semester ${student.semester}`);
  renderRecordTable(
    "marks-table-wrap",
    "marks-empty",
    student.marks || [],
    [
      { heading: "Subject", value: (mark) => mark.subject },
      { heading: "Semester", value: (mark) => mark.semester },
      { heading: "Exam", value: (mark) => mark.exam },
      {
        heading: "Score",
        value: (mark) =>
          `${mark.marksObtained} / ${mark.maximumMarks} (${Math.round(
            (mark.marksObtained / mark.maximumMarks) * 100
          )}%)`,
      },
    ],
    "No marks have been recorded yet."
  );
  renderRecordTable(
    "attendance-table-wrap",
    "attendance-empty",
    student.attendance || [],
    [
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
    ],
    "No attendance has been recorded yet."
  );
  document.querySelector("#edit-phone").value = student.phone;
  document.querySelector("#edit-address").value = student.address;
  profileLoading.hidden = true;
  profileContent.hidden = false;
}

function renderRecordTable(containerId, emptyId, records, columns, emptyText) {
  const container = document.querySelector(`#${containerId}`);
  const emptyMessage = document.querySelector(`#${emptyId}`);
  container.replaceChildren();

  if (records.length === 0) {
    emptyMessage.textContent = emptyText;
    emptyMessage.hidden = false;
    container.hidden = true;
    return;
  }

  emptyMessage.hidden = true;
  const table = document.createElement("table");
  table.className = "records-table";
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
  container.hidden = false;
}

async function loadStudentProfile() {
  try {
    const response = await fetch("/api/students/me");
    if (response.status === 401) {
      window.location.assign("/students/login");
      return;
    }

    const result = await response.json();
    if (!response.ok) {
      profileLoading.hidden = true;
      profileError.hidden = false;
      profileError.textContent = result.message || "Unable to load your profile.";
      return;
    }

    displayStudentProfile(result.student);
  } catch {
    profileLoading.hidden = true;
    profileError.hidden = false;
    profileError.textContent = "Unable to connect to the server. Please try again.";
  }
}

if (profileContent) {
  loadStudentProfile();
}

if (contactForm) {
  contactForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    contactSaveButton.disabled = true;
    contactMessage.textContent = "";
    contactMessage.classList.remove("success");

    const formData = new FormData(contactForm);
    try {
      const response = await fetch("/api/students/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: formData.get("phone"),
          address: formData.get("address"),
        }),
      });
      const result = await response.json();

      if (response.status === 401) {
        window.location.assign("/students/login");
        return;
      }
      if (!response.ok) {
        contactMessage.textContent =
          result.message || "Unable to update your profile.";
        return;
      }

      displayStudentProfile(result.student);
      contactMessage.textContent = result.message;
      contactMessage.classList.add("success");
    } catch {
      contactMessage.textContent =
        "Unable to connect to the server. Please try again.";
    } finally {
      contactSaveButton.disabled = false;
    }
  });
}

if (studentLogoutButton) {
  studentLogoutButton.addEventListener("click", async () => {
    studentLogoutButton.disabled = true;
    try {
      const response = await fetch("/api/student-auth/logout", {
        method: "POST",
      });
      if (!response.ok) {
        profileError.hidden = false;
        profileError.textContent = "Unable to sign out. Please try again.";
        return;
      }

      window.location.assign("/students/login");
    } catch {
      profileError.hidden = false;
      profileError.textContent =
        "Unable to connect to the server. Please try again.";
    } finally {
      studentLogoutButton.disabled = false;
    }
  });
}
