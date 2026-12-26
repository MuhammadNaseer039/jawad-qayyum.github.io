(() => {
    "use strict";

    const scriptUrl = document.currentScript.src;
    const siteRoot = new URL("./", scriptUrl);
    let contactEmail = "jawadquayyum260@gmail.com";
    let revealObserver = null;

    const menuButton = document.querySelector(".menu-toggle");
    const navLinks = document.querySelector(".nav-links");

    if (menuButton && navLinks) {
        const closeMenu = () => {
            navLinks.classList.remove("open");
            menuButton.setAttribute("aria-expanded", "false");
            menuButton.setAttribute("aria-label", "Open navigation");
        };
        menuButton.addEventListener("click", () => {
            const isOpen = navLinks.classList.toggle("open");
            menuButton.setAttribute("aria-expanded", String(isOpen));
            menuButton.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
        });
        navLinks.querySelectorAll("a").forEach(link => link.addEventListener("click", closeMenu));
        document.addEventListener("keydown", event => {
            if (event.key === "Escape") closeMenu();
        });
        document.addEventListener("click", event => {
            if (
                navLinks.classList.contains("open") &&
                !navLinks.contains(event.target) &&
                !menuButton.contains(event.target)
            ) closeMenu();
        });
        window.addEventListener("resize", () => {
            if (window.innerWidth > 720) closeMenu();
        });
    }

    const revealItems = document.querySelectorAll(".reveal");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if ("IntersectionObserver" in window && !reducedMotion) {
        revealObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add("visible");
                    observer.unobserve(entry.target);
                }
            });
        }, { threshold: 0.1 });
        revealItems.forEach(item => revealObserver.observe(item));
    } else {
        revealItems.forEach(item => item.classList.add("visible"));
    }

    const year = document.getElementById("year");
    if (year) year.textContent = String(new Date().getFullYear());

    const contactForm = document.getElementById("contact-form");
    const formStatus = document.getElementById("form-status");
    if (contactForm) {
        contactForm.addEventListener("submit", event => {
            event.preventDefault();
            if (!contactForm.reportValidity()) return;
            const fields = new FormData(contactForm);
            const name = String(fields.get("name") || "").trim();
            const email = String(fields.get("email") || "").trim();
            const subject = String(fields.get("subject") || "").trim();
            const message = String(fields.get("message") || "").trim();
            const body = [`Name: ${name}`, `Email: ${email}`, "", "Message:", message].join("\n");
            if (formStatus) formStatus.textContent = "Opening your email application...";
            window.location.href =
                `mailto:${contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        });
    }

    function node(tag, className, text) {
        const result = document.createElement(tag);
        if (className) result.className = className;
        if (text !== undefined && text !== null) result.textContent = text;
        return result;
    }

    function appendIf(parent, tag, className, value) {
        if (value === undefined || value === null || value === "") return null;
        const child = node(tag, className, value);
        parent.append(child);
        return child;
    }

    function addReveal(element) {
        element.classList.add("reveal");
        if (revealObserver) revealObserver.observe(element);
        else element.classList.add("visible");
    }

    function safeExternalUrl(value) {
        if (typeof value !== "string" || !value.trim()) return "";
        try {
            const url = new URL(value);
            return url.protocol === "https:" ? url.href : "";
        } catch {
            return "";
        }
    }

    function assetUrl(value) {
        if (typeof value !== "string" || !value.trim()) return "";
        const external = safeExternalUrl(value);
        if (external) return external;
        if (!value.startsWith("assets/") || value.includes("..")) return "";
        return new URL(value, siteRoot).href;
    }

    function setText(id, value) {
        const target = document.getElementById(id);
        if (target && typeof value === "string" && value.trim()) {
            target.textContent = value;
        }
    }

    function setHeading(id, text) {
        const target = document.getElementById(id);
        if (!target || typeof text !== "string" || !text.trim()) return;
        const lines = text.split("\n");
        target.replaceChildren();
        if (lines.length > 1) {
            target.append(document.createTextNode(lines.slice(0, -1).join(" ")));
            target.append(document.createElement("br"));
            const emphasis = node("em", "", lines[lines.length - 1]);
            target.append(emphasis);
        } else {
            target.textContent = text;
        }
    }

    function renderProfile(profile, about) {
        setText("profile-name", profile.name);
        setText("profile-designation", profile.designation);
        setText("footer-brand-name", profile.name);
        setText("footer-brand-designation", profile.designation);
        setText(
            "profile-stamp-designation",
            typeof profile.designation === "string" ? profile.designation.toUpperCase() : ""
        );
        setText("signature-name", profile.name);
        setText("footer-name", profile.name);
        setText("profile-description", profile.description);
        setText("signature-designation", [profile.designation, profile.location].filter(Boolean).join(" · "));
        setText("footer-location", profile.location);
        setText("about-large", about.large || about.description);
        setText("about-description", about.biography || about.description);
        setHeading("about-heading", about.heading);

        const location = document.getElementById("profile-location-label");
        if (location && profile.location) {
            const shortLocation = profile.location.replace(
                /Azad Jammu (?:and|&) Kashmir/i,
                "AJK"
            );
            location.textContent = `LEGAL PROFESSIONAL · ${shortLocation.toUpperCase()}`;
        }

        const pageTitle = `${profile.name} | ${profile.designation}`;
        document.title = pageTitle;
        const description = document.getElementById("page-description");
        if (description) description.content = `${profile.name}, ${profile.designation}, based in ${profile.location}.`;
        const ogTitle = document.getElementById("og-title");
        if (ogTitle) ogTitle.content = pageTitle;
        const ogDescription = document.getElementById("og-description");
        if (ogDescription) ogDescription.content = profile.description || "";

        const image = document.getElementById("profile-image");
        const mark = document.querySelector(".signature-mark");
        const imageSource = assetUrl(profile.profileImage);
        const initials = String(profile.name || "")
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map(part => part[0])
            .join("")
            .toUpperCase();
        document.querySelectorAll(".brand-mark, .art-top span:first-child").forEach(item => {
            item.textContent = initials || "JQ";
        });
        if (mark) mark.textContent = initials || "JQ";
        if (image && imageSource) {
            image.src = imageSource;
            image.alt = profile.name || "Profile image";
            image.hidden = false;
            if (mark) mark.hidden = true;
            image.addEventListener("error", () => {
                image.hidden = true;
                if (mark) mark.hidden = false;
            }, { once: true });
        }

        const heroFeature = document.getElementById("hero-feature-image");
        const scales = document.querySelector(".scales");
        const artCard = heroFeature?.closest(".art-card");
        const heroFeatureSource = assetUrl(profile.heroImage);
        if (heroFeature && scales && artCard && heroFeatureSource) {
            heroFeature.src = heroFeatureSource;
            heroFeature.alt = profile.heroImageAlt || `${profile.name} profile card image`;
            heroFeature.hidden = false;
            scales.hidden = true;
            artCard.classList.add("has-feature-image");
            heroFeature.addEventListener("error", () => {
                heroFeature.hidden = true;
                scales.hidden = false;
                artCard.classList.remove("has-feature-image");
            }, { once: true });
        }

        if (profile.email) contactEmail = profile.email;
        const details = document.getElementById("contact-details");
        if (details) {
            details.replaceChildren();
            if (profile.email) {
                const email = node("a");
                email.href = `mailto:${profile.email}`;
                email.append(node("span", "contact-symbol", "✉"));
                const emailCopy = node("span");
                emailCopy.append(node("small", "", "EMAIL"), node("strong", "", profile.email));
                email.append(emailCopy, node("span", "out-arrow", "↗"));
                details.append(email);
            }
            if (profile.phone) {
                const phone = node("a");
                phone.href = `tel:${profile.phone}`;
                phone.append(node("span", "contact-symbol", "⌕"));
                const phoneCopy = node("span");
                phoneCopy.append(
                    node("small", "", "PHONE"),
                    node("strong", "", profile.phoneDisplay || profile.phone)
                );
                phone.append(phoneCopy, node("span", "out-arrow", "↗"));
                details.append(phone);
            }
            if (profile.location) {
                const address = node("div");
                address.append(node("span", "contact-symbol", "⌖"));
                const addressCopy = node("span");
                addressCopy.append(
                    node("small", "", "LOCATION"),
                    node("strong", "", `${profile.location}, Pakistan`)
                );
                address.append(addressCopy);
                details.append(address);
            }
        }
        const schema = document.querySelector('script[type="application/ld+json"]');
        if (schema) {
            try {
                const json = JSON.parse(schema.textContent);
                json.name = profile.name;
                json.jobTitle = profile.designation;
                json.email = profile.email;
                json.telephone = profile.phone;
                schema.textContent = JSON.stringify(json);
            } catch (error) {
                console.warn("Could not update structured profile metadata:", error);
            }
        }
    }

    function renderPractice(items) {
        const grid = document.getElementById("practice-grid");
        if (!grid || !Array.isArray(items)) return;
        grid.replaceChildren();
        items.forEach((item, index) => {
            const article = node("article", "practice-card");
            appendIf(article, "span", "card-number", item.number || String(index + 1).padStart(2, "0"));
            appendIf(article, "div", "line-icon", item.icon || "§");
            appendIf(article, "h3", "", item.title);
            appendIf(article, "p", "", item.description);
            appendIf(article, "span", "card-foot", item.foot);
            addReveal(article);
            grid.append(article);
        });
    }

    function renderExperience(items) {
        const timeline = document.getElementById("experience-timeline");
        if (!timeline || !Array.isArray(items)) return;
        timeline.replaceChildren();
        items.forEach(item => {
            const article = node("article", "timeline-item");
            appendIf(article, "div", "timeline-date", item.duration);
            article.append(node("div", "timeline-marker"));
            const body = node("div", "timeline-body");
            appendIf(body, "span", "timeline-type", item.type);
            appendIf(body, "h3", "", item.position);
            const companyAndPlace = [item.company, item.place]
                .filter((value, index, values) => value && values.indexOf(value) === index);
            appendIf(body, "p", "timeline-place", companyAndPlace.join(" · "));
            appendIf(body, "p", "", item.description);
            article.append(body);
            addReveal(article);
            timeline.append(article);
        });
    }

    function renderEducation(items, training) {
        const main = document.getElementById("education-main");
        if (main && Array.isArray(items)) {
            main.replaceChildren();
            items.forEach(item => {
                const primary = Boolean(item.cgpa || item.percentage || item.marks || item.research);
                const card = node("article", `degree-card${primary ? "" : " compact"}`);
                appendIf(card, "div", "degree-year", item.duration || item.year);
                const body = node("div");
                appendIf(body, "span", "degree-tag", item.tag);
                appendIf(body, "h3", "", item.degree);
                appendIf(body, "p", "", item.institution);
                appendIf(body, "p", "", item.description);
                if (primary) {
                    const stats = node("div", "academic-stats");
                    [["CGPA", item.cgpa], ["Percentage", item.percentage], ["Marks", item.marks]]
                        .filter(([, value]) => value)
                        .forEach(([label, value]) => {
                            const stat = node("span");
                            stat.append(node("strong", "", value), document.createTextNode(label));
                            stats.append(stat);
                        });
                    if (stats.childNodes.length) body.append(stats);
                    if (item.research) {
                        const research = node("div", "research-box");
                        research.append(
                            node("span", "", "RESEARCH WORK"),
                            node("strong", "", item.research)
                        );
                        body.append(research);
                    }
                } else {
                    appendIf(body, "p", "result-line", item.result);
                }
                card.append(body);
                addReveal(card);
                main.append(card);
            });
        }
        if (Array.isArray(training)) {
            const list = document.querySelector("#training-card ul");
            if (list) {
                list.replaceChildren();
                training.forEach(course => list.append(node("li", "", course)));
            }
        }
    }

    function renderSkills(skills) {
        const content = document.getElementById("skills-content");
        if (!content || !skills) return;
        content.replaceChildren();
        [
            ["Professional strengths", skills.professional || []],
            ["Computer skills", skills.computer || []]
        ].forEach(([title, items]) => {
            const group = node("div", "skill-group");
            group.append(node("h3", "", title));
            const pills = node("div", "skill-pills");
            items.forEach(skill => pills.append(node("span", "", skill)));
            group.append(pills);
            content.append(group);
        });
        if (Array.isArray(skills.languages) && skills.languages.length) {
            const group = node("div", "skill-group");
            group.append(node("h3", "", "Languages"));
            const languages = node("div", "language-row");
            skills.languages.forEach(language => {
                const item = node("span", "", typeof language === "string" ? language : language.name);
                if (typeof language === "object") appendIf(item, "small", "", language.level);
                languages.append(item);
            });
            group.append(languages);
            content.append(group);
        }
    }

    function renderProjects(items) {
        const section = document.getElementById("projects");
        const grid = document.getElementById("projects-grid");
        const hasItems = Array.isArray(items) && items.length > 0;
        section.hidden = !hasItems;
        document.getElementById("projects-nav-link").hidden = !hasItems;
        document.getElementById("projects-footer-link").hidden = !hasItems;
        grid.replaceChildren();
        if (!hasItems) return;
        items.forEach(project => {
            const card = node("article", "project-card");
            const imageUrl = assetUrl(project.image);
            if (imageUrl) {
                const image = node("img", "project-image");
                image.src = imageUrl;
                image.alt = project.title ? `${project.title} preview` : "Project image";
                card.append(image);
            }
            const copy = node("div", "project-copy");
            appendIf(copy, "h3", "", project.title);
            appendIf(copy, "p", "", project.description);
            if (Array.isArray(project.technologies) && project.technologies.length) {
                const tech = node("p", "project-technologies", project.technologies.join(" · "));
                copy.append(tech);
            }
            const links = node("div", "project-links");
            [["GitHub", project.github], ["Live demo", project.live]].forEach(([label, rawUrl]) => {
                const url = safeExternalUrl(rawUrl);
                if (!url) return;
                const link = node("a", "", `${label} ↗`);
                link.href = url;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                links.append(link);
            });
            if (links.childNodes.length) copy.append(links);
            card.append(copy);
            addReveal(card);
            grid.append(card);
        });
    }

    function renderCertifications(items) {
        const section = document.getElementById("certifications");
        const grid = document.getElementById("certifications-grid");
        const hasItems = Array.isArray(items) && items.length > 0;
        section.hidden = !hasItems;
        document.getElementById("certifications-nav-link").hidden = !hasItems;
        document.getElementById("certifications-footer-link").hidden = !hasItems;
        grid.replaceChildren();
        if (!hasItems) return;
        items.forEach(certificate => {
            const card = node("article", "certification-card");
            const imageUrl = assetUrl(certificate.image);
            if (imageUrl) {
                const image = node("img", "certificate-image");
                image.src = imageUrl;
                image.alt = `${certificate.title || "Certificate"} image`;
                card.append(image);
            }
            const copy = node("div", "certificate-copy");
            appendIf(copy, "h3", "", certificate.title);
            appendIf(copy, "p", "", certificate.issuer);
            appendIf(copy, "span", "certificate-date", certificate.issueDate);
            appendIf(copy, "p", "", certificate.description);
            const url = safeExternalUrl(certificate.url);
            if (url) {
                const link = node("a", "certificate-link", "View certificate ↗");
                link.href = url;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                copy.append(link);
            }
            card.append(copy);
            addReveal(card);
            grid.append(card);
        });
    }

    function renderSocial(social) {
        const container = document.getElementById("social-links");
        if (!container) return;
        container.replaceChildren();
        const links = [
            ["GitHub", social.github],
            ["LinkedIn", social.linkedin],
            ["Facebook", social.facebook],
            ...(Array.isArray(social.other) ? social.other.map(item => [item.name, item.url]) : [])
        ];
        links.forEach(([label, rawUrl]) => {
            const url = safeExternalUrl(rawUrl);
            if (!url || typeof label !== "string" || !label.trim()) return;
            const link = node("a", "", label);
            link.href = url;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            container.append(link);
        });
        container.hidden = container.childNodes.length === 0;
    }

    function renderResume(resume) {
        const link = document.getElementById("resume-download");
        if (!link) return;
        const target = assetUrl(resume.file) || safeExternalUrl(resume.url);
        if (!target) {
            link.hidden = true;
            return;
        }
        link.href = target;
        if (resume.file) link.setAttribute("download", "");
        else link.removeAttribute("download");
        link.hidden = false;
    }

    function renderCarousel(items) {
        const carousel = document.getElementById("portfolio-carousel");
        const hero = carousel?.closest(".hero");
        const track = carousel?.querySelector(".hero-background-slides");
        const dots = hero?.querySelector(".carousel-dots");
        const controls = hero?.querySelector(".hero-slider-controls");
        const arrows = hero?.querySelectorAll(".carousel-arrow");
        if (!carousel || !track || !dots || !controls || !arrows || !Array.isArray(items)) return;

        track.replaceChildren();
        const slides = items.filter(item => item && typeof item === "object" && assetUrl(item.image));
        slides.forEach((item, index) => {
            const slide = node("article", `hero-background-slide${index === 0 ? " is-active" : ""}`);
            slide.setAttribute("role", "group");
            slide.setAttribute("aria-roledescription", "slide");
            slide.setAttribute("aria-label", `${index + 1} of ${slides.length}`);
            slide.setAttribute("aria-hidden", String(index !== 0));
            const image = node("img");
            image.src = assetUrl(item.image);
            image.alt = typeof item.alt === "string" ? item.alt : "";
            image.loading = index === 0 ? "eager" : "lazy";
            image.decoding = "async";
            if (index === 0) image.fetchPriority = "high";
            slide.append(image);
            track.append(slide);
        });

        dots.replaceChildren();
        slides.forEach((item, index) => {
            const dot = node("button", `carousel-dot${index === 0 ? " is-active" : ""}`);
            dot.type = "button";
            dot.setAttribute("aria-label", `Show slide ${index + 1}`);
            if (index === 0) dot.setAttribute("aria-current", "true");
            dots.append(dot);
        });
        carousel.hidden = slides.length === 0;
        controls.hidden = slides.length === 0;
        arrows.forEach(arrow => {
            arrow.hidden = slides.length === 0;
        });
    }

    function initCarousel() {
        const carousel = document.getElementById("portfolio-carousel");
        const hero = carousel?.closest(".hero");
        if (!carousel || !hero) return;
        const slides = [...carousel.querySelectorAll(".hero-background-slide")];
        if (!slides.length || carousel.hidden) return;
        const dots = [...hero.querySelectorAll(".carousel-dot")];
        const pauseButton = hero.querySelector(".carousel-play-toggle");
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
        let activeIndex = 0;
        let timer;
        let hovered = false;
        let focused = false;
        let manuallyPaused = false;

        function stopTimer() {
            window.clearInterval(timer);
            timer = undefined;
        }

        function updatePauseButton() {
            const prefersReducedMotion = reducedMotion.matches;
            const paused = manuallyPaused || prefersReducedMotion;
            pauseButton.textContent = prefersReducedMotion ? "—" : paused ? "▶" : "Ⅱ";
            pauseButton.disabled = prefersReducedMotion;
            pauseButton.setAttribute("aria-pressed", String(manuallyPaused));
            pauseButton.setAttribute(
                "aria-label",
                prefersReducedMotion
                    ? "Automatic slideshow is disabled by your reduced motion setting"
                    : paused ? "Resume automatic slideshow" : "Pause automatic slideshow"
            );
        }

        function showSlide(index) {
            activeIndex = (index + slides.length) % slides.length;
            slides.forEach((slide, slideIndex) => {
                const active = slideIndex === activeIndex;
                slide.classList.toggle("is-active", active);
                slide.setAttribute("aria-hidden", String(!active));
                slide.setAttribute("aria-label", `${slideIndex + 1} of ${slides.length}`);
            });
            dots.forEach((dot, dotIndex) => {
                const active = dotIndex === activeIndex;
                dot.classList.toggle("is-active", active);
                if (active) dot.setAttribute("aria-current", "true");
                else dot.removeAttribute("aria-current");
            });
        }

        function startTimer() {
            stopTimer();
            if (
                slides.length < 2 ||
                manuallyPaused ||
                reducedMotion.matches ||
                hovered ||
                focused ||
                document.hidden
            ) return;
            timer = window.setInterval(() => showSlide(activeIndex + 1), 8000);
        }

        hero.querySelector(".carousel-previous").addEventListener("click", () => {
            showSlide(activeIndex - 1);
            startTimer();
        });
        hero.querySelector(".carousel-next").addEventListener("click", () => {
            showSlide(activeIndex + 1);
            startTimer();
        });
        dots.forEach((dot, index) => {
            dot.addEventListener("click", () => {
                showSlide(index);
                startTimer();
            });
        });
        pauseButton.addEventListener("click", () => {
            manuallyPaused = !manuallyPaused;
            updatePauseButton();
            startTimer();
        });
        hero.addEventListener("pointerenter", () => {
            hovered = true;
            stopTimer();
        });
        hero.addEventListener("pointerleave", () => {
            hovered = false;
            startTimer();
        });
        hero.addEventListener("focusin", () => {
            focused = true;
            stopTimer();
        });
        hero.addEventListener("focusout", event => {
            if (!hero.contains(event.relatedTarget)) {
                focused = false;
                startTimer();
            }
        });
        document.addEventListener("visibilitychange", startTimer);
        const handleMotionChange = () => {
            updatePauseButton();
            startTimer();
        };
        if (typeof reducedMotion.addEventListener === "function") {
            reducedMotion.addEventListener("change", handleMotionChange);
        } else if (typeof reducedMotion.addListener === "function") {
            reducedMotion.addListener(handleMotionChange);
        }

        showSlide(0);
        updatePauseButton();
        startTimer();
    }

    async function loadPortfolioData() {
        const source = new URL("./data/portfolio.json", siteRoot);
        source.searchParams.set("v", String(Date.now()));
        try {
            const response = await fetch(source.href, { cache: "no-store" });
            if (!response.ok) throw new Error(`Portfolio data request returned HTTP ${response.status}.`);
            const data = await response.json();
            if (!data.profile || !data.about) throw new Error("Portfolio data is missing required profile sections.");
            renderProfile(data.profile, data.about);
            renderPractice(data.practice);
            renderExperience(data.experience);
            renderEducation(data.education, data.training);
            renderSkills(data.skills);
            renderProjects(data.projects);
            renderCertifications(data.certifications);
            renderSocial(data.social || {});
            renderResume(data.resume || {});
            if (Array.isArray(data.slider)) renderCarousel(data.slider);
        } catch (error) {
            console.error("Portfolio content could not be loaded; built-in page content remains visible.", error);
        } finally {
            initCarousel();
        }
    }

    document.addEventListener("DOMContentLoaded", loadPortfolioData);
})();
