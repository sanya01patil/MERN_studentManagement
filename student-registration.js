const registrationForm = document.querySelector("#student-registration-form");
const registrationMessage = document.querySelector("#registration-message");
const registerButton = document.querySelector("#register-button");
const passwordInput = document.querySelector("#password");
const passwordConfirmationInput = document.querySelector("#confirm-password");
const successPanel = document.querySelector("#registration-success");
const successMessage = document.querySelector("#success-message");
const generatedStudentId = document.querySelector("#generated-student-id");
const registerAnotherButton = document.querySelector("#register-another-button");

registrationForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  registerButton.disabled = true;
  registrationMessage.textContent = "";

  if (passwordInput.value !== passwordConfirmationInput.value) {
    registrationMessage.textContent = "The passwords do not match.";
    registerButton.disabled = false;
    passwordConfirmationInput.focus();
    return;
  }

  const formData = new FormData(registrationForm);
  formData.delete("passwordConfirm");
  const student = Object.fromEntries(formData.entries());

  try {
    const response = await fetch("/api/students", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(student),
    });
    const result = await response.json();

    if (!response.ok) {
      registrationMessage.textContent =
        result.message || "Unable to create the student record.";
      return;
    }

    successMessage.textContent = `${result.student.fullName}, your student record has been saved.`;
    generatedStudentId.textContent = result.student.studentId;
    passwordInput.value = "";
    passwordConfirmationInput.value = "";
    registrationForm.hidden = true;
    successPanel.hidden = false;
  } catch {
    registrationMessage.textContent =
      "Unable to connect to the server. Please try again.";
  } finally {
    registerButton.disabled = false;
  }
});

registerAnotherButton.addEventListener("click", () => {
  successPanel.hidden = true;
  registrationForm.hidden = false;
  registrationForm.reset();
  document.querySelector("#full-name").focus();
});