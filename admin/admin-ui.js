"use strict";

(() => {
    const toastIcons = {
        success: "✓",
        error: "×",
        warning: "!",
        info: "i"
    };
    let toastId = 0;

    function make(tag, className, text) {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (text !== undefined) element.textContent = text;
        return element;
    }

    function ensureToastRegion() {
        let region = document.getElementById("adminToastRegion");
        if (!region) {
            region = make("div", "admin-toast-region");
            region.id = "adminToastRegion";
            region.setAttribute("aria-live", "polite");
            region.setAttribute("aria-relevant", "additions");
            document.body.append(region);
        }
        return region;
    }

    function showToast(message, type = "info") {
        const kind = Object.prototype.hasOwnProperty.call(toastIcons, type) ? type : "info";
        const toast = make("div", `admin-toast ${kind}`);
        toast.setAttribute("role", kind === "error" ? "alert" : "status");
        const icon = make("span", "admin-toast-icon", toastIcons[kind]);
        icon.setAttribute("aria-hidden", "true");
        const copy = make("p", "", message);
        const close = make("button", "admin-toast-close", "×");
        close.type = "button";
        close.setAttribute("aria-label", "Close notification");
        let timer;
        const dismiss = () => {
            window.clearTimeout(timer);
            toast.classList.remove("is-visible");
            window.setTimeout(() => toast.remove(), 220);
        };
        close.addEventListener("click", dismiss);
        toast.append(icon, copy, close);
        ensureToastRegion().append(toast);
        window.requestAnimationFrame(() => toast.classList.add("is-visible"));
        timer = window.setTimeout(dismiss, 6000);
        return toast;
    }

    function ensureLoader() {
        let overlay = document.getElementById("adminLoader");
        if (!overlay) {
            overlay = make("div", "admin-loader-overlay");
            overlay.id = "adminLoader";
            overlay.setAttribute("role", "status");
            overlay.setAttribute("aria-live", "polite");
            overlay.setAttribute("aria-hidden", "true");
            const content = make("div", "admin-loader-card");
            const spinner = make("span", "admin-loader-spinner");
            spinner.setAttribute("aria-hidden", "true");
            const message = make("p", "admin-loader-message", "Loading your dashboard...");
            message.id = "adminLoaderMessage";
            content.append(spinner, message);
            overlay.append(content);
            document.body.append(overlay);
        }
        return overlay;
    }

    function showLoader(message = "Loading your dashboard...") {
        const overlay = ensureLoader();
        const label = document.getElementById("adminLoaderMessage");
        if (label) label.textContent = message;
        overlay.classList.add("is-visible");
        overlay.setAttribute("aria-hidden", "false");
    }

    function updateLoader(message) {
        const label = document.getElementById("adminLoaderMessage");
        if (label) label.textContent = message;
    }

    function hideLoader() {
        const overlay = document.getElementById("adminLoader");
        if (!overlay) return;
        overlay.classList.remove("is-visible");
        overlay.setAttribute("aria-hidden", "true");
    }

    function openDialog({
        title,
        message,
        icon = "?",
        confirmLabel = "Confirm",
        cancelLabel = "Cancel",
        destructive = false,
        conflict = false
    }) {
        return new Promise(resolve => {
            const previousFocus = document.activeElement;
            const backdrop = make("div", "admin-dialog-backdrop");
            const dialog = make("section", `admin-dialog${conflict ? " conflict-dialog" : ""}`);
            dialog.setAttribute("role", "alertdialog");
            dialog.setAttribute("aria-modal", "true");
            dialog.setAttribute("aria-labelledby", "adminDialogTitle");
            dialog.setAttribute("aria-describedby", "adminDialogMessage");

            const iconNode = make("span", "admin-dialog-icon", icon);
            iconNode.setAttribute("aria-hidden", "true");
            const titleNode = make("h2", "", title);
            titleNode.id = "adminDialogTitle";
            const messageNode = make("p", "", message);
            messageNode.id = "adminDialogMessage";
            const actions = make("div", "admin-dialog-actions");
            const cancel = make("button", "secondary-btn", cancelLabel);
            cancel.type = "button";
            const confirm = make(
                "button",
                destructive ? "danger-btn" : "primary-btn",
                confirmLabel
            );
            confirm.type = "button";
            actions.append(cancel, confirm);
            dialog.append(iconNode, titleNode, messageNode, actions);
            backdrop.append(dialog);
            document.body.append(backdrop);
            document.body.classList.add("admin-dialog-open");

            let settled = false;
            const finish = answer => {
                if (settled) return;
                settled = true;
                document.removeEventListener("keydown", onKeyDown);
                backdrop.classList.remove("is-visible");
                document.body.classList.remove("admin-dialog-open");
                window.setTimeout(() => backdrop.remove(), 200);
                if (previousFocus && typeof previousFocus.focus === "function") {
                    previousFocus.focus();
                }
                resolve(answer);
            };
            const onKeyDown = event => {
                if (event.key === "Escape") {
                    event.preventDefault();
                    finish(false);
                } else if (event.key === "Tab") {
                    event.preventDefault();
                    if (event.shiftKey) cancel.focus();
                    else confirm.focus();
                }
            };

            cancel.addEventListener("click", () => finish(false));
            confirm.addEventListener("click", () => finish(true));
            backdrop.addEventListener("click", event => {
                if (event.target === backdrop) finish(false);
            });
            document.addEventListener("keydown", onKeyDown);
            window.requestAnimationFrame(() => {
                backdrop.classList.add("is-visible");
                cancel.focus();
            });
        });
    }

    async function showConfirm(title, message, options = {}) {
        const confirmed = await openDialog({ title, message, ...options });
        if (confirmed && typeof options.onConfirm === "function") {
            return options.onConfirm();
        }
        return confirmed;
    }

    function showConflict(message) {
        return openDialog({
            title: "Newer changes found",
            message: `${message} Reloading will discard unsaved dashboard edits and staged files. Choose Cancel to keep this editing session.`,
            icon: "↻",
            confirmLabel: "Reload Latest",
            cancelLabel: "Cancel",
            conflict: true
        });
    }

    window.PortfolioAdminUI = Object.freeze({
        showToast,
        showConfirm,
        showConflict,
        showLoader,
        updateLoader,
        hideLoader
    });
    window.showToast = showToast;
    window.showConfirm = showConfirm;
    window.showLoader = showLoader;
    window.hideLoader = hideLoader;
})();
