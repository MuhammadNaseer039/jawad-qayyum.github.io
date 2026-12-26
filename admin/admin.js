"use strict";

const loginForm = document.getElementById("loginForm");
const loginButton = document.getElementById("loginButton");
const loginStatus = document.getElementById("loginStatus");
const tokenInput = document.getElementById("githubToken");
const existingToken = sessionStorage.getItem(window.PORTFOLIO_ADMIN_SESSION_KEY);

if (existingToken) {
    window.location.replace("dashboard.html");
}

loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!loginForm.reportValidity()) return;

    loginButton.disabled = true;
    loginStatus.textContent = "Verifying GitHub account and repository permissions…";
    try {
        await window.PortfolioGitHub.authenticate(
            tokenInput.value
        );
        tokenInput.value = "";
        window.location.assign("dashboard.html");
    } catch (error) {
        loginStatus.textContent = error.message;
        tokenInput.value = "";
    } finally {
        loginButton.disabled = false;
    }
});
