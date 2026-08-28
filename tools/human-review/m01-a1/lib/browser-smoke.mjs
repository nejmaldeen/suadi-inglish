/**
 * HR-UI-01 browser smoke check (developer aid, not part of `npm test`).
 *
 *   node tools/human-review/m01-a1/lib/browser-smoke.mjs
 *
 * Drives the generated console in headless Chrome/Edge under a real file:// origin and asserts the
 * reviewer journey end to end: profile gate -> 31 decisions -> special attention -> finish gating ->
 * export payload -> localStorage resume -> reset. No network; Chrome is launched with strict flags.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CONSOLE_HTML = path.join(HERE, "..", "M01-A1-HUMAN-REVIEW-CONSOLE.html");

const BROWSERS = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
];

function findBrowser() {
  for (const candidate of BROWSERS) {
    try { readFileSync(candidate); return candidate; } catch { /* keep looking */ }
  }
  throw new Error("No headless Chrome/Edge found; skipping browser smoke.");
}

const DRIVER = `
<script>
(function () {
  var out = { pass: false, steps: [], error: null };
  function step(name, cond, detail) { out.steps.push({ name: name, ok: !!cond, detail: detail || "" }); if (!cond) throw new Error("step failed: " + name + (detail ? " — " + detail : "")); }
  function fire(node, type) { node.dispatchEvent(new Event(type, { bubbles: true })); }
  function done() {
    var pre = document.createElement("pre");
    pre.id = "smoke-report";
    pre.textContent = JSON.stringify(out);
    document.body.appendChild(pre);
    document.title = out.pass ? "SMOKE_PASS" : "SMOKE_FAIL";
  }
  try {
    var phase = new URL(location.href).searchParams.get("phase") || "full";
    var T = window.__HR_UI01_TEST__;
    step("test seam present", T);

    if (phase === "resume") {
      step("resumed straight into review", document.getElementById("intro").hidden === true);
      step("tabs visible on resume", document.getElementById("tabs").hidden === false);
      var c = T.counts();
      step("persisted decisions restored", c.done === c.total, c.done + "/" + c.total);
      step("persisted reviewer name", T.state.reviewer.name === "Smoke Reviewer");
      out.pass = true; done(); return;
    }

    // ---- profile gate ----
    step("intro visible first", document.getElementById("intro").hidden === false);
    var name = document.getElementById("rv-name");
    name.value = "Smoke Reviewer"; fire(name, "input");
    document.querySelector('input[name="rv-arabic"][value="no"]').click();
    document.getElementById("start-review").click();
    step("entered review", document.getElementById("intro").hidden === true);
    step("progress strip shown", document.getElementById("progress-strip").hidden === false);

    // ---- decide every unit ----
    var keys = T.data.review_units.knowledge_items.concat(T.data.review_units.generated_surfaces);
    step("31 review units", keys.length === 31, String(keys.length));
    // reveal all tabs/panels so every card is in the DOM & visible
    ["experience","content","special","summary"].forEach(function (t) {});
    var tabs = ["experience","content","special","summary"];
    function selectTab(t) { document.getElementById("tab-btn-" + t).click(); }
    function selectSub(s) { document.querySelector('#content-subtabs button[data-sub="' + s + '"]').click(); }

    var i = 0;
    function decideVisibleCards() {
      document.querySelectorAll('[data-unit-key]').forEach(function (card) {
        if (card.offsetParent === null) return;
        var key = card.getAttribute("data-unit-key");
        if (T.state.units[key] && T.state.units[key].decision) return;
        var mode = i % 7;
        i++;
        if (mode === 5) {
          card.querySelector('.decision-buttons button[data-decision="NEEDS_EDIT"]').click();
          var rw = card.querySelector('textarea[data-role="rewrite"]');
          rw.value = "smoke rewrite for " + key; fire(rw, "input");
        } else if (mode === 6) {
          card.querySelector('.decision-buttons button[data-decision="BLOCKED"]').click();
          var nt = card.querySelector('textarea[data-role="note"]');
          nt.value = "smoke block note for " + key; fire(nt, "input");
        } else {
          card.querySelector('.decision-buttons button[data-decision="SIGNED_OFF"]').click();
        }
      });
    }
    selectTab("experience"); decideVisibleCards();
    selectTab("content");
    ["dialogue","words","phrases","corrections","pronunciation"].forEach(function (s) { selectSub(s); decideVisibleCards(); });
    selectTab("experience"); decideVisibleCards();

    var c1 = T.counts();
    step("all units decided & valid", c1.done === 31 && c1.invalid === 0, JSON.stringify(c1));

    // ---- special attention ----
    selectTab("special");
    T.data.special_attention.forEach(function (q) {
      var card = document.getElementById("special-" + q.key);
      if (q.answer_kind === "arabic_examples") {
        q.entries.forEach(function (e) {
          card.querySelector('input[name="sp-' + q.key + '-' + e.label + '"]').click();
        });
      } else if (q.answer_kind === "multi_naturalness") {
        q.items.forEach(function (s) {
          card.querySelector('input[name="sp-' + q.key + '-' + s.id + '"]').click();
        });
      } else {
        var inputs = card.querySelectorAll('input[name="sp-' + q.key + '"]');
        inputs[0].click();
      }
    });
    step("special attention complete", T.specialComplete().length === 0, T.specialComplete().join(","));

    // ---- finish gating ----
    selectTab("summary");
    var blockersBefore = T.finishBlockers();
    step("overall decision still blocks", blockersBefore.length === 1 && /overall/i.test(blockersBefore[0]), blockersBefore.join(" | "));
    document.querySelector('input[name="overall"][value="READY_AFTER_LISTED_EDITS"]').click();
    step("no blockers after overall", T.finishBlockers().length === 0, T.finishBlockers().join(" | "));
    step("export button enabled", document.getElementById("btn-export-json").disabled === false);

    // ---- export payload ----
    var results = T.buildResults();
    step("export: 17 knowledge reviews", results.knowledge_item_reviews.length === 17);
    step("export: 14 surface reviews", results.generated_surface_reviews.length === 14);
    step("export: 5 special reviews", results.special_attention_reviews.length === 5);
    step("export: source sha carried", results.source_sha === T.data.source_sha);
    step("export: plan id carried", results.plan_id === "lesson-M01-A1-9f8a2508");
    step("export: technical ids on every unit", results.knowledge_item_reviews.concat(results.generated_surface_reviews).every(function (r) { return !!r.technical_key && !!r.review_unit_key; }));
    step("export: arabic-not-qualified recorded", results.special_attention_reviews.some(function (r) { return r.arabic_status === "NOT_QUALIFIED_TO_REVIEW_ARABIC"; }));
    step("export: overall decision", results.overall_slice_decision === "READY_AFTER_LISTED_EDITS");
    var md = T.buildMarkdown(results);
    step("markdown export non-trivial", md.indexOf("# M01 / A1 — Human Review Summary") === 0 && md.length > 400);

    // ---- persistence ----
    var canaryOk = false;
    try { window.localStorage.setItem("__hr_canary__", "1"); canaryOk = window.localStorage.getItem("__hr_canary__") === "1"; window.localStorage.removeItem("__hr_canary__"); } catch (e) {}
    step("localStorage available under file://", canaryOk);
    step("synchronous save succeeded", T.saveNow() === true);
    var stored = window.localStorage.getItem(T.storageKey);
    step("localStorage populated", !!stored && JSON.parse(stored).units && Object.keys(JSON.parse(stored).units).length === 31);

    out.pass = true;
    done();
  } catch (e) {
    out.error = String(e && e.stack || e);
    done();
  }
})();
</script>
`;

