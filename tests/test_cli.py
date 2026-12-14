import contextlib
import io
import os
import plistlib
import subprocess
import tempfile
import unittest
from unittest import mock

from tvcast import cli, launcher
from tvcast.cli import pick

VIDEOS = [(label, label) for label in ("Alien (1979)", "Aliens (1986)", "Dune (1984)", "Dune (2021)")]


class PickTest(unittest.TestCase):
    def test_exact_label_beats_partial_matches(self):
        self.assertEqual(pick("alien", VIDEOS, "video"), "Alien (1979)")
        self.assertEqual(pick("Dune (2021)", VIDEOS, "video"), "Dune (2021)")
        self.assertEqual(pick("aliens", VIDEOS, "video"), "Aliens (1986)")

    def test_ambiguous_or_missing_exits_with_the_choices(self):
        with self.assertRaises(SystemExit) as cm:
            pick("dune", VIDEOS, "video")
        self.assertIn("Dune (1984)\n  Dune (2021)", str(cm.exception))
        with self.assertRaises(SystemExit):
            pick("arrival", VIDEOS, "video")


class ShortcutTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.app = os.path.join(tmp.name, "Applications", "TV Cast.app")
        patcher = mock.patch.object(cli, "SHORTCUT", self.app)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_on_makes_an_app_that_opens_the_panel_and_off_removes_it(self):
        cli.set_shortcut(True)
        cli.set_shortcut(True)
        with open(os.path.join(self.app, "Contents", "Info.plist"), "rb") as f:
            info = plistlib.load(f)
        executable = os.path.join(self.app, "Contents", "MacOS", info["CFBundleExecutable"])
        self.assertTrue(os.access(executable, os.X_OK))
        self.assertTrue(os.path.getsize(os.path.join(self.app, "Contents", "Resources", info["CFBundleIconFile"])))
        with open(executable) as f:
            self.assertIn("/usr/bin/open http://127.0.0.1:%d" % cli.PANEL_PORT, f.read())

        cli.set_shortcut(False)
        cli.set_shortcut(False)
        self.assertFalse(os.path.exists(self.app))

    def test_an_app_it_did_not_make_is_left_alone(self):
        info = os.path.join(self.app, "Contents", "Info.plist")
        os.makedirs(os.path.dirname(info))
        with open(info, "wb") as f:
            plistlib.dump({"CFBundleIdentifier": "com.example.other"}, f)
        for on in (True, False):
            with self.assertRaisesRegex(SystemExit, "left alone"):
                cli.set_shortcut(on)
        with open(info, "rb") as f:
            self.assertEqual(plistlib.load(f), {"CFBundleIdentifier": "com.example.other"})

    def test_uninstall_removes_it_with_the_service(self):
        cli.set_shortcut(True)
        with mock.patch.object(cli, "bootout"), mock.patch.object(cli, "PLIST", self.app + ".plist"), \
                contextlib.redirect_stdout(io.StringIO()):
            cli.uninstall()
        self.assertFalse(os.path.exists(self.app))


class InstallTest(unittest.TestCase):
    def test_login_service_waits_for_unload_and_uses_the_packaged_launcher(self):
        with tempfile.TemporaryDirectory(prefix="tvcast install ") as tmp:
            plist = os.path.join(tmp, "agent.plist")
            with mock.patch.object(cli, "PLIST", plist), \
                    mock.patch.object(cli, "api", return_value={"now": None}), \
                    mock.patch.object(cli.time, "sleep"), \
                    mock.patch.object(cli.subprocess, "run", side_effect=[
                        subprocess.CompletedProcess([], 0),
                        subprocess.CompletedProcess([], 0),
                        subprocess.CompletedProcess([], 0),
                        subprocess.CompletedProcess([], 113),
                        subprocess.CompletedProcess([], 0),
                    ]) as run, contextlib.redirect_stdout(io.StringIO()):
                cli.install()
            with open(plist, "rb") as f:
                args = plistlib.load(f)["ProgramArguments"]
            self.assertEqual(args, ["/usr/bin/python3", "-I", launcher.__file__, "daemon"])
            self.assertEqual([call.args[0][1] for call in run.call_args_list],
                             ["print", "bootout", "print", "print", "bootstrap"])
            self.assertEqual(run.call_args.args[0][-1], plist)

    def test_unload_timeout_prevents_bootstrap(self):
        with mock.patch.object(cli, "api", return_value={"now": None}), \
                mock.patch.object(cli.subprocess, "run", return_value=subprocess.CompletedProcess([], 0)) as run, \
                mock.patch.object(cli.time, "monotonic", side_effect=[0, 11]), \
                self.assertRaisesRegex(SystemExit, "Timed out.*unload"):
            cli.install()
        self.assertNotIn("bootstrap", [call.args[0][1] for call in run.call_args_list])

    def test_install_refuses_to_interrupt_playback(self):
        with mock.patch.object(cli, "api", return_value={"now": {"title": "Movie", "year": None}}), \
                mock.patch.object(cli.subprocess, "run") as run:
            with self.assertRaisesRegex(SystemExit, "playing"):
                cli.install()
            run.assert_not_called()


