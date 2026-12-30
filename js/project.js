"use strict";
// ---------- projects, only in the program ----------
// A project is a folder with scenes/ and models/ in it. app/src/projects.rs reads and writes there, and only in
// the folder that is open. Files that somebody puts in models/ by themselves are found too.
let project = null; // { path, name, scenes, models }, with whole paths
const KEPT = new Map(), // what each scene was when it was saved or opened, by S.id
  plainName = (p) => baseOf(p).replace(/(\.silisium)?\.\w+$/i, "");
const keptNow = () => KEPT.set(S.id, editKey());
// Is there something that only this window has?
function unsaved() {
  commit();
  const was = KEPT.get(S.id);
  return was == null ? un.length > 0 : was != editKey();
}
// Asks what to do with a scene that is not saved: "save", "drop", or "" to stay in it
const askSave = () =>
  new Promise((done) => {
    const D = $("ask");
    $("askh").textContent = "Save " + (S.name || "the scene") + "?";
    D.returnValue = "";
    D.onclose = () => done(D.returnValue);
    D.showModal();
  });
// Before another scene is opened. Gives false if the user wants to stay
async function mayLeave() {
  if (busy) return false;
  if (!unsaved()) return true;
  const how = await askSave();
  if (how == "save") await saveScene();
  return how == "drop" || (how == "save" && !unsaved());
}
function setProject([path, scenes, models]) {
  project = { path, name: baseOf(path), scenes, models };
  projectUI();
}
async function readProject() {
  if (!project) return;
  try {
    setProject(await APP.invoke("open_project", { path: project.path }));
  } catch (e) {
    say("Could not read the project. " + e);
  }
}
async function openProject(path) {
  if (busy) return;
  try {
    // the scene from last time may be one of the project, with changes that are not in its file
    const here = PATHS.get(S.id),
      stay = !!here && ["/", "\\"].some((c) => here.startsWith(path + c));
    let how = "";
    if (!stay && unsaved()) {
      how = await askSave();
      if (!how) return;
      if (how == "save" && (here || project)) {
        await saveScene();
        if (unsaved()) return;
        how = "";
      }
    }
    const q = await APP.invoke("open_project", { path });
    setProject(q);
    // a scene that has no file yet is saved in the project that opens
    if (how == "save") {
      await saveScene();
      if (unsaved()) return;
    }
    if (!stay && q[1].length) await openPath(q[1][0]); // the newest
    else if (!stay && how != "save") blankScene(project.name);
    $("projects").close();
    store();
    projectUI();
    say("Project " + project.name + " is open.");
  } catch (e) {
    $("projsay").textContent = "Could not open it. " + e;
  }
}
function blankScene(name) {
  load(DEMO["Empty Scene"]());
  S.name = name.slice(0, 60);
  settle();
  keptNow(); // there is nothing to lose yet
  store();
}
async function newScene() {
  if (!(await mayLeave())) return;
  blankScene("Scene " + (project.scenes.length + 1));
  projectUI();
  say("A new scene. Press Save scene to keep it in the project.");
}
// Puts a file in the project, and gives its path. A name that is taken gets a number
async function toProject(folder, name, data) {
  const [, base, end] = name.match(/^(.*?)((?:\.silisium)?\.\w+)$/),
    there = new Set(project[folder].map((p) => baseOf(p).toLowerCase()));
  let n = name;
  for (let i = 2; there.has(n.toLowerCase()); i++) n = base + " " + i + end;
  const p = await call("project_file", new Uint8Array(await new Blob([data]).arrayBuffer()), { folder, name: encodeURIComponent(n) });
  await readProject();
  return p;
}
const MODEL = /\.(glb|obj|stl|json)$/i;
async function addToProject(files) {
  try {
    for (const f of files) await toProject("models", f.name, f);
    showSet("Project");
    say(files.length + (files.length == 1 ? " file is" : " files are") + " in the project now.");
  } catch (e) {
    say("The file was not added. " + e);
  }
}
const addFiles = el("input", { type: "file", hidden: true, multiple: true, accept: ".glb,.obj,.mtl,.stl,.json,image/*" });
document.body.append(addFiles);
addFiles.onchange = () => {
  const a = [...addFiles.files];
  addFiles.value = "";
  if (a.length) addToProject(a);
};
// the page of buttons under the picture
const projectSet = () =>
  project
    ? [
        ib("Add files", '<path d="M14 19V5M8 11l6-6 6 6M5 19v5h18v-5"/>', () => busy || addFiles.click()),
        ...project.models.filter((p) => MODEL.test(p)).map((p) => ib(plainName(p), CUBE, () => busy || openPath(p, project.models))),
        ...(project.models.some((p) => MODEL.test(p)) ? [] : [el("p", { textContent: "Add GLB, OBJ or STL files here, or put them in the folder models of the project." })]),
      ]
    : [ib("Choose project", '<path d="M3 7h8l3 3h11v13H3z"/>', () => showProjects()), el("p", { textContent: "A project is a folder with your scenes and models." })];