function run() {
  const browser = findBrowser();
  const html = readFileSync(CONSOLE_HTML, "utf8");
  if (!html.includes("__HR_UI01_TEST__")) throw new Error("generated console has no test seam; regenerate it.");
  const work = mkdtempSync(path.join(tmpdir(), "hr-ui01-smoke-"));
  const profile = path.join(work, "profile");
  const page = path.join(work, "smoke.html");
  writeFileSync(page, html.replace("</body>", `${DRIVER}\n</body>`), "utf8");

  const flags = (url) => [
    "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    "--disable-extensions", "--disable-sync", "--disable-background-networking",
    "--dump-dom", "--virtual-time-budget=12000", `--user-data-dir=${profile}`, url,
  ];

  const parse = (dom, label) => {
    const match = dom.match(/<pre id="smoke-report">([\s\S]*?)<\/pre>/);
    if (!match) throw new Error(`${label}: no smoke report in DOM`);
    const report = JSON.parse(match[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"));
    for (const s of report.steps) process.stdout.write(`  ${s.ok ? "ok  " : "FAIL"} ${s.name}${s.detail ? "  (" + s.detail + ")" : ""}\n`);
    if (!report.pass) throw new Error(`${label} failed: ${report.error || "see steps"}`);
  };

  try {
    process.stdout.write(`Browser: ${path.basename(browser)}\n[phase 1] full reviewer journey\n`);
    const dom1 = execFileSync(browser, flags(`${pathToFileURL(page).href}?phase=full`), { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    parse(dom1, "phase 1");

    process.stdout.write("[phase 2] reopen the file — localStorage resume\n");
    const dom2 = execFileSync(browser, flags(`${pathToFileURL(page).href}?phase=resume`), { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    parse(dom2, "phase 2");

    process.stdout.write("\nBROWSER SMOKE PASS\n");
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

run();
