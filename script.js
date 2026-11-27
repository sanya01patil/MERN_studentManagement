const form = document.querySelector("#login-form");
const formMessage = document.querySelector("#form-message");
const submitButton = document.querySelector("#submit-button");
const signedInPanel = document.querySelector("#signed-in-panel");
const signedInUsername = document.querySelector("#signed-in-username");
const logoutButton = document.querySelector("#logout-button");

function showMessage(message, isSuccess) {
  formMessage.textContent = message;
  formMessage.classList.toggle("success", isSuccess);
}

function showSignedIn(username) {
  form.hidden = true;
  signedInPanel.hidden = false;
  signedInUsername.textContent = username;
  showMessage("", false);
}

async function checkSession() {
  try {
    const response = await fetch("/api/auth/session");
    if (response.ok) {
      const session = await response.json();
      showSignedIn(session.username);
    }
  } catch {
    showMessage("Unable to connect to the server. Please try again.", false);
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  submitButton.disabled = true;
  showMessage("", false);

  const formData = new FormData(form);
  try {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: formData.get("username"),
        password: formData.get("password"),
      }),
    });
    const result = await response.json();

    if (!response.ok) {
      showMessage(result.message || "Unable to sign in.", false);
      return;
    }

    showMessage(result.message, true);
    showSignedIn(formData.get("username"));
  } catch {
    showMessage("Unable to connect to the server. Please try again.", false);
  } finally {
    submitButton.disabled = false;
  }
});

logoutButton.addEventListener("click", async () => {
  logoutButton.disabled = true;
  try {
    const response = await fetch("/api/auth/logout", { method: "POST" });
    if (!response.ok) {
      showMessage("Unable to sign out. Please try again.", false);
      return;
    }

    signedInPanel.hidden = true;
    form.hidden = false;
    form.reset();
    showMessage("You have been signed out.", true);
  } catch {
    showMessage("Unable to connect to the server. Please try again.", false);
  } finally {
    logoutButton.disabled = false;
  }
});

checkSession();