"""Opens the program inside the Flatpak, renders a picture and starts a video.

Run with: flatpak run --command=python3 io.github.ggv7373.silisium3d - < tests/flatpak.py
"""
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, "/app/share/silisium")
import silisium
from gi.repository import GLib, WebKit2

CHECK = """
const wait = (f) => new Promise((r) => { const t = setInterval(() => f() && (clearInterval(t), r()), 100); });
await wait(() => typeof start == "function" && S);
render();
await wait(() => shown);
const [w, h] = [pic.width, pic.height],
  colors = new Set(new Uint32Array(pic.getContext("2d").getImageData(0, 0, w, h).data.buffer)).size;
if (colors < 20) throw Error("the picture is empty");
(await encoder(640, 480, () => {})).stop();
return `Rendered ${w} x ${h} with ${colors} colors. Videos work. Preview: ${GLS?.ok ? "WebGL2" : "no WebGL2 here"}.`;
"""
result = ["No answer in 100 seconds."]


class Test(silisium.App):
    def do_activate(self):
        super().do_activate()
        self.win.get_child().connect("load-changed", self.loaded)
        GLib.timeout_add_seconds(100, self.quit)

    def loaded(self, view, event):
        if event == WebKit2.LoadEvent.FINISHED:
            view.call_async_javascript_function(CHECK, -1, None, None, None, None, self.answer)

    def answer(self, view, res):
        try:
            print(view.call_async_javascript_function_finish(res).to_string())
            result.clear()
        except GLib.Error as e:
            result[0] = e.message
        self.quit()

    def crashed(self, view, why):
        result[0] = "The page stopped."
        self.quit()


with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
    Test(Path(folder)).run(None)
sys.exit(result[0] if result else 0)
