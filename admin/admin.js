"use strict";

const loginForm = document.getElementById("loginForm");
const loginButton = document.getElementById("loginButton");
const loginStatus = document.getElementById("loginStatus");
const tokenInput = document.getElementById("githubToken");
const adminUI = window.PortfolioAdminUI;
const existingToken = sessionStorage.getItem(window.PORTFOLIO_ADMIN_SESSION_KEY);

if (existingToken) {
    window.location.replace("dashboard.html");
}

loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!loginForm.reportValidity()) return;

    loginButton.disabled = true;
    loginStatus.textContent = "Verifying GitHub account and repository permissions…";
    adminUI.showLoader("Verifying your GitHub access...");
    try {
        await window.PortfolioGitHub.authenticate(
            tokenInput.value
        );
        tokenInput.value = "";
        window.location.assign("dashboard.html");
    } catch (error) {
        loginStatus.textContent = error.message;
        tokenInput.value = "";
        adminUI.showToast(error.message, "error");
    } finally {
        adminUI.hideLoader();
        loginButton.disabled = false;
    }
});
