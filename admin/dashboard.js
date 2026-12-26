"use strict";

(() => {
    const api = window.PortfolioGitHub;
    const config = window.PORTFOLIO_ADMIN_CONFIG;
    const ui = window.PortfolioAdminUI;
    const status = document.getElementById("saveStatus");
    const saveButton = document.getElementById("saveChanges");
    const dashboard = document.querySelector(".admin-shell");
    const pendingUploads = new Map();
    const pendingDeletions = new Set();
    const objectUrls = new Set();
    let data;
    let portfolioSha;
    let loadedJson;
    let currentUser;
    let isSaving = false;

    function report(message, kind = "") {
        status.textContent = message;
        status.className = `save-status ${kind}`.trim();
        if (kind === "success" || kind === "error") {
            ui.showToast(message, kind);
        }
    }

    function element(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function appendField(parent, labelText, name, value, options = {}) {
        const label = element("label", `field-label${options.full ? " full" : ""}`, labelText);
        let input;
        if (options.multiline) {
            input = document.createElement("textarea");
            input.rows = options.rows || 3;
        } else {
            input = document.createElement("input");
            input.type = options.type || "text";
        }
        input.name = name;
        input.value = value == null ? "" : value;
        if (options.required) input.required = true;
        if (options.maxlength) input.maxLength = options.maxlength;
        label.append(input);
        parent.append(label);
        return input;
    }

    function setProfileFields() {
        const values = {
            profileName: data.profile.name,
            profileDesignation: data.profile.designation,
            profileDescription: data.profile.description,
            profileEmail: data.profile.email,
            profileLocation: data.profile.location,
            profilePhone: data.profile.phone,
            profilePhoneDisplay: data.profile.phoneDisplay,
            profileImage: data.profile.profileImage,
            profileHeroImage: data.profile.heroImage,
            profileHeroImageAlt: data.profile.heroImageAlt
        };
        Object.entries(values).forEach(([id, value]) => {
            document.getElementById(id).value = value || "";
        });
        document.getElementById("aboutHeading").value = data.about.heading || "";
        document.getElementById("aboutLarge").value = data.about.large || "";
        document.getElementById("aboutBiography").value =
            data.about.biography || data.about.description || "";
        document.getElementById("socialGithub").value = data.social.github || "";
        document.getElementById("socialLinkedin").value = data.social.linkedin || "";
        document.getElementById("socialFacebook").value = data.social.facebook || "";
        document.getElementById("resumeUrl").value = data.resume.url || "";
        document.getElementById("resumeFile").value = data.resume.file || "";
        updatePreview("profileImage", data.profile.profileImage);
        updatePreview("profileHeroImage", data.profile.heroImage);
        updatePreview("resumeFile", data.resume.file);
    }

    function connectScalarFields() {
        const profileBindings = {
            profileName: "name",
            profileDesignation: "designation",
            profileDescription: "description",
            profileEmail: "email",
            profileLocation: "location",
            profilePhone: "phone",
            profilePhoneDisplay: "phoneDisplay",
            profileImage: "profileImage",
            profileHeroImage: "heroImage",
            profileHeroImageAlt: "heroImageAlt"
        };
        Object.entries(profileBindings).forEach(([id, key]) => {
            document.getElementById(id).addEventListener("input", event => {
                data.profile[key] = event.target.value.trim();
                if (key === "profileImage" || key === "heroImage") {
                    updatePreview(id, event.target.value);
                }
            });
        });
        const aboutBindings = {
            aboutHeading: "heading",
            aboutLarge: "large",
            aboutBiography: "biography"
        };
        Object.entries(aboutBindings).forEach(([id, key]) => {
            document.getElementById(id).addEventListener("input", event => {
                data.about[key] = event.target.value;
                if (key === "biography") data.about.description = event.target.value;
            });
        });
        [
            ["socialGithub", "github"],
            ["socialLinkedin", "linkedin"],
            ["socialFacebook", "facebook"],
            ["resumeUrl", "resumeUrl"]
        ].forEach(([id, key]) => {
            document.getElementById(id).addEventListener("input", event => {
                if (key === "resumeUrl") data.resume.url = event.target.value.trim();
                else data.social[key] = event.target.value.trim();
            });
        });
        document.getElementById("resumeFile").addEventListener("input", event => {
            data.resume.file = event.target.value.trim();
            updatePreview("resumeFile", event.target.value);
        });
    }

    function updatePreview(fieldId, path) {
        const preview = document.querySelector(`[data-preview="${fieldId}"]`);
        if (!preview) return;
        preview.replaceChildren();
        if (!path) return;
        const imagePath = safeAssetUrl(path);
        if (!imagePath || fieldId === "resumeFile") {
            preview.textContent = path;
            return;
        }
        const image = element("img");
        image.src = imagePath;
        image.alt = "Current image";
        preview.append(image);
    }

    function safeAssetUrl(path) {
        if (/^https:\/\//i.test(path)) return path;
        if (!path.startsWith("assets/") || path.includes("..")) return "";
        return new URL(`../${path}`, window.location.href).href;
    }

    function connectNavigation() {
        document.querySelectorAll(".section-link").forEach(button => {
            button.addEventListener("click", () => {
                document.querySelectorAll(".section-link").forEach(item =>
                    item.classList.toggle("active", item === button)
                );
                document.querySelectorAll(".panel-section").forEach(panel =>
                    panel.classList.toggle("active", panel.dataset.panel === button.dataset.section)
                );
                document.getElementById("sectionTitle").textContent = button.textContent;
                if (button.dataset.section === "images") loadImageList();
            });
        });
    }

    function collectionManager(containerId, collectionKey, fields, summary) {
        const container = document.getElementById(containerId);
        const list = element("div", "record-list");
        const toolbar = element("div", "collection-toolbar");
        const title = element("h3", "", "Entries");
        const addButton = element("button", "small-btn", "Add entry");
        addButton.type = "button";
        toolbar.append(title, addButton);
        const form = document.createElement("form");
        form.className = "entry-form";
        form.hidden = true;
        container.append(toolbar, list, form);

        let editIndex = -1;
        let editingBase = null;
        let uploadSnapshot = new Map();
        let deletionSnapshot = new Set();
        let objectUrlSnapshot = new Set();

        function drawList() {
            list.replaceChildren();
            const records = data[collectionKey];
            if (!records.length) {
                list.append(element("div", "empty-state", "Nothing added yet."));
                return;
            }
            records.forEach((record, index) => {
                const card = element("article", "record-card");
                const main = element("div", "record-main");
                if (record.image && safeAssetUrl(record.image)) {
                    const image = element("img", "record-image");
                    image.src = safeAssetUrl(record.image);
                    image.alt = "";
                    main.append(image);
                }
                const copy = element("div", "record-copy");
                const heading = summary(record);
                copy.append(element("strong", "", heading.primary));
                copy.append(element("span", "", heading.secondary || ""));
                main.append(copy);
                const actions = element("div", "record-actions");
                const edit = element("button", "small-btn", "Edit");
                edit.type = "button";
                edit.addEventListener("click", () => openForm(index));
                const remove = element("button", "danger-btn", "Delete");
                remove.type = "button";
                remove.addEventListener("click", async () => {
                    const confirmed = await ui.showConfirm(
                        "Delete this entry?",
                        "This removes the entry from your pending edits. Save changes to publish the deletion.",
                        { icon: "!", confirmLabel: "Delete entry", destructive: true }
                    );
                    if (!confirmed) return;
                    records.splice(index, 1);
                    drawList();
                    ui.showToast("Entry removed from your pending edits.", "info");
                });
                if (collectionKey === "slider") {
                    const moveUp = element("button", "small-btn", "↑");
                    moveUp.type = "button";
                    moveUp.disabled = index === 0;
                    moveUp.setAttribute("aria-label", "Move slide up");
                    moveUp.addEventListener("click", () => {
                        [records[index - 1], records[index]] = [records[index], records[index - 1]];
                        drawList();
                    });
                    const moveDown = element("button", "small-btn", "↓");
                    moveDown.type = "button";
                    moveDown.disabled = index === records.length - 1;
                    moveDown.setAttribute("aria-label", "Move slide down");
                    moveDown.addEventListener("click", () => {
                        [records[index], records[index + 1]] = [records[index + 1], records[index]];
                        drawList();
                    });
                    actions.append(moveUp, moveDown);
                }
                actions.append(edit, remove);
                card.append(main, actions);
                list.append(card);
            });
        }

        function openForm(index) {
            editIndex = index;
            editingBase = index >= 0 ? structuredClone(data[collectionKey][index]) : {};
            uploadSnapshot = new Map(pendingUploads);
            deletionSnapshot = new Set(pendingDeletions);
            objectUrlSnapshot = new Set(objectUrls);
            form.replaceChildren();
            form.hidden = false;
            fields.forEach(field => {
                const initial = editingBase[field.key];
                if (field.media) {
                    appendMediaField(form, field, initial || "");
                } else {
                    const input = appendField(
                        form,
                        field.label,
                        field.key,
                        field.isArray ? (initial || []).join(", ") : initial || "",
                        {
                            full: field.full,
                            multiline: field.multiline,
                            rows: field.rows,
                            type: field.type,
                            required: field.required,
                            maxlength: field.maxlength
                        }
                    );
                    if (field.placeholder) input.placeholder = field.placeholder;
                }
            });
            const actions = element("div", "entry-form-actions");
            const save = element("button", "primary-btn", index >= 0 ? "Update entry" : "Add entry");
            save.type = "submit";
            const cancel = element("button", "secondary-btn", "Cancel");
            cancel.type = "button";
            cancel.addEventListener("click", () => {
                pendingUploads.clear();
                uploadSnapshot.forEach((value, key) => pendingUploads.set(key, value));
                pendingDeletions.clear();
                deletionSnapshot.forEach(path => pendingDeletions.add(path));
                objectUrls.forEach(url => {
                    if (!objectUrlSnapshot.has(url)) URL.revokeObjectURL(url);
                });
                objectUrls.clear();
                objectUrlSnapshot.forEach(url => objectUrls.add(url));
                form.hidden = true;
                form.replaceChildren();
            });
            actions.append(save, cancel);
            form.append(actions);
            form.addEventListener("submit", saveEntry, { once: true });
        }

        function saveEntry(event) {
            event.preventDefault();
            if (!form.reportValidity()) return;
            const entry = { ...editingBase };
            fields.forEach(field => {
                const input = form.elements.namedItem(field.key);
                if (!input) return;
                if (field.media) {
                    entry[field.key] = input.value.trim();
                    return;
                }
                const value = input.value.trim();
                entry[field.key] = field.isArray
                    ? value.split(",").map(part => part.trim()).filter(Boolean)
                    : value;
            });
            if (editIndex >= 0) data[collectionKey][editIndex] = entry;
            else data[collectionKey].push(entry);
            form.hidden = true;
            form.replaceChildren();
            drawList();
        }

        addButton.addEventListener("click", () => openForm(-1));
        drawList();
    }

    function appendMediaField(parent, field, value) {
        const wrapper = element("label", "field-label full", field.label);
        const pathInput = document.createElement("input");
        pathInput.name = field.key;
        pathInput.value = value;
        pathInput.required = Boolean(field.required);
        pathInput.placeholder = `assets/${field.folder}/image.jpg`;
        const controls = element("span", "inline-controls");
        controls.append(pathInput);
        const clear = element("button", "small-btn", "Remove");
        clear.type = "button";
        clear.addEventListener("click", () => {
            clearMedia(pathInput, null).catch(error => report(error.message, "error"));
        });
        controls.append(clear);
        const chooser = element("span", "upload-chooser");
        const fileInput = document.createElement("input");
        fileInput.type = "file";
        fileInput.accept = ".jpg,.jpeg,.png,.webp,.gif";
        fileInput.dataset.folder = `assets/${field.folder}`;
        const hint = element("span", "upload-hint", "JPG, PNG, WebP or GIF · max 5 MB");
        chooser.append(fileInput, hint);
        const preview = element("span", "upload-preview");
        wrapper.append(controls, chooser, preview);
        parent.append(wrapper);
        pathInput.addEventListener("input", () => previewPath(preview, pathInput.value, false));
        fileInput.addEventListener("change", () => {
            if (fileInput.files[0]) {
                stageUpload(fileInput.files[0], pathInput, fileInput.dataset.folder, preview)
                    .catch(error => report(error.message, "error"));
            }
        });
        previewPath(preview, value, false);
    }

    function previewPath(container, path, isResume) {
        container.replaceChildren();
        if (!path) return;
        const href = safeAssetUrl(path);
        if (isResume || !href) {
            container.textContent = path;
            return;
        }
        const image = element("img");
        image.src = href;
        image.alt = "Selected image preview";
        container.append(image);
    }

    function referencedAssets() {
        const paths = new Set();
        function visit(value) {
            if (typeof value === "string" && value.startsWith("assets/")) paths.add(value);
            else if (Array.isArray(value)) value.forEach(visit);
            else if (value && typeof value === "object") Object.values(value).forEach(visit);
        }
        visit(data);
        return paths;
    }

    async function clearMedia(input, preview) {
        const path = input.value.trim();
        if (path.startsWith("assets/")) {
            const confirmed = await ui.showConfirm(
                "Remove this media file?",
                `Stage ${path} for deletion from the repository? The deletion will be published only after you save.`,
                { icon: "!", confirmLabel: "Remove file", destructive: true }
            );
            if (!confirmed) return;
            pendingUploads.delete(path);
            pendingDeletions.add(path);
        }
        input.value = "";
        input.dispatchEvent(new Event("input", { bubbles: true }));
        if (preview) preview.replaceChildren();
        ui.showToast("Media removal staged. Save changes to publish it.", "info");
    }

    function extensionOf(filename) {
        const match = filename.toLowerCase().match(/\.([a-z0-9]+)$/);
        return match ? match[1] : "";
    }

    async function stageUpload(file, pathInput, folder, preview) {
        const allowedImageExtensions = ["jpg", "jpeg", "png", "webp", "gif"];
        const extension = extensionOf(file.name);
        const isPdf = folder === "assets/resume";
        if (isPdf ? extension !== "pdf" : !allowedImageExtensions.includes(extension)) {
            report(isPdf ? "Choose a PDF file." : "Choose a JPG, PNG, WebP, or GIF image.", "error");
            return;
        }
        const maxBytes = isPdf ? config.documentMaxBytes : config.imageMaxBytes;
        if (file.size > maxBytes) {
            report(`This file exceeds the ${isPdf ? "10 MB PDF" : "5 MB image"} limit. Large files increase repository size and may exceed GitHub API limits.`, "error");
            return;
        }

        const currentPath = pathInput.value.trim();
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
        let path = currentPath.startsWith(`${folder}/`)
            ? currentPath
            : `${folder}/${safeName}`;
        if (
            !new RegExp(`^${folder.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/[A-Za-z0-9][A-Za-z0-9._-]*$`).test(path) ||
            path.includes("..")
        ) {
            report("Choose a simple file name in the expected repository folder.", "error");
            return;
        }
        let replacedPath = "";
        if (extensionOf(path) !== extension) {
            if (currentPath.startsWith(`${folder}/`)) {
                const nextPath = `${path.replace(/\.[^.]+$/, "")}.${extension}`;
                const confirmed = await ui.showConfirm(
                    "Use a new file name?",
                    `The selected file is .${extension}, but the current path uses a different file type. Use ${nextPath} instead?`,
                    { icon: "!", confirmLabel: "Use new name" }
                );
                if (!confirmed) return;
                replacedPath = currentPath;
                path = nextPath;
            } else {
                path = `${folder}/${safeName}`;
            }
        }
        const existingStage = pendingUploads.get(path);
        if (existingStage) {
            const confirmed = await ui.showConfirm(
                "Replace staged file?",
                `Replace ${path} that is already waiting to be saved?`,
                { icon: "!", confirmLabel: "Replace file" }
            );
            if (!confirmed) return;
        }
        let existing = existingStage ? { sha: existingStage.expectedSha } : null;
        if (!existingStage) {
            ui.showLoader("Checking the repository for an existing file...");
            let files;
            try {
                files = await api.listAssets();
            } finally {
                ui.hideLoader();
            }
            existing = files.find(item => item.path === path) || null;
        }
        if (existing) {
            const confirmed = await ui.showConfirm(
                "Replace an existing file?",
                `${path} already exists in the repository. Replacing it will be included in your next save.`,
                { icon: "!", confirmLabel: "Replace file" }
            );
            if (!confirmed) return;
        }

        if (replacedPath) {
            pendingDeletions.add(replacedPath);
            pendingUploads.delete(replacedPath);
        }
        pathInput.value = path;
        pathInput.dispatchEvent(new Event("input", { bubbles: true }));
        const objectUrl = URL.createObjectURL(file);
        objectUrls.add(objectUrl);
        preview.replaceChildren();
        if (!isPdf) {
            const image = element("img");
            image.src = objectUrl;
            image.alt = "Preview of selected image";
            preview.append(image);
        } else {
            preview.textContent = `${file.name} · selected for upload`;
        }
        pendingDeletions.delete(path);
        pendingUploads.set(path, {
            file,
            expectedSha: existing?.sha || null,
            encoding: "base64"
        });
        report(`${file.name} is staged. Preview it, then choose Save changes to upload.`, "");
    }

    function buildSkillsEditor() {
        const root = document.getElementById("skillsEditor");
        root.replaceChildren();
        const groups = [
            ["professional", "Professional strengths"],
            ["computer", "Computer skills"]
        ];
        groups.forEach(([key, title]) => {
            const section = element("section", "skill-category");
            section.append(element("h3", "", title));
            const list = element("div", "skill-chip-list");
            (data.skills[key] || []).forEach((skill, index) => {
                const chip = element("span", "skill-chip");
                chip.append(element("span", "", skill));
                const edit = element("button", "", "Edit");
                edit.type = "button";
                edit.addEventListener("click", () => editSkill(key, index, skill, chip));
                const remove = element("button", "", "×");
                remove.type = "button";
                remove.setAttribute("aria-label", `Delete ${skill}`);
                remove.addEventListener("click", async () => {
                    const confirmed = await ui.showConfirm(
                        "Delete this skill?",
                        `Remove “${skill}” from your pending edits?`,
                        { icon: "!", confirmLabel: "Delete skill", destructive: true }
                    );
                    if (!confirmed) return;
                    data.skills[key].splice(index, 1);
                    buildSkillsEditor();
                    ui.showToast("Skill removed from your pending edits.", "info");
                });
                chip.append(edit, remove);
                list.append(chip);
            });
            const addForm = element("form", "skill-add");
            const input = document.createElement("input");
            input.required = true;
            input.maxLength = 100;
            input.placeholder = "Add a skill";
            const add = element("button", "small-btn", "Add");
            add.type = "submit";
            addForm.append(input, add);
            addForm.addEventListener("submit", event => {
                event.preventDefault();
                if (!input.value.trim()) return;
                data.skills[key].push(input.value.trim());
                buildSkillsEditor();
            });
            section.append(list, addForm);
            root.append(section);
        });

        const languages = element("section", "skill-category");
        languages.append(element("h3", "", "Languages"));
        const languageList = element("div", "record-list");
        (data.skills.languages || []).forEach((language, index) => {
            const row = element("article", "record-card");
            const copy = element("div", "record-copy");
            copy.append(element("strong", "", language.name));
            copy.append(element("span", "", language.level));
            const actions = element("div", "record-actions");
            const edit = element("button", "small-btn", "Edit");
            edit.type = "button";
            edit.addEventListener("click", () => editLanguage(index, language, row));
            const remove = element("button", "danger-btn", "Delete");
            remove.type = "button";
            remove.addEventListener("click", async () => {
                const confirmed = await ui.showConfirm(
                    "Delete this language?",
                    `Remove ${language.name} from your pending edits?`,
                    { icon: "!", confirmLabel: "Delete language", destructive: true }
                );
                if (!confirmed) return;
                data.skills.languages.splice(index, 1);
                buildSkillsEditor();
                ui.showToast("Language removed from your pending edits.", "info");
            });
            actions.append(edit, remove);
            row.append(copy, actions);
            languageList.append(row);
        });
        const addLanguage = element("form", "skill-add");
        const name = document.createElement("input");
        name.placeholder = "Language";
        name.required = true;
        const level = document.createElement("input");
        level.placeholder = "Proficiency";
        level.required = true;
        const add = element("button", "small-btn", "Add");
        add.type = "submit";
        addLanguage.append(name, level, add);
        addLanguage.addEventListener("submit", event => {
            event.preventDefault();
            data.skills.languages.push({ name: name.value.trim(), level: level.value.trim() });
            buildSkillsEditor();
        });
        languages.append(languageList, addLanguage);
        root.append(languages);
    }

    function editSkill(key, index, value, chip) {
        chip.replaceChildren();
        const input = document.createElement("input");
        input.value = value;
        input.maxLength = 100;
        const save = element("button", "", "Save");
        save.type = "button";
        save.addEventListener("click", () => {
            const next = input.value.trim();
            if (!next) return;
            data.skills[key][index] = next;
            buildSkillsEditor();
        });
        const cancel = element("button", "", "Cancel");
        cancel.type = "button";
        cancel.addEventListener("click", buildSkillsEditor);
        chip.append(input, save, cancel);
        input.focus();
    }

    function editLanguage(index, value, row) {
        const form = element("form", "skill-add skill-edit-form");
        const name = document.createElement("input");
        name.value = value.name;
        name.placeholder = "Language";
        name.required = true;
        const level = document.createElement("input");
        level.value = value.level;
        level.placeholder = "Proficiency";
        level.required = true;
        const save = element("button", "small-btn", "Save");
        save.type = "submit";
        const cancel = element("button", "secondary-btn", "Cancel");
        cancel.type = "button";
        cancel.addEventListener("click", buildSkillsEditor);
        form.append(name, level, save, cancel);
        form.addEventListener("submit", event => {
            event.preventDefault();
            if (!form.reportValidity()) return;
            data.skills.languages[index] = {
                name: name.value.trim(),
                level: level.value.trim()
            };
            buildSkillsEditor();
        });
        row.replaceChildren(form);
    }

    function setupCollectionEditors() {
        collectionManager(
            "experienceManager",
            "experience",
            [
                { key: "company", label: "Company / organization", required: true },
                { key: "position", label: "Position", required: true },
                { key: "duration", label: "Duration" },
                { key: "type", label: "Category" },
                { key: "description", label: "Description", multiline: true, full: true, required: true },
                { key: "place", label: "Location / additional detail", full: true }
            ],
            item => ({ primary: item.position || "Experience", secondary: [item.company, item.duration].filter(Boolean).join(" · ") })
        );
        collectionManager(
            "projectsManager",
            "projects",
            [
                { key: "title", label: "Project title", required: true },
                { key: "technologies", label: "Technologies (comma-separated)", isArray: true },
                { key: "description", label: "Description", multiline: true, full: true, required: true },
                { key: "github", label: "GitHub URL", type: "url" },
                { key: "live", label: "Live demo URL", type: "url" },
                { key: "image", label: "Project image", media: true, folder: "projects" }
            ],
            item => ({ primary: item.title || "Project", secondary: (item.technologies || []).join(", ") })
        );
        collectionManager(
            "educationManager",
            "education",
            [
                { key: "degree", label: "Degree", required: true },
                { key: "institution", label: "Institution", required: true },
                { key: "year", label: "Duration", required: true },
                { key: "description", label: "Description", multiline: true, full: true },
                { key: "tag", label: "Qualification label" },
                { key: "cgpa", label: "CGPA" },
                { key: "percentage", label: "Percentage" },
                { key: "marks", label: "Marks" },
                { key: "research", label: "Research title", full: true },
                { key: "result", label: "Result details" }
            ],
            item => ({ primary: item.degree || "Education", secondary: [item.institution, item.year].filter(Boolean).join(" · ") })
        );
        collectionManager(
            "certificationsManager",
            "certifications",
            [
                { key: "title", label: "Certificate title", required: true },
                { key: "issuer", label: "Issuing organization", required: true },
                { key: "issueDate", label: "Issue date" },
                { key: "description", label: "Description", multiline: true, full: true },
                { key: "image", label: "Certificate image", media: true, folder: "certificates" },
                { key: "url", label: "Certificate URL", type: "url", full: true }
            ],
            item => ({ primary: item.title || "Certification", secondary: [item.issuer, item.issueDate].filter(Boolean).join(" · ") })
        );
        collectionManager(
            "sliderManager",
            "slider",
            [
                { key: "image", label: "Background image", media: true, folder: "slider", required: true },
                { key: "alt", label: "Image description", required: true, full: true, maxlength: 200 }
            ],
            item => ({ primary: item.alt || "Background slide", secondary: item.image || "" })
        );
    }

    function setupSocialProfiles() {
        const container = document.getElementById("otherSocials");
        function draw() {
            container.replaceChildren();
            data.social.other.forEach((profile, index) => {
                const form = element("form", "record-card");
                const name = document.createElement("input");
                name.value = profile.name || "";
                name.placeholder = "Network";
                name.required = true;
                const url = document.createElement("input");
                url.type = "url";
                url.value = profile.url || "";
                url.placeholder = "https://…";
                url.required = true;
                const save = element("button", "small-btn", "Update");
                save.type = "submit";
                const remove = element("button", "danger-btn", "Delete");
                remove.type = "button";
                remove.addEventListener("click", async () => {
                    const confirmed = await ui.showConfirm(
                        "Delete this social profile?",
                        `Remove ${profile.name || "this profile"} from your pending edits?`,
                        { icon: "!", confirmLabel: "Delete profile", destructive: true }
                    );
                    if (!confirmed) return;
                    data.social.other.splice(index, 1);
                    draw();
                    ui.showToast("Social profile removed from your pending edits.", "info");
                });
                form.append(name, url, save, remove);
                form.addEventListener("submit", event => {
                    event.preventDefault();
                    if (!form.reportValidity()) return;
                    profile.name = name.value.trim();
                    profile.url = url.value.trim();
                    draw();
                });
                container.append(form);
            });
            if (!data.social.other.length) {
                container.append(element("div", "empty-state", "No additional profiles."));
            }
        }
        document.getElementById("addSocial").addEventListener("click", () => {
            data.social.other.push({ name: "", url: "" });
            draw();
        });
        draw();
    }

    function setupTrainingManager() {
        const root = document.getElementById("trainingManager");
        function draw() {
            root.replaceChildren();
            data.training.forEach((course, index) => {
                const form = element("form", "record-card");
                const input = document.createElement("input");
                input.value = course;
                input.required = true;
                input.maxLength = 200;
                const save = element("button", "small-btn", "Update");
                save.type = "submit";
                const remove = element("button", "danger-btn", "Delete");
                remove.type = "button";
                remove.addEventListener("click", async () => {
                    const confirmed = await ui.showConfirm(
                        "Delete this course?",
                        `Remove “${course}” from your pending edits?`,
                        { icon: "!", confirmLabel: "Delete course", destructive: true }
                    );
                    if (!confirmed) return;
                    data.training.splice(index, 1);
                    draw();
                    ui.showToast("Course removed from your pending edits.", "info");
                });
                form.append(input, save, remove);
                form.addEventListener("submit", event => {
                    event.preventDefault();
                    if (!form.reportValidity()) return;
                    data.training[index] = input.value.trim();
                    draw();
                });
                root.append(form);
            });
            if (!data.training.length) root.append(element("div", "empty-state", "No courses or training entries."));
        }
        document.getElementById("addTraining").addEventListener("click", () => {
            data.training.push("");
            draw();
        });
        draw();
    }

    async function loadImageList() {
        const root = document.getElementById("repositoryImages");
        root.replaceChildren(element("div", "empty-state", "Loading repository images…"));
        ui.showLoader("Refreshing repository images...");
        try {
            const files = await api.listAssets();
            root.replaceChildren();
            const images = files.filter(file =>
                /\.(jpe?g|png|webp|gif)$/i.test(file.path)
            );
            if (!images.length) {
                root.append(element("div", "empty-state", "No uploaded images yet."));
                return;
            }
            const referenced = referencedAssets();
            images.forEach(file => {
                const row = element("article", "record-card");
                const main = element("div", "record-main");
                const image = element("img", "record-image");
                image.src = safeAssetUrl(file.path);
                image.alt = "";
                main.append(image, element("div", "record-copy", file.path));
                const remove = element("button", "danger-btn", "Delete file");
                remove.type = "button";
                remove.disabled = referenced.has(file.path);
                remove.title = remove.disabled
                    ? "Remove this image from its portfolio record before deleting it."
                    : "Delete this unreferenced image";
                remove.addEventListener("click", () => {
                    if (referencedAssets().has(file.path)) {
                        report("This image is still used by portfolio content. Remove its reference first.", "error");
                        return;
                    }
                    ui.showConfirm(
                        "Delete this image?",
                        `Stage ${file.path} for deletion from the repository?`,
                        { icon: "!", confirmLabel: "Delete image", destructive: true }
                    ).then(confirmed => {
                        if (!confirmed) return;
                        pendingDeletions.add(file.path);
                        root.removeChild(row);
                        report("Image deletion staged. Save changes to commit it.", "");
                    });
                });
                row.append(main, remove);
                root.append(row);
            });
        } catch (error) {
            root.replaceChildren(element("div", "empty-state", error.message));
            ui.showToast(error.message, "error");
        } finally {
            ui.hideLoader();
        }
    }

    function setupMediaControls() {
        document.querySelectorAll(".clear-file").forEach(button => {
            button.addEventListener("click", () => {
                const input = document.getElementById(button.dataset.input);
                clearMedia(input, document.querySelector(`[data-preview="${button.dataset.input}"]`))
                    .catch(error => report(error.message, "error"));
            });
        });
        document.querySelectorAll("[data-upload-field]").forEach(input => {
            input.addEventListener("change", () => {
                const file = input.files[0];
                if (!file) return;
                stageUpload(
                    file,
                    document.getElementById(input.dataset.uploadField),
                    input.dataset.folder,
                    document.querySelector(`[data-preview="${input.dataset.uploadField}"]`)
                ).catch(error => report(error.message, "error"));
            });
        });
    }

    function validateData() {
        const required = [
            ["Name", data.profile.name],
            ["Designation", data.profile.designation],
            ["Introduction", data.profile.description],
            ["Email", data.profile.email],
            ["Location", data.profile.location]
        ];
        const missing = required.find(([, value]) => !String(value || "").trim());
        if (missing) throw new Error(`${missing[0]} is required.`);
        if (!String(data.about.heading || "").trim() || !String(data.about.large || "").trim()) {
            throw new Error("The About heading and introduction are required.");
        }
        const email = document.getElementById("profileEmail");
        if (!email.checkValidity()) throw new Error("Enter a valid email address.");

        if (data.training.some(course => !String(course || "").trim())) {
            throw new Error("Complete or delete each empty training entry.");
        }
        if (data.social.other.some(item =>
            !String(item.name || "").trim() || !String(item.url || "").trim()
        )) {
            throw new Error("Complete or delete each additional social profile.");
        }
        const mediaPaths = [
            data.profile.profileImage,
            data.profile.heroImage,
            ...data.projects.map(item => item.image),
            ...data.certifications.map(item => item.image),
            ...data.slider.map(item => item.image),
            data.resume.file
        ].filter(value => value && !/^https:\/\//i.test(value));
        mediaPaths.forEach(path => {
            if (
                !/^assets\/(profile|projects|certificates|slider|resume)\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(path) ||
                path.includes("..")
            ) {
                throw new Error(`Invalid repository asset path: ${path}`);
            }
        });
        const imagePaths = [
            ["Profile image", data.profile.profileImage],
            ["Hero card image", data.profile.heroImage],
            ...data.projects.map(item => ["Project image", item.image]),
            ...data.certifications.map(item => ["Certificate image", item.image]),
            ...data.slider.map(item => ["Hero background image", item.image])
        ];
        imagePaths.forEach(([label, path]) => {
            if (path && !/^https:\/\//i.test(path) && !/\.(jpe?g|png|webp|gif)$/i.test(path)) {
                throw new Error(`${label} must be a JPG, PNG, WebP, or GIF image.`);
            }
        });
        if (data.resume.file && !/\.pdf$/i.test(data.resume.file)) {
            throw new Error("The repository resume file must be a PDF.");
        }
        const incompleteSlide = data.slider.find(item =>
            !String(item.image || "").trim() || !String(item.alt || "").trim()
        );
        if (incompleteSlide) {
            throw new Error("Every hero background slide needs an image and an image description.");
        }
        if (data.profile.heroImage && !String(data.profile.heroImageAlt || "").trim()) {
            throw new Error("Add an image description for the hero card picture.");
        }
        [data.social.github, data.social.linkedin, data.social.facebook,
            ...data.social.other.map(item => item.url),
            data.resume.url].filter(Boolean).forEach(value => {
            const url = new URL(value);
            if (url.protocol !== "https:") {
                throw new Error("Social, resume, and project links must use HTTPS.");
            }
        });
        data.projects.forEach(project => {
            [project.github, project.live].filter(Boolean).forEach(value => {
                const url = new URL(value);
                if (url.protocol !== "https:") throw new Error("Project links must use HTTPS.");
            });
        });
        data.certifications.forEach(certificate => {
            if (certificate.url) {
                const url = new URL(certificate.url);
                if (url.protocol !== "https:") throw new Error("Certificate links must use HTTPS.");
            }
        });
        const used = referencedAssets();
        const orphaned = [...pendingDeletions].filter(path => used.has(path));
        if (orphaned.length) {
            throw new Error(`Remove all portfolio references before deleting ${orphaned[0]}.`);
        }
    }

    async function fileToBase64(file) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        let binary = "";
        for (let offset = 0; offset < bytes.length; offset += 0x8000) {
            binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
        }
        return btoa(binary);
    }

    async function saveChanges() {
        if (isSaving || saveButton.disabled) return;
        isSaving = true;
        saveButton.disabled = true;
        try {
            validateData();
            const portfolioContent = JSON.stringify(data, null, 2);
            if (portfolioContent === loadedJson && pendingUploads.size === 0 && pendingDeletions.size === 0) {
                report("There are no changes to save.", "success");
                return;
            }
            dashboard.classList.add("saving");
            ui.showLoader("Fetching portfolio data...");
            report("Checking for the latest portfolio version…");

            const latest = await api.getLatestPortfolio();
            if (latest.portfolio.sha !== portfolioSha) {
                status.textContent = "GitHub has a newer portfolio version.";
                status.className = "save-status error";
                if (await ui.showConflict(
                    "Another update changed portfolio.json after this dashboard was opened."
                )) {
                    ui.showLoader("Fetching the latest portfolio data...");
                    window.location.reload();
                }
                return;
            }

            const updates = [];
            let imageIndex = 0;
            for (const [path, staged] of pendingUploads) {
                imageIndex += 1;
                const mediaType = path.toLowerCase().endsWith(".pdf")
                    ? "resume PDF"
                    : "image";
                ui.updateLoader(`Preparing ${mediaType} ${imageIndex} of ${pendingUploads.size}...`);
                updates.push({
                    path,
                    content: await fileToBase64(staged.file),
                    encoding: staged.encoding,
                    expectedSha: staged.expectedSha
                });
            }
            const firstUpload = pendingUploads.keys().next().value;
            ui.updateLoader(firstUpload
                ? firstUpload.toLowerCase().endsWith(".pdf")
                    ? "Uploading your resume PDF..."
                    : "Uploading image..."
                : "Saving your changes..."
            );
            const commit = await api.commitFiles({
                commitMessage: "Update portfolio content",
                portfolioContent,
                updates,
                deletions: [...pendingDeletions],
                portfolioSha: latest.portfolio.sha,
                onProgress: message => ui.updateLoader(message)
            });
            const savedPortfolio = await api.getFile(config.portfolioPath, commit.sha);
            portfolioSha = savedPortfolio.sha;
            loadedJson = portfolioContent;
            pendingUploads.clear();
            pendingDeletions.clear();
            objectUrls.forEach(url => URL.revokeObjectURL(url));
            objectUrls.clear();
            report(`Saved in commit ${commit.sha.slice(0, 7)}. GitHub Pages will publish the update shortly.`, "success");
            renderOverview();
            buildSkillsEditor();
            setProfileFields();
        } catch (error) {
            if (!sessionStorage.getItem(window.PORTFOLIO_ADMIN_SESSION_KEY)) {
                window.location.replace("index.html");
                return;
            }
            if (error.code === "CONFLICT") {
                status.textContent = error.message;
                status.className = "save-status error";
                if (await ui.showConflict(error.message)) {
                    ui.showLoader("Fetching the latest portfolio data...");
                    window.location.reload();
                }
            } else {
                report(error.message, "error");
            }
        } finally {
            dashboard.classList.remove("saving");
            ui.hideLoader();
            isSaving = false;
            saveButton.disabled = !data;
        }
    }

    function renderOverview() {
        const root = document.getElementById("overviewGrid");
        root.replaceChildren();
        [
            ["Experience", data.experience.length],
            ["Projects", data.projects.length],
            ["Education", data.education.length],
            ["Certifications", data.certifications.length]
        ].forEach(([label, value]) => {
            const card = element("div", "overview-card");
            card.append(element("span", "", label), element("strong", "", String(value)));
            root.append(card);
        });
    }

    async function initialize() {
        ui.showLoader("Loading your dashboard...");
        document.getElementById("logoutButton").addEventListener("click", async event => {
            const button = event.currentTarget;
            button.disabled = true;
            const confirmed = await ui.showConfirm(
                "Log out of portfolio admin?",
                "Your token will be removed from this browser tab and unsaved edits will be lost.",
                { icon: "↗", confirmLabel: "Log out", destructive: true }
            );
            button.disabled = false;
            if (!confirmed) return;
            ui.showLoader("Signing out...");
            api.clearToken();
            objectUrls.forEach(URL.revokeObjectURL);
            window.location.replace("index.html");
        });
        window.addEventListener("github-session-expired", () => {
            api.clearToken();
            window.location.replace("index.html");
        });
        connectNavigation();

        try {
            ui.updateLoader("Fetching portfolio data...");
            const session = await api.validateSession();
            currentUser = session.user;
            document.getElementById("githubUser").textContent = `Signed in as ${currentUser.login}`;
            const parsed = JSON.parse(session.portfolio.text);
            if (!parsed.profile || typeof parsed.profile !== "object" ||
                !parsed.about || typeof parsed.about !== "object") {
                throw new Error("portfolio.json is missing its profile or About section.");
            }
            data = {
                ...parsed,
                profile: { ...parsed.profile },
                about: { ...parsed.about },
                skills: {
                    professional: Array.isArray(parsed.skills?.professional) ? parsed.skills.professional : [],
                    computer: Array.isArray(parsed.skills?.computer) ? parsed.skills.computer : [],
                    languages: Array.isArray(parsed.skills?.languages) ? parsed.skills.languages : []
                },
                experience: Array.isArray(parsed.experience) ? parsed.experience : [],
                slider: Array.isArray(parsed.slider) ? parsed.slider : [],
                education: Array.isArray(parsed.education) ? parsed.education : [],
                projects: Array.isArray(parsed.projects) ? parsed.projects : [],
                certifications: Array.isArray(parsed.certifications) ? parsed.certifications : [],
                training: Array.isArray(parsed.training) ? parsed.training : [],
                social: {
                    github: parsed.social?.github || "",
                    linkedin: parsed.social?.linkedin || "",
                    facebook: parsed.social?.facebook || "",
                    other: Array.isArray(parsed.social?.other) ? parsed.social.other : []
                },
                resume: { url: "", file: "", ...parsed.resume }
            };
            portfolioSha = session.portfolio.sha;
            loadedJson = JSON.stringify(data, null, 2);
            setProfileFields();
            connectScalarFields();
            buildSkillsEditor();
            setupCollectionEditors();
            setupSocialProfiles();
            setupTrainingManager();
            setupMediaControls();
            renderOverview();
            saveButton.disabled = false;
            report("Portfolio content loaded. No changes have been published yet.");
        } catch (error) {
            api.clearToken();
            report(error.message, "error");
            saveButton.disabled = true;
            if (!sessionStorage.getItem(window.PORTFOLIO_ADMIN_SESSION_KEY)) {
                window.setTimeout(() => window.location.replace("index.html"), 1600);
            }
        } finally {
            ui.hideLoader();
        }
    }

    saveButton.addEventListener("click", saveChanges);
    initialize();
})();
