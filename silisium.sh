#!/bin/sh
# Opens Silisium 3D in a window of its own on Linux, with the graphics card turned on.
#   ./silisium.sh              open it
#   ./silisium.sh --browser    open it in Firefox, Chrome or Chromium instead
#   ./silisium.sh --install    add it to the app menu
#   ./silisium.sh --uninstall  remove it from the menu; your scenes are kept
#   ./silisium.sh scene.json   open a file
# It is the program in app/, built the first time, if Rust and WebKitGTK 4.1 are installed.
# Otherwise it is a browser with a profile of its own. Each of them keeps its own scenes.
set -eu
here=$(dirname "$(readlink -f "$0")")
share=${XDG_DATA_HOME:-$HOME/.local/share}
data=$share/silisium-3d
entry=$share/applications/silisium-3d.desktop

case ${1:-} in
--install)
  mkdir -p "$share/applications"
  cat >"$entry" <<END
[Desktop Entry]
Type=Application
Name=Silisium 3D
Comment=Make 3D pictures that look like 1990
Exec="$here/silisium.sh" %F
Icon=$here/icon.svg
Terminal=false
Categories=Graphics;3DGraphics;
StartupWMClass=silisium-3d
END
  echo "Silisium 3D is in the app menu now. If you move this folder, run --install again."
  exit ;;
--uninstall)
  rm -f "$entry"
  echo "Removed from the app menu. Your scenes are still in $data"
  exit ;;
esac

if [ "${1:-}" != --browser ]; then
  app=$here/app/target/release/silisium-3d
  if command -v cargo >/dev/null && pkg-config --exists webkit2gtk-4.1 2>/dev/null; then
    # takes a few minutes the first time, and a moment when nothing has changed
    cargo build --release --manifest-path "$here/app/Cargo.toml" || [ -x "$app" ] || exit 1
  fi
  [ -x "$app" ] && exec "$app" "$@"
  echo "Opening in a browser, since the program needs Rust and WebKitGTK 4.1 to be built." >&2
fi

# spaces and such in the path must be written as %20 in an address
page="file://$(printf %s "$here/index.html" | sed 's/%/%25/g; s/ /%20/g; s/#/%23/g; s/?/%3F/g')"

firefox_profile() {
  mkdir -p "$data/firefox/chrome"
  cat >"$data/firefox/user.js" <<'END'
user_pref("webgl.force-enabled", true);
user_pref("gfx.webrender.all", true);
user_pref("toolkit.legacyUserProfileCustomizations.stylesheets", true);
user_pref("browser.tabs.inTitlebar", 0);
user_pref("browser.aboutwelcome.enabled", false);
user_pref("browser.shell.checkDefaultBrowser", false);
user_pref("browser.sessionstore.resume_from_crash", false);
user_pref("datareporting.policy.dataSubmissionEnabled", false);
END
  # only the page, without tabs and address bar
  echo '#TabsToolbar, #nav-bar, #PersonalToolbar { visibility: collapse !important; }' \
    >"$data/firefox/chrome/userChrome.css"
}
if command -v firefox >/dev/null; then
  firefox_profile
  exec firefox --name silisium-3d --profile "$data/firefox" "$page"
elif command -v flatpak >/dev/null && flatpak info org.mozilla.firefox >/dev/null 2>&1; then
  firefox_profile
  exec flatpak run --filesystem="$here:ro" --filesystem="$data" org.mozilla.firefox \
    --name silisium-3d --profile "$data/firefox" "$page"
fi
for b in google-chrome google-chrome-stable chromium chromium-browser brave; do
  if command -v "$b" >/dev/null; then
    mkdir -p "$data/chrome"
    exec "$b" --class=silisium-3d --user-data-dir="$data/chrome" --no-first-run --ignore-gpu-blocklist --app="$page"
  fi
done
echo "Install Firefox or Chrome first." >&2
exit 1
