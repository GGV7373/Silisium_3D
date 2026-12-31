"use strict";
// ---------- tutorial ----------
// A small card that points at one thing at a time and moves on by itself when
// the person has done it. ADD A STEP: add one entry to TOUR.
//   at    the element to point at
//   prep  runs first, for example to open the right tab
//   watch the step is done when this value changes
const pickTab = (t) => {
    tab = t;
    ui();
  },
  fourViews = () => {
    if (layout != "q") document.querySelector('[data-l="q"]').click();
  },
  needShape = () => {
    if (!cur() && canPick().length) select(canPick().at(-1).id);
  };
const TOUR = [
  {
    t: "Add a shape",
    text: "Press Box in the row under the picture. You can remove it later with Undo.",
    at: "#add",
    prep: () => showSet("Basic"),
    watch: () => S.o.length,
  },
  {
    t: "Move it",
    text: "The yellow shape is the one you selected. Drag it in the Top view.",
    at: "#view",
    prep: () => (fourViews(), needShape()),
    watch: () => selO().map((o) => o.p),
  },
  {
    t: "Change the size",
    text: "Drag one of the small yellow squares around the shape. You can also use the Size sliders under Shape.",
    at: "#view",
    prep: () => (fourViews(), needShape(), pickTab("form")),
    watch: () => selO().map((o) => o.s),
  },
  {
    t: "Look around",
    text: "Drag the sky or the floor in the color picture. Scroll, or pinch with two fingers, to zoom. Walk with W A S D or the arrow buttons.",
    at: "#view",
    prep: fourViews,
    watch: () => S.cam,
  },
  {
    t: "Choose a surface",
    text: "Press one of the balls, for example Chrome or Glass.",
    at: "#mats",
    prep: () => (needShape(), pickTab("tex")),
    watch: () => tourPress,
  },
  {
    t: "Choose a world",
    text: "Press a picture to change the sky and the floor. Your shapes stay the same.",
    at: "#worlds",
    prep: () => pickTab("world"),
    watch: () => tourPress,
  },
  {
    t: "Make the picture",
    text: "Press the red Render button, then Start render, and wait until the picture is finished.",
    at: "#render",
    watch: () => shown,
  },
  {
    t: "That was everything!",
    text: "Press Save image to keep your picture, or Back to scene to go on. Own file adds your own 3D models. You find this tutorial again under Help.",
    at: "#stage",
  },
];
// counts presses, so choosing what is already chosen also finishes the step
let tourPress = 0,
  tourTimer = 0;
addEventListener("click", (e) => {
  if (e.target.closest?.(".tour-at button")) tourPress++;
});
const tour = el("section", { id: "tour", hidden: true });
tour.setAttribute("aria-label", "Tutorial");
tour.setAttribute("aria-live", "polite");
document.body.append(tour);

function tourCard(count, title, text, ...buttons) {
  tour.hidden = false;
  document.body.classList.add("touring");
  tour.replaceChildren(
    el("small", { textContent: count }),
    el("h2", { textContent: title }),
    el("p", { textContent: text }),
    el("div", { className: "row" }, ...buttons),
  );
}
function tourStop() {
  clearInterval(tourTimer);
  tour.hidden = true;
  document.body.classList.remove("touring");
  document.querySelector(".tour-at")?.classList.remove("tour-at");
  try {
    localStorage.setItem("silisium-t", "1");
  } catch {}
}
function tourStep(i) {
  clearInterval(tourTimer);
  document.querySelector(".tour-at")?.classList.remove("tour-at");
  if (i >= TOUR.length) return tourStop();
  const s = TOUR[i],
    end = i == TOUR.length - 1,
    target = document.querySelector(s.at);
  if (!end && !busy && shown) $("back").click();
  showPeople(false);
  s.prep?.();
  target.classList.add("tour-at");
  tourCard(
    end ? "Finished" : "Step " + (i + 1) + " of " + (TOUR.length - 1),
    s.t,
    s.text,
    ...(end
      ? [el("button", { textContent: "Close", onclick: tourStop })]
      : [
          el("button", {
            textContent: "Skip step",
            onclick: () => tourStep(i + 1),
          }),
          el("button", { textContent: "Stop tutorial", onclick: tourStop }),
        ]),
  );
  // on phones the picture stays on top, so scroll the panel in below it
  if (innerWidth < 700 && $("panel").contains(target))
    scrollBy({
      top: target.getBoundingClientRect().top - $("stage").offsetHeight - 8,
    });
  else target.scrollIntoView({ block: "nearest" });
  if (end) return;
  const now = () => JSON.stringify(s.watch()),
    before = now();
  // wait until the mouse or finger is lifted, so a drag is never cut short
  tourTimer = setInterval(() => {
    if (pt.size || now() == before) return;
    clearInterval(tourTimer);
    tour.querySelector("h2").textContent = "✓ Well done!";
    tourTimer = setTimeout(() => tourStep(i + 1), 1000);
  }, 200);
}
function tourOffer() {
  tourCard(
    "Welcome",
    "New here?",
    "Learn to make your first picture in about two minutes.",
    el("button", {
      className: "hot",
      textContent: "Start tutorial",
      onclick: () => tourStep(0),
    }),
    el("button", { textContent: "No thanks", onclick: tourStop }),
  );
}
$("tourb").onclick = () => {
  $("help").close();
  if (busy) return say("Wait until the render is finished.");
  tourStep(0);
};
