"use strict";

(() => {
    const config = window.PORTFOLIO_ADMIN_CONFIG;
    const sessionKey = window.PORTFOLIO_ADMIN_SESSION_KEY;
    const apiRoot = "https://api.github.com";
    const repoRoot = `/repos/${config.owner}/${config.repository}`;

    class GitHubApiError extends Error {
        constructor(message, status) {
            super(message);
            this.name = "GitHubApiError";
            this.status = status;
        }
    }

    function clearToken() {
        sessionStorage.removeItem(sessionKey);
    }

    function getToken() {
        const token = sessionStorage.getItem(sessionKey);
        if (!token) throw new Error("Your admin session has expired. Please sign in again.");
        return token;
    }

    async function request(path, options = {}) {
        const headers = new Headers(options.headers || {});
        headers.set("Accept", "application/vnd.github+json");
        headers.set("X-GitHub-Api-Version", "2022-11-28");
        headers.set("Authorization", `Bearer ${getToken()}`);
        if (options.body) headers.set("Content-Type", "application/json");

        const response = await fetch(`${apiRoot}${path}`, { ...options, headers });
        const raw = await response.text();
        let payload = null;
        if (raw) {
            try {
                payload = JSON.parse(raw);
            } catch {
                payload = { message: raw };
            }
        }

        if (!response.ok) {
            if (response.status === 401) {
                clearToken();
                window.dispatchEvent(new Event("github-session-expired"));
            }
            if (response.status === 403 && response.headers.has("X-RateLimit-Reset")) {
                const resetAt = new Date(Number(response.headers.get("X-RateLimit-Reset")) * 1000);
                throw new GitHubApiError(
                    `GitHub API rate limit reached. Try again after ${resetAt.toLocaleTimeString()}.`,
                    response.status
                );
            }
            if (response.status === 409 || response.status === 422) {
                throw new GitHubApiError(
                    `GitHub rejected this update (HTTP ${response.status}). The branch or file may have changed; reload and retry. ${payload?.message || ""}`,
                    response.status
                );
            }
            throw new GitHubApiError(
                payload?.message || `GitHub API request failed (HTTP ${response.status}).`,
                response.status
            );
        }

        return payload;
    }

    function decodeBase64(value) {
        const binary = atob(value.replace(/\s/g, ""));
        const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
        return new TextDecoder().decode(bytes);
    }

    async function getUser() {
        return request("/user");
    }

    async function getRepository() {
        return request(repoRoot);
    }

    async function getRef() {
        return request(`${repoRoot}/git/ref/heads/${encodeURIComponent(config.branch)}`);
    }

    async function getFile(path, ref = config.branch) {
        const encodedPath = path.split("/").map(encodeURIComponent).join("/");
        const query = ref ? `?ref=${encodeURIComponent(ref)}` : "";
        const result = await request(`${repoRoot}/contents/${encodedPath}${query}`);
        if (Array.isArray(result) || result.type !== "file") {
            throw new Error(`${path} is not a file in the configured repository.`);
        }
        return {
            sha: result.sha,
            text: typeof result.content === "string" ? decodeBase64(result.content) : "",
            size: result.size,
            path: result.path
        };
    }

    async function authenticate(token) {
        sessionStorage.setItem(sessionKey, token.trim());
        try {
            const user = await getUser();
            if (user.login.toLowerCase() !== config.authorizedUsername.toLowerCase()) {
                throw new Error("This GitHub account is not authorized to manage this portfolio.");
            }

            const repository = await getRepository();
            if (!repository.permissions || repository.permissions.push !== true) {
                throw new Error("The configured GitHub account does not have push access to this repository.");
            }

            await getRef();
            const portfolio = await getFile(config.portfolioPath);
            return { user, repository, portfolio };
        } catch (error) {
            clearToken();
            throw error;
        }
    }

    async function validateSession() {
        const token = getToken();
        return authenticate(token);
    }

    async function createBlob(content, encoding) {
        return request(`${repoRoot}/git/blobs`, {
            method: "POST",
            body: JSON.stringify({ content, encoding })
        });
    }

    async function getAssetIndex(ref) {
        const commitSha = ref || (await getRef()).object.sha;
        const commit = await request(`${repoRoot}/git/commits/${commitSha}`);
        const tree = await request(`${repoRoot}/git/trees/${commit.tree.sha}?recursive=1`);
        if (tree.truncated) {
            throw new Error("The repository tree is too large to list completely.");
        }
        return new Map(tree.tree.filter(item =>
            item.type === "blob" && item.path.startsWith("assets/")
        ).map(item => [item.path, item.sha]));
    }

    async function listAssets() {
        const index = await getAssetIndex();
        return [...index].map(([path, sha]) => ({ path, sha, type: "blob" }));
    }

    async function commitFiles({
        commitMessage,
        portfolioContent,
        updates,
        deletions,
        portfolioSha
    }) {
        const ref = await getRef();
        const parentSha = ref.object.sha;
        const latestPortfolio = await getFile(config.portfolioPath, parentSha);
        if (latestPortfolio.sha !== portfolioSha) {
            throw new GitHubApiError(
                "portfolio.json changed on GitHub since you opened the dashboard. Reload before saving to avoid overwriting someone else's changes.",
                409
            );
        }

        const parent = await request(`${repoRoot}/git/commits/${parentSha}`);
        const assetIndex = await getAssetIndex(parentSha);
        const tree = [];

        for (const update of updates) {
            const existingSha = assetIndex.get(update.path);
            if (update.expectedSha && existingSha !== update.expectedSha) {
                throw new GitHubApiError(
                    `${update.path} changed on GitHub after you confirmed its replacement. Reload and try again.`,
                    409
                );
            }
            if (!update.expectedSha && existingSha) {
                throw new GitHubApiError(
                    `${update.path} already exists on GitHub. Reload and choose a new name or explicitly confirm replacement.`,
                    409
                );
            }
            const blob = await createBlob(update.content, update.encoding);
            tree.push({
                path: update.path,
                mode: "100644",
                type: "blob",
                sha: blob.sha
            });
        }

        for (const path of deletions) {
            if (assetIndex.has(path)) {
                tree.push({
                    path,
                    mode: "100644",
                    type: "blob",
                    sha: null
                });
            }
        }

        const portfolioBlob = await createBlob(
            JSON.stringify(JSON.parse(portfolioContent), null, 2) + "\n",
            "utf-8"
        );
        tree.push({
            path: config.portfolioPath,
            mode: "100644",
            type: "blob",
            sha: portfolioBlob.sha
        });

        const nextTree = await request(`${repoRoot}/git/trees`, {
            method: "POST",
            body: JSON.stringify({ base_tree: parent.tree.sha, tree })
        });
        const commit = await request(`${repoRoot}/git/commits`, {
            method: "POST",
            body: JSON.stringify({
                message: commitMessage,
                tree: nextTree.sha,
                parents: [parentSha]
            })
        });
        await request(`${repoRoot}/git/refs/heads/${encodeURIComponent(config.branch)}`, {
            method: "PATCH",
            body: JSON.stringify({ sha: commit.sha, force: false })
        });
        return commit;
    }

    window.PortfolioGitHub = Object.freeze({
        authenticate,
        validateSession,
        clearToken,
        getToken,
        getUser,
        getRepository,
        getRef,
        getFile,
        listAssets,
        commitFiles,
        GitHubApiError
    });
})();