class DownloadSubtitlesTest(unittest.TestCase):
    FOUND = {"search": "abc", "title": "Film", "failed": ["podnapisi"], "results": [
        {"index": 0, "provider": "opensubtitles", "release": "Film.BluRay", "score": 84, "hash_match": True,
         "hearing_impaired": False, "forced": False},
        {"index": 1, "provider": "gestdown", "release": "", "score": 60, "hash_match": False,
         "hearing_impaired": True, "forced": False}]}

    def run_cli(self, argv, answer=None):
        replies = [self.FOUND, {"label": "English SDH", "provider": "gestdown"}]
        with mock.patch.object(cli, "api", side_effect=replies) as api, \
                mock.patch.object(cli.sys.stdin, "isatty", return_value=answer is not None), \
                mock.patch("builtins.input", return_value=answer or ""), \
                mock.patch.object(cli.sys, "argv", ["tv"] + argv), \
                contextlib.redirect_stdout(io.StringIO()) as out:
            cli.main()
        return api, out.getvalue()

    def test_lists_results_and_downloads_the_chosen_one(self):
        api, out = self.run_cli(["subs", "--download", "french"], answer="2")
        self.assertEqual(api.call_args_list[0][0][1:3], ("subtitles_search", {"lang": "french"}))
        self.assertEqual(api.call_args_list[1][0][1:3], ("subtitles_download", {"search": "abc", "index": 1}))
        self.assertEqual(api.call_args_list[1][1], {"timeout": cli.SUBTITLE_SEARCH_WAIT})
        self.assertIn(" 1. Film.BluRay (opensubtitles, 84% match, matches this file)", out)
        self.assertIn(" 2. untitled release (gestdown, 60% match, SDH)", out)
        self.assertIn("Couldn't reach podnapisi", out)
        self.assertIn("Showing English SDH from gestdown", out)

    def test_english_and_the_best_match_without_a_terminal(self):
        api, _ = self.run_cli(["subs", "--download"])
        self.assertEqual(api.call_args_list[0][0][2], {"lang": "en"})
        self.assertEqual(api.call_args_list[1][0][2]["index"], 0)

    def test_a_number_outside_the_list_downloads_nothing(self):
        with self.assertRaisesRegex(SystemExit, "choose a number from 1 to 2"):
            self.run_cli(["subs", "--download"], answer="9")


class LauncherTest(unittest.TestCase):
    def test_installed_entry_point_uses_isolated_apple_python(self):
        with mock.patch.object(launcher.sys, "platform", "darwin"), \
                mock.patch.object(launcher.sys, "argv", ["tv", "--version"]), \
                mock.patch.object(launcher.os, "execv") as execute:
            launcher.main()
        execute.assert_called_once_with(
            "/usr/bin/python3", ["/usr/bin/python3", "-I", launcher.__file__, "--version"])

    def test_missing_apple_python_explains_the_prerequisite(self):
        with mock.patch.object(launcher.sys, "platform", "darwin"), \
                mock.patch.object(launcher.os, "execv", side_effect=FileNotFoundError("python3")):
            with self.assertRaisesRegex(SystemExit, "xcode-select --install"):
                launcher.main()


if __name__ == "__main__":
    unittest.main()
