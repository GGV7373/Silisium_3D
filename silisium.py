#!/usr/bin/env python3
"""Silisium 3D in a window of its own on Linux, without a browser.

silisium.sh starts this if GTK 3 and WebKitGTK 4.1 are installed. Run with:
    python3 silisium.py folder-for-scenes
"""
import os
import sys
from pathlib import Path

import gi

gi.require_version("Gtk", "3.0")
gi.require_version("WebKit2", "4.1")
from gi.repository import Gio, GLib, Gtk, WebKit2

PAGE = Path(__file__).resolve().parent / "index.html"


class App(Gtk.Application):
    def __init__(self, data):
        # one window for each folder of scenes, or two would overwrite each other's
        super().__init__(application_id="io.github.ggv7373.silisium3d")
        self.data = data
        self.win = None

    def do_activate(self):
        if self.win:
            return self.win.present()
        store = WebKit2.WebsiteDataManager(
            base_data_directory=str(self.data / "webkit"),
            base_cache_directory=str(self.data / "webkit-cache"),
        )
        web = WebKit2.WebContext(website_data_manager=store)
        # one page needs no memory for going back to earlier pages
        web.set_cache_model(WebKit2.CacheModel.DOCUMENT_VIEWER)
        web.connect("download-started", self.download)
        view = WebKit2.WebView(web_context=web)
        s = view.get_settings()
        s.set_enable_webgl(True)
        s.set_hardware_acceleration_policy(WebKit2.HardwareAccelerationPolicy.ALWAYS)
        s.set_enable_page_cache(False)
        view.connect("decide-policy", self.link)
        view.connect("web-process-terminated", self.crashed)
        self.win = Gtk.ApplicationWindow(application=self, title="Silisium 3D")
        self.win.set_default_size(1400, 850)
        self.win.maximize()
        self.win.set_icon_from_file(str(PAGE.with_name("icon.svg")))
        self.win.add(view)
        self.win.show_all()
        view.load_uri(PAGE.as_uri())

    # links to websites open in the normal browser
    def link(self, view, decision, kind):
        if kind == WebKit2.PolicyDecisionType.RESPONSE:
            return False
        uri = decision.get_navigation_action().get_request().get_uri()
        if not uri.startswith(("http:", "https:")):
            return False
        decision.ignore()
        Gio.AppInfo.launch_default_for_uri(uri, None)
        return True

    # "Save" in the page is a download, so ask where to put the file
    def download(self, web, d):
        d.connect("decide-destination", self.ask)
        d.connect("failed", self.failed)

    def ask(self, d, name):
        box = Gtk.FileChooserNative.new("Save", self.win, Gtk.FileChooserAction.SAVE, None, None)
        box.set_do_overwrite_confirmation(True)
        box.set_current_name(name)
        folder = GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_DOWNLOAD)
        box.set_current_folder(folder or str(Path.home()))
        if box.run() == Gtk.ResponseType.ACCEPT:
            d.set_allow_overwrite(True)
            d.set_destination(box.get_file().get_uri())
        else:
            d.cancel()
        box.destroy()
        return True

    def failed(self, d, error):
        if not error.matches(WebKit2.DownloadError.quark(), WebKit2.DownloadError.CANCELLED_BY_USER):
            self.tell("The file was not saved", error.message)

    def crashed(self, view, why):
        self.tell("Silisium 3D stopped", "It opens again with the scene as it was last kept.")
        view.reload()

    def tell(self, title, text):
        box = Gtk.MessageDialog(transient_for=self.win, modal=True, buttons=Gtk.ButtonsType.OK, text=title)
        box.format_secondary_text(text)
        box.run()
        box.destroy()


if __name__ == "__main__":
    folder = Path(sys.argv[1] if len(sys.argv) > 1 else GLib.get_user_data_dir() + "/silisium-3d")
    folder.mkdir(parents=True, exist_ok=True)
    GLib.set_prgname("silisium-3d")  # the name the app menu looks for
    sys.exit(App(folder).run(None))