// the part of the File tab
function projectUI() {
  const F = $("projf"),
    row = (...a) => el("div", { className: "two" }, ...a),
    b = (textContent, onclick) => el("button", { textContent, onclick });
  F.replaceChildren(h2(project ? "Project: " + project.name : "Project"));
  if (!project) F.append(el("p", { textContent: "Keep your scenes and models together in one folder." }), b("Choose a project", showProjects));
  else
    F.append(
      ...project.scenes.map((p) => {
        const q = b(plainName(p), async () => {
          if (PATHS.get(S.id) != p && (await mayLeave())) await openPath(p);
        });
        q.className = "scene";
        q.setAttribute("aria-pressed", PATHS.get(S.id) == p);
        return q;
      }),
      row(b("New scene", newScene), b("Change project", showProjects)),
      row(
        b("Open the folder", () => APP.invoke("show_project").catch((e) => say("Could not open the folder. " + e))),
        b("Look for new files", async () => {
          await readProject();
          say("The project has " + project.scenes.length + " scenes and " + project.models.filter((p) => MODEL.test(p)).length + " models.");
        }),
      ),
    );
  if ([...$("sets").children].some((q) => q.textContent == "Project" && q.getAttribute("aria-pressed") == "true")) showSet("Project");
}
// ---------- the window where one is chosen ----------
let projAt = null; // the folder for a new project, or null for the usual one
async function showProjects() {
  if (busy || $("projects").open) return;
  const a = await APP.invoke("projects"),
    home = async () => ($("projin").textContent = "It is made in " + (projAt || (await APP.invoke("project_home"))) + ".");
  $("projsay").textContent = "";
  $("projlist").replaceChildren(
    ...a.map((p) =>
      withX(el("button", { title: p, onclick: () => openProject(p) }, el("b", { textContent: baseOf(p) }), el("small", { textContent: p })), baseOf(p) + " from the list", async () => {
        await APP.invoke("forget_project", { path: p });
        $("projects").close();
        showProjects();
      }),
    ),
  );
  $("projnone").hidden = !!a.length;
  await home();
  $("projother").onclick = async () => {
    projAt = (await APP.invoke("pick_folder")) || projAt;
    home();
  };
  $("projopen").onclick = async () => {
    const p = await APP.invoke("pick_folder");
    if (p) openProject(p);
  };
  $("projects").showModal();
}
// a scene file from anywhere
async function chooseScene() {
  const p = await APP.invoke("choose");
  if (!p || (!$("addto").checked && !(await mayLeave()))) return;
  await openPath(p);
  $("projects").close();
}
$("projscene").onclick = chooseScene;
$("projform").onsubmit = async (e) => {
  e.preventDefault();
  try {
    const p = await APP.invoke("new_project", { name: $("projname").value.trim(), parent: projAt });
    $("projname").value = "";
    openProject(p);
  } catch (e) {
    $("projsay").textContent = String(e);
  }
};
$("projno").onclick = () => $("projects").close();
